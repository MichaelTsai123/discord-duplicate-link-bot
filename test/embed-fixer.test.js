import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeUrl } from '../src/normalize.js';
import { classifyPlatform } from '../src/platforms.js';
import { isEmbedFixerFixedUrl, isEmbedFixerFixableUrl } from '../src/embed-fixer.js';
import { createStorage } from '../src/storage.js';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

test('Embed Fixer fixed domains match original platform identities', () => {
  const pairs = [
    ['https://x.com/user/status/123', 'https://xeezz.com/user/status/123'],
    ['https://www.pixiv.net/artworks/456', 'https://phixiv.net/artworks/456'],
    ['https://www.tiktok.com/@user/video/789', 'https://tnktok.com/@user/video/789'],
    ['https://vm.tiktok.com/ABC123/', 'https://vm.tnktok.com/ABC123/'],
    ['https://www.reddit.com/r/test/comments/abc123/title/', 'https://vxreddit.com/r/test/comments/abc123/title/'],
    ['https://www.instagram.com/reel/ABC123/', 'https://oginstagram.com/reel/ABC123/'],
    ['https://clips.twitch.tv/ClipCode', 'https://fxtwitch.seria.moe/clip/ClipCode'],
    ['https://bsky.app/profile/user.test/post/abc123', 'https://fxbsky.app/profile/user.test/post/abc123'],
    ['https://www.facebook.com/reel/123456', 'https://facebed.seria.moe/reel/123456'],
    ['https://www.bilibili.com/video/BV1xx411c7mD', 'https://fxbilibili.seria.moe/video/BV1xx411c7mD'],
    ['https://b23.tv/abc123', 'https://fxbilibili.seria.moe/b23/abc123'],
    ['https://www.bilibili.com/opus/123456', 'https://vxbilibili.com/opus/123456'],
    ['https://www.threads.net/@user/post/ABC123', 'https://fixthreads.seria.moe/@user/post/ABC123'],
    ['https://www.ptt.cc/bbs/Gossiping/M.1771671779.A.6ED.html', 'https://fxptt.seria.moe/bbs/Gossiping/M.1771671779.A.6ED.html'],
    ['https://www.youtube.com/watch?v=abc123', 'https://koutube.com/watch?v=abc123'],
    ['https://www.xiaohongshu.com/explore/0123456789abcdef01234567', 'https://fxrednote.seria.moe/explore/0123456789abcdef01234567'],
    ['https://www.furaffinity.net/view/123', 'https://xfuraffinity.net/view/123'],
    ['https://kemono.cr/patreon/user/123/post/456', 'https://fxkemono.seria.moe/patreon/user/123/post/456']
  ];
  for (const [original, fixed] of pairs) {
    assert.equal(normalizeUrl(fixed), normalizeUrl(original), fixed);
    assert.equal(isEmbedFixerFixedUrl(fixed), true, fixed);
    assert.equal(isEmbedFixerFixableUrl(original), true, original);
  }
  assert.equal(classifyPlatform('https://phixiv.net/artworks/456', normalizeUrl('https://phixiv.net/artworks/456')), 'pixiv');
  assert.equal(classifyPlatform('https://fxptt.seria.moe/bbs/Gossiping/M.1.A.A.html', normalizeUrl('https://fxptt.seria.moe/bbs/Gossiping/M.1.A.A.html')), 'ptt');
});

test('occurrence transfer preserves author and time for webhook replacement', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'nicole-embed-fixer-'));
  const storage = createStorage({ DATA_FILE: path.join(dir, 'links.json') });
  await storage.init();
  await storage.addOccurrence({
    guildId: 'g1', normalizedUrl: 'x:status:123', originalUrl: 'https://x.com/u/status/123',
    channelId: 'c1', messageId: 'm1', authorId: 'u1', createdAt: 1000, isBackfill: false
  });
  const recent = await storage.findRecentOccurrence('g1', 'c1', 'x:status:123', 0, 'm2');
  assert.equal(recent.messageId, 'm1');
  const moved = await storage.transferOccurrence('g1', 'm1', 'x:status:123', {
    messageId: 'm2', channelId: 'c1', originalUrl: 'https://fixupx.com/u/status/123'
  });
  assert.equal(moved.messageId, 'm2');
  assert.equal(moved.authorId, 'u1');
  assert.equal(moved.createdAt, 1000);
  await storage.close();
});
