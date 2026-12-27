function parseList(value = '') {
  return new Set(value.split(',').map((item) => item.trim()).filter(Boolean));
}

function parseBoolean(value, fallback = false) {
  if (value === undefined || value === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
}

export function loadConfig(env = process.env) {
  return {
    token: env.DISCORD_TOKEN || '',
    personaId: env.PERSONA || 'nicole',
    monitoredChannelIds: parseList(env.MONITORED_CHANNEL_IDS),
    allowAllChannels: parseBoolean(env.ALLOW_ALL_CHANNELS, false),
    ignoredChannelIds: parseList(env.IGNORED_CHANNEL_IDS),
    ignoredDomains: parseList(env.IGNORED_DOMAINS),
    ignoreBots: parseBoolean(env.IGNORE_BOTS, true),
    ignoreSameAuthor: parseBoolean(env.IGNORE_SAME_AUTHOR, false),
    replyToDuplicates: parseBoolean(env.REPLY_TO_DUPLICATES, true),
    reactToDuplicates: parseBoolean(env.REACT_TO_DUPLICATES, true),
    backfillMaxMessages: Math.min(50000, Math.max(100, Number(env.BACKFILL_MAX_MESSAGES || 10000))),
    backfillBatchDelayMs: Math.min(5000, Math.max(0, Number(env.BACKFILL_BATCH_DELAY_MS || 350))),
    port: Number(env.PORT || 0)
  };
}

export function isIgnoredDomain(originalUrl, ignoredDomains) {
  if (!ignoredDomains.size) return false;
  try {
    const host = new URL(originalUrl).hostname.toLowerCase();
    return [...ignoredDomains].some((domain) => {
      const normalized = domain.toLowerCase().replace(/^www\./, '');
      return host === normalized || host.endsWith(`.${normalized}`);
    });
  } catch {
    return false;
  }
}
