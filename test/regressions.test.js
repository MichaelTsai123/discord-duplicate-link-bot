import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { extractUrls, normalizeUrl } from '../src/normalize.js';
import { normalizeSettings } from '../src/settings.js';
import { buildPostgresConfig, createStorage } from '../src/storage.js';
import { createMessageEventHandlers } from '../src/message-events.js';

test('Discord markdown and CJK punctuation are not part of URLs', () => {
  const url = 'https://youtu.be/abc';
  for (const text of [`||${url}||`, `**${url}**`, `*${url}*`, `~~${url}~~`, `__${url}__`,
    `\`${url}\``, `${url}，好`, `「${url}」`, `（${url}）`, `**${url}**.`]) {
    assert.deepEqual(extractUrls(text), [url], text);
  }
});

test('real trailing underscores and balanced brackets survive', () => {
  for (const url of ['https://youtu.be/abc__', 'https://en.wikipedia.org/wiki/A_(b)']) {
    assert.deepEqual(extractUrls(`看 ${url}`), [url]);
  }
});

test('different GitHub pages and hash routes stay different', () => {
  const urls = ['https://github.com/a/b', 'https://github.com/a/b/blob/main/x.js',
    'https://github.com/a/b/releases/tag/v2', 'https://example.com/#/post/1', 'https://example.com/#/post/2'];
  assert.equal(new Set(urls.map(normalizeUrl)).size, urls.length);
  assert.equal(normalizeUrl('https://github.com/a/b/pull/3/files'), 'github:pull:a/b/3');
  assert.equal(normalizeUrl('https://example.com/p#intro'), normalizeUrl('https://example.com/p'));
});

test('only real emoji are accepted as reactions', () => {
  assert.equal(normalizeSettings({ primaryReaction: 'abc' }).primaryReaction, '♻️');
  for (const emoji of ['✅', '🇹🇼', '<:ok:123456789012345678>']) {
    assert.equal(normalizeSettings({ primaryReaction: emoji }).primaryReaction, emoji);
  }
});

test('Postgres certificate verification is opt-in', () => {
  const url = 'postgresql://u:p@localhost/db?sslmode=require';
  assert.equal(buildPostgresConfig(url).ssl.rejectUnauthorized, false);
  assert.equal(buildPostgresConfig(url, { verifyCertificate: true }).ssl.rejectUnauthorized, true);
});

async function setup() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bot-'));
  const storage = createStorage({ DATA_FILE: path.join(dir, 'links.json') });
  await storage.init();
  const row = (url) => ({ guildId: 'g', messageId: 'm', channelId: 'c', authorId: 'u',
    normalizedUrl: url, originalUrl: url, createdAt: 1 });
  await storage.addOccurrence(row('x:status:1'));
  const notified = [];
  const links = (message) => message.content
    ? [{ normalizedUrl: normalizeUrl(message.content), originalUrl: message.content }] : [];
  const handlers = createMessageEventHandlers({
    storage, shouldMonitor: () => true, isEmbedFixerWebhook: () => false,
    effectiveSettings: async () => ({ platforms: ['twitter'] }), linksForMessage: links,
    recordMessage: async (message) => {
      for (const link of links(message)) await storage.addOccurrence(row(link.normalizedUrl));
      return [];
    },
    markDuplicates: async (_message, duplicates) => notified.push(...duplicates),
    pendingDuplicateMarks: new Map(), pendingMessageDeletes: new Map(), deleteGraceMs: 5
  });
  return { storage, handlers, notified, dir };
}

test('editing an uncached message syncs records without notifying', async () => {
  const { storage, handlers, notified } = await setup();
  await handlers.handleUpdate({ partial: true },
    { guildId: 'g', id: 'm', channelId: 'c', content: 'https://x.com/a/status/2' });
  assert.deepEqual((await storage.getMessageLinks('g', 'm')).map((r) => r.normalizedUrl), ['x:status:2']);
  assert.equal(notified.length, 0);
});

test('deleting an uncached message removes its records after the grace period', async () => {
  const { storage, handlers } = await setup();
  handlers.handleDelete({ partial: true, guildId: 'g', id: 'm' });
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.equal((await storage.getMessageLinks('g', 'm')).length, 0);
});

test('a failed JSON write does not block later writes', async () => {
  const { storage, dir } = await setup();
  const good = storage.file;
  storage.file = path.join(dir, 'missing', 'links.json');
  await assert.rejects(storage.saveGuildSettings('g', {}));
  storage.file = good;
  await storage.saveGuildSettings('g', { ok: true });
  assert.match(await fs.readFile(good, 'utf8'), /"ok": true/);
});
