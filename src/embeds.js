import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder
} from 'discord.js';
import { PLATFORMS } from './platforms.js';
import { NICOLE_DIALOGUES, duplicateDialogue, pickDialogue } from './dialogues.js';

export const EMBED_COLORS = {
  brand: 0xe5a0bb, // 妮可粉
  duplicate: 0x57b894, // 回收綠
  found: 0x57b894,
  missing: 0xe5a0bb,
  config: 0xe5a0bb,
  warning: 0xe8b65d, // 丁尼金
  error: 0xed4245
};

const PLATFORM_ICONS = {
  twitter: '𝕏',
  youtube: '▶️',
  pixiv: '🎨',
  reddit: '💬',
  instagram: '📷',
  tiktok: '🎵',
  bluesky: '🦋',
  ptt: '📰',
  bilibili: '📺',
  threads: '🧵',
  facebook: '👍',
  dcard: '🗂️',
  bahamut: '🐉',
  plurk: '🪶',
  twitch: '🟣',
  steam: '🎮',
  github: '🐙',
  spotify: '🎧',
  xiaohongshu: '📕',
  weibo: '👁️',
  zhihu: '💡',
  niconico: '🎬',
  vimeo: '🎥',
  discord: '💬',
  other: '🔗'
};

export function platformLabel(platformId) {
  const platform = PLATFORMS.find(({ id }) => id === platformId);
  return platform ? `${PLATFORM_ICONS[platform.id] ?? '🔗'} ${platform.label}` : '🔗 其他一般網址';
}

function baseEmbed(persona, avatarUrl, color) {
  const embed = new EmbedBuilder()
    .setColor(color)
    .setFooter({ text: persona.id === 'nicole' ? '狡兔屋情報檔案' : persona.displayName });
  if (avatarUrl) embed.setThumbnail(avatarUrl);
  return embed;
}

function occurrenceFields(earliest, count, { compact = false } = {}) {
  const timestamp = Math.floor(earliest.createdAt / 1000);
  const fields = [
    { name: '首次提供者', value: earliest.authorName ? earliest.authorName : `<@${earliest.authorId}>`, inline: true },
    { name: '累計收錄', value: `**${count} 次**`, inline: true },
    {
      name: '首次收錄時間',
      value: `<t:${timestamp}:f>・<t:${timestamp}:R>${compact ? `・<#${earliest.channelId}>` : ''}`,
      inline: false
    }
  ];
  if (!compact) {
    fields.push({ name: '首次頻道', value: `<#${earliest.channelId}>`, inline: true });
  }
  return fields;
}

export function duplicateEmbed(persona, duplicates, guildId, avatarUrl, currentAuthorId) {
  const shown = duplicates.slice(0, 3);
  const line = persona.id === 'nicole'
    ? duplicateDialogue({ currentAuthorId, duplicates })
    : persona.duplicateLine;
  const embed = baseEmbed(persona, avatarUrl, EMBED_COLORS.duplicate)
    .setTitle(persona.id === 'nicole' ? '♻️ 舊情報回收成功！' : `${persona.reaction} ${persona.duplicateTitle}`)
    .setDescription(line);

  shown.forEach(({ earliest, count, platform }, index) => {
    if (duplicates.length > 1) {
      embed.addFields({
        name: `情報 ${index + 1}・${platformLabel(platform)}`,
        value: '以下為第一次收錄紀錄。'
      });
    } else {
      embed.addFields({ name: '來源平台', value: platformLabel(platform), inline: true });
    }
    embed.addFields(occurrenceFields(earliest, count));
  });
  if (duplicates.length > shown.length) {
    embed.addFields({
      name: '還有更多舊情報',
      value: `另外還有 **${duplicates.length - shown.length} 個**重複連結，已一併標記。`
    });
  }
  return embed;
}

export function duplicateButtons(duplicates, guildId) {
  const buttons = duplicates.slice(0, 3).map(({ earliest }, index) => new ButtonBuilder()
    .setLabel(duplicates.length === 1 ? '查看原始情報' : `查看原始情報 ${index + 1}`)
    .setEmoji('↗️')
    .setStyle(ButtonStyle.Link)
    .setURL(`https://discord.com/channels/${guildId}/${earliest.channelId}/${earliest.messageId}`));
  return buttons.length ? [new ActionRowBuilder().addComponents(buttons)] : [];
}

