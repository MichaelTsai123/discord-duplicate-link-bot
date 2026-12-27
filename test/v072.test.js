import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { isMonitoredChannelId } from '../src/channels.js';
import { extractUrls, normalizeUrl } from '../src/normalize.js';
import { createStorage } from '../src/storage.js';

test('threads inherit monitoring from their parent channel', () => {
  const cfg = { monitored: new Set(['parent']), ignored: new Set(['muted']), allowAll: false };
  assert.equal(isMonitoredChannelId('thread1', 'parent', cfg), true);
  assert.equal(isMonitoredChannelId('thread2', 'other', cfg), false);
  assert.equal(isMonitoredChannelId('thread3', 'muted', cfg), false);
  assert.equal(isMonitoredChannelId('muted', 'parent', cfg), false);
  const explicit = { monitored: new Set(['thread3']), ignored: new Set(['muted']), allowAll: false };
  assert.equal(isMonitoredChannelId('thread3', 'muted', explicit), true);
  const all = { monitored: new Set(), ignored: new Set(['muted']), allowAll: true };
  assert.equal(isMonitoredChannelId('thread9', 'anything', all), true);
  assert.equal(isMonitoredChannelId('thread9', 'muted', all), false);
});

test('CJK text glued after a short link does not corrupt the content ID', () => {
  assert.equal(normalizeUrl(extractUrls('看https://youtu.be/abc123很好')[0]), 'youtube:video:abc123');
  assert.equal(normalizeUrl('https://b23.tv/xyz789好'), 'bilibili:short:xyz789');
  assert.equal(normalizeUrl('https://vm.tiktok.com/AbC12好'), 'tiktok:short:AbC12');
  // Legit CJK paths on generic sites stay intact.
  assert.match(normalizeUrl('https://zh.wikipedia.org/wiki/御坂美琴'), /御坂美琴|%E5%BE%A1/);
});

test('JSON batch defers writes until the batch ends', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bot-batch-'));
  const file = path.join(dir, 'links.json');
  const storage = createStorage({ DATA_FILE: file });
  await storage.init();
  const row = (id) => ({ guildId: 'g', messageId: id, channelId: 'c', authorId: 'u',
    normalizedUrl: `x:status:${id}`, originalUrl: 'https://x.com/a/status/1', createdAt: 1 });
  await storage.beginBatch();
  await storage.addOccurrence(row('1'));
  await storage.addOccurrence(row('2'));
  assert.equal(JSON.parse(await fs.readFile(file, 'utf8')).rows.length, 0);
  await storage.endBatch();
  assert.equal(JSON.parse(await fs.readFile(file, 'utf8')).rows.length, 2);
  await storage.close();
});

test('Embed Fixer transfer of a duplicate keeps the first provider', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bot-ef-'));
  const storage = createStorage({ DATA_FILE: path.join(dir, 'links.json') });
  await storage.init();
  const row = (mid, uid, ts) => ({ guildId: 'g', messageId: mid, channelId: 'c', authorId: uid,
    normalizedUrl: 'x:status:9', originalUrl: 'https://x.com/a/status/9', createdAt: ts });
  await storage.addOccurrence(row('mA', 'userA', 1000));
  await storage.addOccurrence(row('mB', 'userB', 2000));
  // Embed Fixer deletes B's message and resends via webhook mW.
  const recent = await storage.findRecentOccurrence('g', 'c', 'x:status:9', 0, 'mW');
  assert.equal(recent.messageId, 'mB');
  await storage.transferOccurrence('g', recent.messageId, 'x:status:9',
    { messageId: 'mW', channelId: 'c', originalUrl: 'https://fixupx.com/a/status/9' });
  const earliest = await storage.findEarliest('g', 'x:status:9', 'mW');
  assert.equal(earliest.authorId, 'userA');
  assert.equal(earliest.createdAt, 1000);
  assert.equal(earliest.messageId, 'mA');
  await storage.close();
});
