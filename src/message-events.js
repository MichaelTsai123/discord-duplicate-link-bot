import { normalizedLinksFromText } from './normalize.js';
import { classifyPlatform } from './platforms.js';

const urlSet = (text) => new Set(normalizedLinksFromText(text || '').map((link) => link.normalizedUrl));

export function createMessageEventHandlers({
  storage, shouldMonitor, isEmbedFixerWebhook, effectiveSettings, linksForMessage,
  recordMessage, markDuplicates, pendingDuplicateMarks, pendingMessageDeletes, deleteGraceMs
}) {
  async function handleUpdate(oldMessage, newMessage) {
    const message = newMessage.partial ? await newMessage.fetch() : newMessage;
    if (!shouldMonitor(message)) return;
    const settings = await effectiveSettings(message.guildId, message.channelId, message.channel?.isThread?.() ? message.channel.parentId : null);
    const enabled = (url, original = url) => settings.platforms.includes(classifyPlatform(original, url));
    const newLinks = linksForMessage(message, settings);
    const newNormalized = new Set(newLinks.map((link) => link.normalizedUrl));

    // Sent before the last restart: the old text is unknown, so sync the
    // stored records without notifying anyone.
    if (oldMessage.partial) {
      const stale = (await storage.getMessageLinks(message.guildId, message.id))
        .filter((row) => !newNormalized.has(row.normalizedUrl) && enabled(row.normalizedUrl, row.originalUrl))
        .map((row) => row.normalizedUrl);
      await storage.removeMessageLinks(message.guildId, message.id, stale);
      await recordMessage(message, settings, { isBackfill: true });
      return;
    }

    const oldLinks = urlSet(oldMessage.content);
    if (isEmbedFixerWebhook(message)) {
      const after = urlSet(message.content);
      if (oldLinks.size === after.size && [...oldLinks].every((url) => after.has(url))) return;
    }
    const added = new Set([...newNormalized].filter((url) => !oldLinks.has(url)));

    // Only rebuild records for currently enabled platforms. Closing a
    // platform must not erase its retained history during an unrelated edit.
    const rebuildUrls = [...new Set([...oldLinks, ...newNormalized])].filter((url) =>
      enabled(url, newLinks.find((link) => link.normalizedUrl === url)?.originalUrl));
    await storage.removeMessageLinks(message.guildId, message.id, rebuildUrls);
    const duplicates = (await recordMessage(message, settings))
      .filter((duplicate) => added.has(duplicate.normalizedUrl));
    await markDuplicates(message, duplicates, settings);
  }

  function handleDelete(message) {
    if (!message.guildId) return;
    clearTimeout(pendingDuplicateMarks.get(message.id));
    pendingDuplicateMarks.delete(message.id);
    // Embed Fixer deletes the original before its webhook copy arrives.
    // Keep the occurrence briefly so the webhook handler can transfer it.
    const timer = setTimeout(() => {
      pendingMessageDeletes.delete(message.id);
      storage.removeMessageOccurrences(message.guildId, message.id)
        .catch((error) => console.error('messageDelete failed', error));
    }, deleteGraceMs);
    pendingMessageDeletes.set(message.id, timer);
  }

  return { handleUpdate, handleDelete };
}
