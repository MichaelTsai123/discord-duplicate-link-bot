import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { normalizeUrl } from '../src/normalize.js';
import { classifyPlatform } from '../src/platforms.js';
import { DEFAULT_SETTINGS, enabledReactions, mergeSettings, normalizeSettings } from '../src/settings.js';
import { buildPostgresConfig, createStorage } from '../src/storage.js';
import { getPersona } from '../src/personas.js';

test('default settings only enable Twitter/X and the recycle reaction', () => {
  assert.deepEqual(DEFAULT_SETTINGS.platforms, ['twitter']);
  assert.deepEqual(enabledReactions(DEFAULT_SETTINGS), ['♻️']);
  assert.equal(DEFAULT_SETTINGS.secondaryReaction, '💸');
  assert.equal(DEFAULT_SETTINGS.secondaryReactionEnabled, false);
});

test('Nicole duplicate title is the recycle success title', () => {
  const nicole = getPersona('nicole');
  assert.equal(nicole.reaction, '♻️');
  assert.equal(nicole.duplicateTitle, '舊情報回收成功！');
});

test('classifies every supported platform', () => {
  const cases = [
    ['https://fxtwitter.com/a/status/123', 'twitter'],
    ['https://fixvx.com/a/status/123', 'twitter'],
    ['https://www.ptt.cc/bbs/Gossiping/M.1771671779.A.6ED.html', 'ptt'],
    ['https://www.bilibili.com/video/BV1xx411c7mD', 'bilibili'],
    ['https://www.threads.net/@user/post/ABC123', 'threads'],
    ['https://www.dcard.tw/f/girl/p/123456789', 'dcard'],
    ['https://forum.gamer.com.tw/C.php?bsn=60076&snA=123', 'bahamut'],
    ['https://youtu.be/abc123', 'youtube'],
    ['https://www.pixiv.net/artworks/123', 'pixiv'],
    ['https://www.reddit.com/r/test/comments/abc123/title/', 'reddit'],
    ['https://www.instagram.com/reel/ABC123/', 'instagram'],
    ['https://www.tiktok.com/@user/video/123456', 'tiktok'],
    ['https://bsky.app/profile/example.test/post/abc123', 'bluesky'],
    ['https://example.com/article', 'other']
  ];
  for (const [url, platform] of cases) {
    assert.equal(classifyPlatform(url, normalizeUrl(url)), platform, url);
  }
});

test('normalizes Instagram, TikTok and Bluesky identities', () => {
  assert.equal(
    normalizeUrl('https://www.instagram.com/p/ABC123/?igsh=tracking'),
    normalizeUrl('https://instagram.com/reel/ABC123/')
  );
  assert.equal(
    normalizeUrl('https://www.tiktok.com/@a/video/123456?is_from_webapp=1'),
    'tiktok:video:123456'
  );
  assert.equal(
    normalizeUrl('https://bsky.app/profile/Example.Test/post/abc123?ref=share'),
    'bluesky:post:example.test/abc123'
  );
});

test('channel settings override guild settings without losing other fields', () => {
  const guild = normalizeSettings({
    platforms: ['twitter', 'youtube'],
    primaryReactionEnabled: true,
    secondaryReactionEnabled: true
  });
  const merged = mergeSettings(guild, { platforms: ['pixiv'] });
  assert.deepEqual(merged.platforms, ['pixiv']);
  assert.deepEqual(enabledReactions(merged), ['♻️', '💸']);
});

test('JSON storage persists settings, backfill cursor and guild isolation', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'nicole-bot-'));
  const file = path.join(dir, 'links.json');
  const storage = createStorage({ DATA_FILE: file });
  await storage.init();
  await storage.saveGuildSettings('guild-a', normalizeSettings({ platforms: ['twitter', 'youtube'] }));
  await storage.saveChannelSettings('guild-a', 'channel-1', { platforms: ['pixiv'] });
  await storage.saveBackfillState('guild-a', 'channel-1', { cursorMessageId: '999', status: 'in_progress' });
  await storage.addOccurrence({
    guildId: 'guild-a', normalizedUrl: 'x:status:1', originalUrl: 'https://x.com/a/status/1',
    channelId: 'channel-1', messageId: '100', authorId: 'user-1', createdAt: 1000, isBackfill: false
  });
  await storage.addOccurrence({
    guildId: 'guild-b', normalizedUrl: 'x:status:1', originalUrl: 'https://x.com/a/status/1',
    channelId: 'channel-2', messageId: '200', authorId: 'user-2', createdAt: 500, isBackfill: false
  });
  await storage.close();

  const reopened = createStorage({ DATA_FILE: file });
  await reopened.init();
  assert.deepEqual((await reopened.getGuildSettings('guild-a')).platforms, ['twitter', 'youtube']);
  assert.deepEqual((await reopened.getChannelSettings('guild-a', 'channel-1')).platforms, ['pixiv']);
  assert.equal((await reopened.getBackfillState('guild-a', 'channel-1')).cursorMessageId, '999');
  assert.equal((await reopened.findEarliest('guild-a', 'x:status:1')).messageId, '100');
  assert.equal((await reopened.findEarliest('guild-b', 'x:status:1')).messageId, '200');
  assert.equal(await reopened.ping(), true);
  await reopened.close();
});


test('Altare Postgres sslmode does not override relaxed CA verification', () => {
  const config = buildPostgresConfig('postgresql://user:pass@example.test:5432/db?sslmode=require');
  assert.equal(config.connectionString.includes('sslmode='), false);
  assert.deepEqual(config.ssl, { rejectUnauthorized: false });
  assert.equal(buildPostgresConfig('postgresql://user:pass@localhost/db?sslmode=disable').ssl, false);
});
