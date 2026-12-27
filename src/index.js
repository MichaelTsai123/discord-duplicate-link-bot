import 'dotenv/config';
import http from 'node:http';
import {
  ActionRowBuilder,
  ActivityType,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  Client,
  Events,
  GatewayIntentBits,
  ModalBuilder,
  PermissionFlagsBits,
  REST,
  Routes,
  SlashCommandBuilder,
  StringSelectMenuBuilder,
  StringSelectMenuOptionBuilder,
  TextInputBuilder,
  TextInputStyle
} from 'discord.js';
import { isIgnoredDomain, loadConfig } from './config.js';
import { normalizeUrl, normalizedLinksFromText } from './normalize.js';
import { isEmbedFixerFixableUrl, isEmbedFixerFixedUrl } from './embed-fixer.js';
import { getPersona } from './personas.js';
import { PLATFORMS, classifyPlatform } from './platforms.js';
import { enabledReactions, mergeSettings, normalizeSettings } from './settings.js';
import { createStorage } from './storage.js';
import { EMBED_COLORS, checkEmbed, configEmbed, duplicateButtons, duplicateEmbed, noticeEmbed, statsEmbed } from './embeds.js';
import { NICOLE_DIALOGUES, pickDialogue } from './dialogues.js';

const config = loadConfig();
const persona = getPersona(config.personaId);
const storage = createStorage();

if (!config.token) {
  console.error('Missing DISCORD_TOKEN. Put it in Altare environment variables or a local .env file.');
  process.exit(1);
}

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMessageReactions
  ]
});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const botAvatarUrl = () => client.user?.displayAvatarURL({ size: 256 });

function messageUrl(guildId, channelId, messageId) {
  return `https://discord.com/channels/${guildId}/${channelId}/${messageId}`;
}

function isMonitoredChannel(channelId) {
  if (config.ignoredChannelIds.has(channelId)) return false;
  if (config.monitoredChannelIds.has(channelId)) return true;
  return config.allowAllChannels && config.monitoredChannelIds.size === 0;
}

function isEmbedFixerWebhook(message) {
  return Boolean(message.webhookId)
    && normalizedLinksFromText(message.content || '')
      .some(({ originalUrl }) => isEmbedFixerFixedUrl(originalUrl));
}

function shouldMonitor(message) {
  if (!message.guildId) return false;
  if (message.author?.id === client.user?.id) return false;
  if (config.ignoreBots && message.author?.bot && !isEmbedFixerWebhook(message)) return false;
  return isMonitoredChannel(message.channelId);
}

const pendingDuplicateMarks = new Map();
const pendingMessageDeletes = new Map();
const EMBED_FIXER_MARK_DELAY_MS = 4000;
const EMBED_FIXER_DELETE_GRACE_MS = 30000;
const EMBED_FIXER_TRANSFER_WINDOW_MS = 5 * 60 * 1000;

async function effectiveSettings(guildId, channelId) {
  const [guildSettings, channelSettings] = await Promise.all([
    storage.getGuildSettings(guildId),
    channelId ? storage.getChannelSettings(guildId, channelId) : null
  ]);
  return mergeSettings(guildSettings, channelSettings);
}

function linksForMessage(message, settings) {
  const enabled = new Set(settings.platforms);
  return normalizedLinksFromText(message.content || '')
    .map((link) => ({ ...link, platform: classifyPlatform(link.originalUrl, link.normalizedUrl) }))
    .filter(({ originalUrl, platform }) => enabled.has(platform) && !isIgnoredDomain(originalUrl, config.ignoredDomains));
}

