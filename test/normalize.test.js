import assert from 'node:assert/strict';
import test from 'node:test';
import { extractUrls, normalizeUrl, normalizedLinksFromText } from '../src/normalize.js';
import { getPersona } from '../src/personas.js';

test('extracts URLs and strips trailing punctuation', () => {
  assert.deepEqual(
    extractUrls('看這個 https://example.com/a。還有 (https://example.org/b)'),
    ['https://example.com/a', 'https://example.org/b']
  );
});

test('normalizes tracking parameters, www, http and trailing slash', () => {
  assert.equal(
    normalizeUrl('http://www.example.com/path/?utm_source=x&b=2&a=1#part'),
    'https://example.com/path?a=1&b=2'
  );
});

test('treats X mirror domains as the same status', () => {
  const expected = 'x:status:1234567890';
  assert.equal(normalizeUrl('https://x.com/user/status/1234567890?s=20'), expected);
  assert.equal(normalizeUrl('https://twitter.com/other/status/1234567890'), expected);
  assert.equal(normalizeUrl('https://fxtwitter.com/user/status/1234567890'), expected);
  assert.equal(normalizeUrl('https://fixvx.com/user/status/1234567890'), expected);
});

test('treats YouTube URL forms as the same video', () => {
  const expected = 'youtube:video:abc123XYZ_-';
  assert.equal(normalizeUrl('https://youtu.be/abc123XYZ_-?si=tracking'), expected);
  assert.equal(normalizeUrl('https://www.youtube.com/watch?v=abc123XYZ_-&feature=share'), expected);
  assert.equal(normalizeUrl('https://youtube.com/shorts/abc123XYZ_-'), expected);
});

test('deduplicates links within one message', () => {
  const links = normalizedLinksFromText(
    'https://x.com/a/status/42 https://fxtwitter.com/b/status/42 https://example.com/'
  );
  assert.equal(links.length, 2);
});

test('persona fallback is Nicole', () => {
  assert.equal(getPersona('unknown').id, 'nicole');
  assert.equal(getPersona('nicole').shortName, '妮可');
});


test('treats PTT reader domains as the same article', () => {
  const expected = 'ptt:article:gossiping:M.1771671779.A.6ED';
  assert.equal(normalizeUrl('https://www.ptt.cc/bbs/Gossiping/M.1771671779.A.6ED.html'), expected);
  assert.equal(normalizeUrl('https://www.pttweb.cc/bbs/Gossiping/M.1771671779.A.6ED'), expected);
  assert.equal(normalizeUrl('https://bbs.beptt.tw/Gossiping/M.1771671779.A.6ED'), expected);
  assert.equal(normalizeUrl('https://moptt.tw/p/Gossiping.M.1771671779.A.6ED'), expected);
  assert.equal(normalizeUrl('https://nextptt.app/boards/Gossiping/post/M.1771671779.A.6ED'), expected);
  assert.equal(normalizeUrl('https://webptt.com/m.aspx?n=bbs/Gossiping/M.1771671779.A.6ED.html'), expected);
  assert.equal(normalizeUrl('https://disp.cc/ptt/Gossiping/1fcP3ZRj'), 'ptt:aid:gossiping:1fcP3ZRj');
});


test('normalizes major platform content identities', () => {
  assert.equal(normalizeUrl('https://www.bilibili.com/video/BV1xx411c7mD?p=2'), 'bilibili:video:BV1xx411c7mD');
  assert.equal(normalizeUrl('https://m.bilibili.com/video/BV1xx411c7mD'), 'bilibili:video:BV1xx411c7mD');
  assert.equal(normalizeUrl('https://www.threads.net/@user/post/ABC123?x=1'), 'threads:post:ABC123');
  assert.equal(normalizeUrl('https://www.dcard.tw/f/girl/p/123456789'), 'dcard:post:123456789');
  assert.equal(normalizeUrl('https://store.steampowered.com/app/570/Dota_2/'), 'steam:app:570');
  assert.equal(normalizeUrl('https://github.com/Owner/Repo/issues/42'), 'github:issues:owner/repo/42');
  assert.equal(normalizeUrl('https://open.spotify.com/intl-zh/track/abc123?si=x'), 'spotify:track:abc123');
});
