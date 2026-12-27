import { sanitizePlatforms } from './platforms.js';

export const DEFAULT_SETTINGS = Object.freeze({
  platforms: ['twitter'],
  primaryReaction: '♻️',
  primaryReactionEnabled: true,
  secondaryReaction: '💸',
  secondaryReactionEnabled: false
});

function cleanReaction(value, fallback) {
  const text = String(value ?? '').trim();
  if (!text || text.length > 64) return fallback;
  // Accept one Unicode emoji sequence or one Discord custom emoji token.
  if (/^<a?:[A-Za-z0-9_]{2,32}:\d{17,20}>$/.test(text)) return text;
  return /^(?:\p{RGI_Emoji}|\p{Extended_Pictographic})$/v.test(text) ? text : fallback;
}

export function normalizeSettings(input = {}, base = DEFAULT_SETTINGS) {
  const platforms = sanitizePlatforms(input.platforms);
  return {
    platforms: platforms ?? [...base.platforms],
    primaryReaction: cleanReaction(input.primaryReaction, base.primaryReaction),
    primaryReactionEnabled: typeof input.primaryReactionEnabled === 'boolean'
      ? input.primaryReactionEnabled
      : base.primaryReactionEnabled,
    secondaryReaction: cleanReaction(input.secondaryReaction, base.secondaryReaction),
    secondaryReactionEnabled: typeof input.secondaryReactionEnabled === 'boolean'
      ? input.secondaryReactionEnabled
      : base.secondaryReactionEnabled
  };
}

export function mergeSettings(guildSettings, channelSettings) {
  const guild = normalizeSettings(guildSettings ?? {});
  if (!channelSettings) return guild;
  const override = {};
  for (const key of Object.keys(DEFAULT_SETTINGS)) {
    if (channelSettings[key] !== null && channelSettings[key] !== undefined) {
      override[key] = channelSettings[key];
    }
  }
  return normalizeSettings(override, guild);
}

export function enabledReactions(settings) {
  const reactions = [];
  if (settings.primaryReactionEnabled) reactions.push(settings.primaryReaction);
  if (settings.secondaryReactionEnabled && settings.secondaryReaction !== settings.primaryReaction) {
    reactions.push(settings.secondaryReaction);
  }
  return reactions;
}