async function recordMessage(message, settings, { isBackfill = false, onlyNormalizedUrls = null } = {}) {
  const links = linksForMessage(message, settings)
    .filter(({ normalizedUrl }) => !onlyNormalizedUrls || onlyNormalizedUrls.has(normalizedUrl));
  const duplicates = [];

  for (const link of links) {
    const earliest = await storage.findEarliest(message.guildId, link.normalizedUrl, message.id);
    const inserted = await storage.addOccurrence({
      guildId: message.guildId,
      normalizedUrl: link.normalizedUrl,
      originalUrl: link.originalUrl,
      channelId: message.channelId,
      messageId: message.id,
      authorId: message.author.id,
      authorName: isEmbedFixerWebhook(message)
        ? (message.author.username || '').replace(/\s*\(Embed Fixer\)\s*$/i, '') || null
        : null,
      // First occurrence is judged by the original Discord message time,
      // never by database insertion time.
      createdAt: message.createdTimestamp,
      isBackfill
    });

    if (!isBackfill && inserted && earliest) {
      if (config.ignoreSameAuthor && earliest.authorId === message.author.id) continue;
      const count = await storage.countOccurrences(message.guildId, link.normalizedUrl);
      duplicates.push({ ...link, earliest, count });
    }
  }
  return duplicates;
}

async function markDuplicates(message, duplicates, settings) {
  if (!duplicates.length) return;

  if (config.reactToDuplicates) {
    for (const reaction of enabledReactions(settings)) {
      await message.react(reaction).catch((error) => {
        console.warn(`Could not add reaction ${reaction}: ${error.message}`);
      });
    }
  }

  if (!config.replyToDuplicates) return;

  const embed = duplicateEmbed(persona, duplicates, message.guildId, botAvatarUrl(), message.author.id);

  // Reply only. The bot never deletes or edits user messages.
  await message.reply({
    embeds: [embed],
    components: duplicateButtons(duplicates, message.guildId),
    allowedMentions: { repliedUser: false, users: [] }
  }).catch((error) => console.warn(`Could not reply to duplicate: ${error.message}`));
}

async function handleEmbedFixerWebhook(message, settings) {
  const links = linksForMessage(message, settings)
    .filter(({ originalUrl }) => isEmbedFixerFixedUrl(originalUrl));
  const duplicates = [];

  for (const link of links) {
    const recent = await storage.findRecentOccurrence(
      message.guildId,
      message.channelId,
      link.normalizedUrl,
      message.createdTimestamp - EMBED_FIXER_TRANSFER_WINDOW_MS,
      message.id
    );
    let occurrence = null;
    if (recent && recent.authorId !== message.author.id) {
      // Embed Fixer deleted the original and resent it through a webhook.
      // Move the visible message pointer while preserving the real author
      // and original timestamp.
      occurrence = await storage.transferOccurrence(
        message.guildId,
        recent.messageId,
        link.normalizedUrl,
        { messageId: message.id, channelId: message.channelId, originalUrl: link.originalUrl }
      );
      const pendingDelete = pendingMessageDeletes.get(recent.messageId);
      if (pendingDelete) {
        clearTimeout(pendingDelete);
        pendingMessageDeletes.delete(recent.messageId);
      }
      const pendingMark = pendingDuplicateMarks.get(recent.messageId);
      if (pendingMark) {
        clearTimeout(pendingMark);
        pendingDuplicateMarks.delete(recent.messageId);
      }
    }
    if (!occurrence) {
      const recorded = await recordMessage(message, settings, {
        onlyNormalizedUrls: new Set([link.normalizedUrl])
      });
      duplicates.push(...recorded);
      continue;
    }
    const earliest = await storage.findEarliest(message.guildId, link.normalizedUrl, message.id);
    if (earliest && earliest.createdAt <= occurrence.createdAt) {
      if (config.ignoreSameAuthor && earliest.authorId === occurrence.authorId) continue;
      duplicates.push({
        ...link,
        earliest,
        count: await storage.countOccurrences(message.guildId, link.normalizedUrl)
      });
    }
  }
  await markDuplicates(message, duplicates, settings);
}