export function checkEmbed(persona, { earliest, count, guildId, avatarUrl, platform }) {
  if (!earliest) {
    return baseEmbed(persona, avatarUrl, EMBED_COLORS.missing)
      .setTitle('✨ 尚無情報紀錄')
      .setDescription(persona.id === 'nicole'
        ? pickDialogue(NICOLE_DIALOGUES.checkMissing)
        : persona.checkMissing)
      .addFields({ name: '來源平台', value: platformLabel(platform), inline: true });
  }
  const firstUrl = `https://discord.com/channels/${guildId}/${earliest.channelId}/${earliest.messageId}`;
  return baseEmbed(persona, avatarUrl, EMBED_COLORS.found)
    .setTitle('🧾 找到情報紀錄')
    .setDescription(persona.id === 'nicole'
      ? pickDialogue(NICOLE_DIALOGUES.checkFound)
      : persona.checkFound)
    .addFields(
      { name: '來源平台', value: platformLabel(platform), inline: true },
      ...occurrenceFields(earliest, count, { compact: true }),
      { name: '原始情報', value: `[查看原始情報 ↗](${firstUrl})`, inline: true }
    );
}

export function configEmbed(persona, { scope, channelId, settings, avatarUrl, notice }) {
  const scopeLabel = scope === 'channel' ? `📍 頻道覆寫 <#${channelId}>` : '🌐 伺服器預設';
  const enabledPlatforms = PLATFORMS.filter((platform) => settings.platforms.includes(platform.id));
  const disabledPlatforms = PLATFORMS.filter((platform) => !settings.platforms.includes(platform.id));
  const enabledText = enabledPlatforms.length
    ? enabledPlatforms.map((platform) => `🟢 ${platformLabel(platform.id)}`).join('\n')
    : '⚪ 目前全部關閉';
  const disabledText = disabledPlatforms.length
    ? disabledPlatforms.map((platform) => platform.label).join('、')
    : '全部平台都已啟用';

  const embed = baseEmbed(persona, avatarUrl, EMBED_COLORS.config)
    .setTitle('⚙️ 狡兔屋・情報回收設定')
    .setDescription(notice || '想讓妮可幫你管理哪些情報呢？')
    .addFields(
      { name: '設定範圍', value: scopeLabel },
      { name: '🟢 已啟用平台', value: enabledText, inline: true },
      { name: '⚪ 未啟用平台', value: disabledText, inline: true },
      { name: '\u200b', value: '\u200b', inline: true },
      {
        name: '重複情報反應',
        value: [
          `${settings.primaryReaction} 回收反應`,
          `${settings.secondaryReaction} 妮可特色反應`
        ].join('\n'),
        inline: true
      },
      {
        name: '狀態',
        value: [
          settings.primaryReactionEnabled ? '🟢 **已啟用**' : '⚪ 未啟用',
          settings.secondaryReactionEnabled ? '🟢 **已啟用**' : '⚪ 未啟用'
        ].join('\n'),
        inline: true
      },
      { name: '\u200b', value: '\u200b', inline: true },
      {
        name: '小提醒',
        value: '停用平台不會刪除既有情報紀錄；未啟用時不提醒、不加反應，也不會新增歷史索引。'
      }
    );
  return embed;
}

export function statsEmbed(persona, stats, avatarUrl) {
  return baseEmbed(persona, avatarUrl, EMBED_COLORS.brand)
    .setTitle(`📚 ${persona.statsTitle}`)
    .setDescription('妮可把目前伺服器的情報帳本整理好了。')
    .addFields(
      { name: '不同連結', value: `**${stats.uniqueLinks} 個**`, inline: true },
      { name: '累計收錄', value: `**${stats.occurrences} 次**`, inline: true }
    );
}

export function noticeEmbed(persona, { title, description, color = EMBED_COLORS.warning, avatarUrl }) {
  return baseEmbed(persona, avatarUrl, color)
    .setTitle(title)
    .setDescription(description);
}