async function handleMessage(message) {
  if (!shouldMonitor(message)) return;
  const settings = await effectiveSettings(message.guildId, message.channelId);
  if (isEmbedFixerWebhook(message)) {
    await handleEmbedFixerWebhook(message, settings);
    return;
  }
  const duplicates = await recordMessage(message, settings);
  if (!duplicates.length) return;
  const mayBeReplaced = duplicates.some(({ originalUrl }) => isEmbedFixerFixableUrl(originalUrl));
  if (!mayBeReplaced) {
    await markDuplicates(message, duplicates, settings);
    return;
  }
  // Give Embed Fixer a brief chance to delete/resend this message so the
  // reaction and reply land on the visible webhook copy, not the deleted
  // original. If nothing replaces it, mark the original as usual.
  const timer = setTimeout(() => {
    pendingDuplicateMarks.delete(message.id);
    markDuplicates(message, duplicates, settings)
      .catch((error) => console.error('delayed duplicate mark failed', error));
  }, EMBED_FIXER_MARK_DELAY_MS);
  pendingDuplicateMarks.set(message.id, timer);
}

const commands = [
  new SlashCommandBuilder()
    .setName('link-config')
    .setDescription('設定監控平台與重複連結表情反應（管理伺服器權限）')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption((option) => option
      .setName('scope')
      .setDescription('套用到整個伺服器，或只覆寫一個頻道')
      .addChoices(
        { name: '伺服器預設', value: 'guild' },
        { name: '頻道覆寫', value: 'channel' }
      ))
    .addChannelOption((option) => option
      .setName('channel')
      .setDescription('scope 選頻道覆寫時要設定的文字頻道')
      .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)),
  new SlashCommandBuilder()
    .setName('link-check')
    .setDescription('查詢一個連結之前是否有人貼過')
    .addStringOption((option) => option.setName('url').setDescription('要查詢的連結').setRequired(true)),
  new SlashCommandBuilder()
    .setName('link-stats')
    .setDescription('查看這個伺服器的連結紀錄統計'),
  new SlashCommandBuilder()
    .setName('link-backfill')
    .setDescription('掃描目前頻道的舊訊息並建立連結索引（管理員）')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addIntegerOption((option) => option
      .setName('limit')
      .setDescription('這次最多掃描幾則訊息')
      .setMinValue(100)
      .setMaxValue(50000))
    .addBooleanOption((option) => option
      .setName('resume')
      .setDescription('是否從上次游標繼續，預設是'))
    .addBooleanOption((option) => option
      .setName('reset')
      .setDescription('是否清除游標並從最新訊息重新掃描')),
  new SlashCommandBuilder()
    .setName('link-forget')
    .setDescription('刪除一個連結的全部紀錄（管理員）')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addStringOption((option) => option.setName('url').setDescription('要刪除紀錄的連結').setRequired(true))
].map((command) => command.toJSON());

async function registerCommands(guild) {
  const rest = new REST({ version: '10' }).setToken(config.token);
  await rest.put(Routes.applicationGuildCommands(client.user.id, guild.id), { body: commands });
}

function configCustomId(action, scope, channelId = '-') {
  return `link-config:${action}:${scope}:${channelId}`;
}

function parseConfigCustomId(customId) {
  const [prefix, action, scope, channelId] = customId.split(':');
  if (prefix !== 'link-config') return null;
  return { action, scope, channelId: channelId === '-' ? null : channelId };
}

async function settingsForScope(guildId, scope, channelId) {
  if (scope === 'channel') return effectiveSettings(guildId, channelId);
  const guildSettings = await storage.getGuildSettings(guildId);
  return normalizeSettings(guildSettings ?? {});
}

async function saveSettingsForScope(guildId, scope, channelId, settings) {
  const normalized = normalizeSettings(settings);
  if (scope === 'channel') await storage.saveChannelSettings(guildId, channelId, normalized);
  else await storage.saveGuildSettings(guildId, normalized);
  return normalized;
}

function configPanel(scope, channelId, settings, hasChannelOverride = false, notice) {
  const embed = configEmbed(persona, { scope, channelId, settings, avatarUrl: botAvatarUrl(), notice });

  const platformMenu = new StringSelectMenuBuilder()
    .setCustomId(configCustomId('platforms', scope, channelId ?? '-'))
    .setPlaceholder('選擇平台以切換啟用狀態')
    .setMinValues(0)
    .setMaxValues(PLATFORMS.length)
    .addOptions(PLATFORMS.map((platform) => new StringSelectMenuOptionBuilder()
      .setLabel(platform.label)
      .setDescription(platform.description)
      .setValue(platform.id)
      .setDefault(settings.platforms.includes(platform.id))));

  const buttons = [
    new ButtonBuilder()
      .setCustomId(configCustomId('toggle-primary', scope, channelId ?? '-'))
      .setLabel(`${settings.primaryReactionEnabled ? '關閉' : '啟用'}回收反應 ${settings.primaryReaction}`)
      .setStyle(settings.primaryReactionEnabled ? ButtonStyle.Secondary : ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(configCustomId('toggle-secondary', scope, channelId ?? '-'))
      .setLabel(`${settings.secondaryReactionEnabled ? '關閉' : '啟用'}妮可反應 ${settings.secondaryReaction}`)
      .setStyle(settings.secondaryReactionEnabled ? ButtonStyle.Secondary : ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(configCustomId('customize-reactions', scope, channelId ?? '-'))
      .setLabel('自訂表情符號')
      .setStyle(ButtonStyle.Primary)
  ];
  if (scope === 'channel' && hasChannelOverride) {
    buttons.push(new ButtonBuilder()
      .setCustomId(configCustomId('clear-channel', scope, channelId))
      .setLabel('清除頻道覆寫')
      .setStyle(ButtonStyle.Danger));
  }

  return {
    embeds: [embed],
    components: [
      new ActionRowBuilder().addComponents(platformMenu),
      new ActionRowBuilder().addComponents(buttons)
    ]
  };
}

async function replyConfigPanel(interaction, scope, channelId, update = false, notice) {
  const settings = await settingsForScope(interaction.guildId, scope, channelId);
  const hasChannelOverride = scope === 'channel'
    ? Boolean(await storage.getChannelSettings(interaction.guildId, channelId))
    : false;
  const payload = { ...configPanel(scope, channelId, settings, hasChannelOverride, notice), ephemeral: true };
  if (update) await interaction.update(payload);
  else await interaction.reply(payload);
}

async function backfillChannel(channel, limit, { resume = true, reset = false } = {}) {
  if (!isMonitoredChannel(channel.id)) {
    throw new Error('這個頻道不在 MONITORED_CHANNEL_IDS 測試頻道清單內，已停止回填。');
  }
  const settings = await effectiveSettings(channel.guildId, channel.id);
  const previous = reset ? null : await storage.getBackfillState(channel.guildId, channel.id);
  let before = resume && previous?.cursorMessageId ? previous.cursorMessageId : undefined;
  let scanned = 0;
  let recordedMessages = 0;
  let indexedLinks = 0;
  let completed = false;

  while (scanned < limit) {
    const batch = await channel.messages.fetch({ limit: Math.min(100, limit - scanned), before });
    if (!batch.size) {
      completed = true;
      break;
    }
    const messages = [...batch.values()];
    for (const message of messages) {
      scanned += 1;
      if (!shouldMonitor(message)) continue;
      const links = linksForMessage(message, settings);
      if (!links.length) continue;
      await recordMessage(message, settings, { isBackfill: true });
      recordedMessages += 1;
      indexedLinks += links.length;
    }
    before = messages.at(-1).id;
    await storage.saveBackfillState(channel.guildId, channel.id, {
      cursorMessageId: before,
      scannedTotal: (previous?.scannedTotal ?? 0) + scanned,
      status: batch.size < 100 ? 'completed' : 'in_progress',
      updatedAt: Date.now()
    });
    if (batch.size < 100) {
      completed = true;
      break;
    }
    if (config.backfillBatchDelayMs) await sleep(config.backfillBatchDelayMs);
  }

  return {
    scanned,
    recordedMessages,
    indexedLinks,
    completed,
    cursorMessageId: before ?? null,
    resumedFrom: previous?.cursorMessageId ?? null
  };
}

client.once(Events.ClientReady, async (readyClient) => {
  console.log(`${persona.displayName} logged in as ${readyClient.user.tag}`);
  if (!config.monitoredChannelIds.size && !config.allowAllChannels) {
    console.warn('MONITORED_CHANNEL_IDS is empty and ALLOW_ALL_CHANNELS=false: automatic monitoring is disabled until a test channel is configured.');
  }
  readyClient.user.setActivity(persona.status, { type: ActivityType.Watching });
  for (const guild of readyClient.guilds.cache.values()) {
    await registerCommands(guild).catch((error) => {
      console.warn(`Could not register commands in ${guild.name}: ${error.message}`);
    });
  }
});

client.on(Events.GuildCreate, async (guild) => {
  await registerCommands(guild).catch((error) => {
    console.warn(`Could not register commands in ${guild.name}: ${error.message}`);
  });
});

client.on(Events.MessageCreate, (message) => {
  handleMessage(message).catch((error) => console.error('messageCreate failed', error));
});

client.on(Events.MessageUpdate, async (oldMessage, newMessage) => {
  try {
    const message = newMessage.partial ? await newMessage.fetch() : newMessage;
    if (!shouldMonitor(message)) return;
    if (isEmbedFixerWebhook(message)) {
      const before = new Set(normalizedLinksFromText(oldMessage.content || '').map((link) => link.normalizedUrl));
      const after = new Set(normalizedLinksFromText(message.content || '').map((link) => link.normalizedUrl));
      if (before.size === after.size && [...before].every((url) => after.has(url))) return;
    }
    const settings = await effectiveSettings(message.guildId, message.channelId);
    const oldLinks = new Set(normalizedLinksFromText(oldMessage.content || '').map((link) => link.normalizedUrl));
    const newLinks = linksForMessage(message, settings);
    const newNormalized = new Set(newLinks.map((link) => link.normalizedUrl));
    const added = new Set([...newNormalized].filter((url) => !oldLinks.has(url)));

    // Only rebuild records for currently enabled platforms. Closing a
    // platform must not erase its retained history during an unrelated edit.
    const rebuildUrls = [...new Set([...oldLinks, ...newNormalized])]
      .filter((normalizedUrl) => {
        const original = newLinks.find((link) => link.normalizedUrl === normalizedUrl)?.originalUrl ?? normalizedUrl;
        return settings.platforms.includes(classifyPlatform(original, normalizedUrl));
      });
    await storage.removeMessageLinks(message.guildId, message.id, rebuildUrls);
    const duplicates = await recordMessage(message, settings)
      .then((all) => all.filter((duplicate) => added.has(duplicate.normalizedUrl)));
    await markDuplicates(message, duplicates, settings);
  } catch (error) {
    console.error('messageUpdate failed', error);
  }
});

client.on(Events.MessageDelete, async (message) => {
  if (!message.guildId) return;
  const pendingMark = pendingDuplicateMarks.get(message.id);
  if (pendingMark) {
    clearTimeout(pendingMark);
    pendingDuplicateMarks.delete(message.id);
  }
  // Embed Fixer deletes the original before its webhook copy arrives.
  // Keep the occurrence briefly so the webhook handler can transfer it;
  // ordinary deletions are still removed after the grace period.
  const timer = setTimeout(() => {
    pendingMessageDeletes.delete(message.id);
    storage.removeMessageOccurrences(message.guildId, message.id)
      .catch((error) => console.error('messageDelete failed', error));
  }, EMBED_FIXER_DELETE_GRACE_MS);
  pendingMessageDeletes.set(message.id, timer);
});

function hasManageGuild(interaction) {
  return interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild);
}

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.guildId) return;

  try {
    const configAction = interaction.isMessageComponent() || interaction.isModalSubmit()
      ? parseConfigCustomId(interaction.customId)
      : null;

    if (configAction) {
      if (!hasManageGuild(interaction)) {
        await interaction.reply({
          embeds: [noticeEmbed(persona, {
            title: '🪙 權限不足',
            description: pickDialogue(NICOLE_DIALOGUES.permissionDenied),
            color: EMBED_COLORS.warning,
            avatarUrl: botAvatarUrl()
          })],
          ephemeral: true
        });
        return;
      }
      const { action, scope, channelId } = configAction;
      const current = await settingsForScope(interaction.guildId, scope, channelId);

      if (interaction.isStringSelectMenu() && action === 'platforms') {
        await saveSettingsForScope(interaction.guildId, scope, channelId, {
          ...current,
          platforms: interaction.values
        });
        await replyConfigPanel(interaction, scope, channelId, true, pickDialogue(NICOLE_DIALOGUES.settingsSaved));
        return;
      }

      if (interaction.isButton() && action === 'toggle-primary') {
        await saveSettingsForScope(interaction.guildId, scope, channelId, {
          ...current,
          primaryReactionEnabled: !current.primaryReactionEnabled
        });
        await replyConfigPanel(interaction, scope, channelId, true, pickDialogue(NICOLE_DIALOGUES.settingsSaved));
        return;
      }

      if (interaction.isButton() && action === 'toggle-secondary') {
        await saveSettingsForScope(interaction.guildId, scope, channelId, {
          ...current,
          secondaryReactionEnabled: !current.secondaryReactionEnabled
        });
        await replyConfigPanel(interaction, scope, channelId, true, pickDialogue(NICOLE_DIALOGUES.settingsSaved));
        return;
      }

      if (interaction.isButton() && action === 'clear-channel') {
        await storage.deleteChannelSettings(interaction.guildId, channelId);
        await replyConfigPanel(interaction, scope, channelId, true, pickDialogue(NICOLE_DIALOGUES.settingsSaved));
        return;
      }

      if (interaction.isButton() && action === 'customize-reactions') {
        const modal = new ModalBuilder()
          .setCustomId(configCustomId('reactions-modal', scope, channelId ?? '-'))
          .setTitle('自訂重複連結表情反應')
          .addComponents(
            new ActionRowBuilder().addComponents(new TextInputBuilder()
              .setCustomId('primaryReaction')
              .setLabel('主要反應（預設 ♻️）')
              .setStyle(TextInputStyle.Short)
              .setValue(current.primaryReaction)
              .setRequired(true)
              .setMaxLength(64)),
            new ActionRowBuilder().addComponents(new TextInputBuilder()
              .setCustomId('secondaryReaction')
              .setLabel('妮可特色反應（預設 💸）')
              .setStyle(TextInputStyle.Short)
              .setValue(current.secondaryReaction)
              .setRequired(true)
              .setMaxLength(64))
          );
        await interaction.showModal(modal);
        return;
      }

      if (interaction.isModalSubmit() && action === 'reactions-modal') {
        await saveSettingsForScope(interaction.guildId, scope, channelId, {
          ...current,
          primaryReaction: interaction.fields.getTextInputValue('primaryReaction'),
          secondaryReaction: interaction.fields.getTextInputValue('secondaryReaction')
        });
        await replyConfigPanel(interaction, scope, channelId, true, pickDialogue(NICOLE_DIALOGUES.settingsSaved));
        return;
      }
    }

    if (!interaction.isChatInputCommand()) return;

    if (interaction.commandName === 'link-config') {
      if (!hasManageGuild(interaction)) {
        await interaction.reply({
          embeds: [noticeEmbed(persona, {
            title: '🪙 權限不足',
            description: pickDialogue(NICOLE_DIALOGUES.permissionDenied),
            color: EMBED_COLORS.warning,
            avatarUrl: botAvatarUrl()
          })],
          ephemeral: true
        });
        return;
      }
      const scope = interaction.options.getString('scope') || 'guild';
      const selectedChannel = interaction.options.getChannel('channel');
      const channelId = scope === 'channel' ? (selectedChannel?.id ?? interaction.channelId) : null;
      await replyConfigPanel(interaction, scope, channelId);
      return;
    }

    if (interaction.commandName === 'link-check') {
      const raw = interaction.options.getString('url', true);
      const normalizedUrl = normalizeUrl(raw);
      if (!normalizedUrl) {
        await interaction.reply({ content: '這不是我能辨認的 http/https 連結。', ephemeral: true });
        return;
      }
      const earliest = await storage.findEarliest(interaction.guildId, normalizedUrl);
      const count = earliest
        ? await storage.countOccurrences(interaction.guildId, normalizedUrl)
        : 0;
      await interaction.reply({
        embeds: [checkEmbed(persona, {
          earliest,
          count,
          guildId: interaction.guildId,
          avatarUrl: botAvatarUrl(),
          platform: classifyPlatform(raw, normalizedUrl)
        })],
        ephemeral: true,
        allowedMentions: { users: [] }
      });
      return;
    }

    if (interaction.commandName === 'link-stats') {
      const stats = await storage.stats(interaction.guildId);
      await interaction.reply({
        embeds: [statsEmbed(persona, stats, botAvatarUrl())],
        ephemeral: true
      });
      return;
    }

    if (interaction.commandName === 'link-backfill') {
      await interaction.deferReply({ ephemeral: true });
      const limit = Math.min(
        interaction.options.getInteger('limit') || config.backfillMaxMessages,
        config.backfillMaxMessages
      );
      const result = await backfillChannel(interaction.channel, limit, {
        resume: interaction.options.getBoolean('resume') ?? true,
        reset: interaction.options.getBoolean('reset') ?? false
      });
      await interaction.editReply(
        `${persona.reaction} ${persona.backfillDone} 本次掃描 ${result.scanned} 則訊息，${result.recordedMessages} 則含有已啟用平台連結，共處理 ${result.indexedLinks} 個連結。${result.completed ? '已到頻道最舊訊息。' : '游標已保存，可再次執行續傳。'}`
      );
      return;
    }

    if (interaction.commandName === 'link-forget') {
      const raw = interaction.options.getString('url', true);
      const normalizedUrl = normalizeUrl(raw);
      if (!normalizedUrl) {
        await interaction.reply({ content: '這不是我能辨認的 http/https 連結。', ephemeral: true });
        return;
      }
      const removed = await storage.forget(interaction.guildId, normalizedUrl);
      await interaction.reply({ content: `${persona.reaction} ${persona.forgetDone}（刪除 ${removed} 筆）`, ephemeral: true });
    }
  } catch (error) {
    console.error('interaction failed', error);
    const content = error.message?.includes('MONITORED_CHANNEL_IDS')
      ? error.message
      : '處理時發生錯誤，請查看 Bot 日誌。';
    if (interaction.deferred || interaction.replied) {
      await interaction.editReply(content).catch(() => {});
    } else {
      await interaction.reply({ content, ephemeral: true }).catch(() => {});
    }
  }
});

if (config.port) {
  http.createServer(async (request, response) => {
    if (request.url !== '/health') {
      response.writeHead(404).end();
      return;
    }
    let databaseOk = false;
    try {
      databaseOk = await storage.ping();
    } catch (error) {
      console.warn(`Health check database ping failed: ${error.message}`);
    }
    const discordOk = client.isReady();
    const ok = discordOk && databaseOk;
    response.writeHead(ok ? 200 : 503, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ ok, discord: discordOk, database: databaseOk, persona: persona.id }));
  }).listen(config.port, '0.0.0.0');
}

await storage.init();
await client.login(config.token);

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, async () => {
    client.destroy();
    await storage.close();
    process.exit(0);
  });
}
