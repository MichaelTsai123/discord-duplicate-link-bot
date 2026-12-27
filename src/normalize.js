import { canonicalizeEmbedFixerUrl } from './embed-fixer.js';

const TRACKING_PARAMS = new Set([
  'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'utm_id',
  'fbclid', 'gclid', 'dclid', 'msclkid', 'igsh', 'igshid', 'si', 'feature',
  'ref', 'ref_src', 'ref_url', 'spm', 'mc_cid', 'mc_eid', '_hsenc', '_hsmi',
  'vero_id', 'oly_anon_id', 'oly_enc_id', '__s', 'rb_clickid', 's_cid'
]);

const X_HOSTS = new Set([
  'x.com', 'www.x.com', 'mobile.x.com',
  'twitter.com', 'www.twitter.com', 'mobile.twitter.com',
  'fxtwitter.com', 'www.fxtwitter.com', 'vxtwitter.com', 'www.vxtwitter.com',
  'fixupx.com', 'www.fixupx.com', 'fixvx.com', 'www.fixvx.com'
]);

const YOUTUBE_HOSTS = new Set([
  'youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com',
  'youtube-nocookie.com', 'www.youtube-nocookie.com'
]);

function cleanUrlCandidate(raw) {
  let value = raw.trim();
  // Discord markdown wrappers and common punctuation typed after a URL.
  value = value.replace(/^<+/, '').replace(/>+$/, '');
  while (/[.,;:!?。！？；：、]$/.test(value)) value = value.slice(0, -1);
  // Remove a closing bracket only when it is not balanced inside the URL.
  const pairs = { ')': '(', ']': '[', '}': '{', '）': '（' };
  while (pairs[value.at(-1)]) {
    const close = value.at(-1);
    const open = pairs[close];
    const opens = [...value].filter((c) => c === open).length;
    const closes = [...value].filter((c) => c === close).length;
    if (closes <= opens) break;
    value = value.slice(0, -1);
  }
  return value;
}

// Remove Discord formatting markers that close around a URL. A trailing "_"
// can be part of a real ID, so it is only removed when the same run opened it.
function stripMarkdown(match, before) {
  let value = match.replace(/(\*+|~~)([.,;:!?]*)$/, '$2');
  const opener = before.match(/_+$/)?.[0];
  if (opener && value.endsWith(opener)) value = value.slice(0, -opener.length);
  return value;
}

export function extractUrls(text = '') {
  const matches = text.match(/https?:\/\/(?:(?!\|\|)[^\s<>"'`，。！？；：、【】《》「」『』])+/gi) ?? [];
  const seen = new Set();
  const urls = [];
  let from = 0;
  for (const match of matches) {
    const start = text.indexOf(match, from);
    from = start + match.length;
    const cleaned = cleanUrlCandidate(stripMarkdown(match, text.slice(0, start)));
    if (!cleaned || seen.has(cleaned)) continue;
    seen.add(cleaned);
    urls.push(cleaned);
  }
  return urls;
}

function removeTrackingParams(url) {
  for (const key of [...url.searchParams.keys()]) {
    const lower = key.toLowerCase();
    if (TRACKING_PARAMS.has(lower) || lower.startsWith('utm_')) {
      url.searchParams.delete(key);
    }
  }
}

function sortSearchParams(url) {
  const entries = [...url.searchParams.entries()].sort(([a], [b]) => a.localeCompare(b));
  url.search = '';
  for (const [key, value] of entries) url.searchParams.append(key, value);
}

function normalizePath(pathname) {
  let path = pathname || '/';
  try {
    path = decodeURI(path);
  } catch {
    // Keep the original path if it contains malformed escapes.
  }
  path = path.replace(/\/{2,}/g, '/');
  if (path.length > 1) path = path.replace(/\/+$/, '');
  return path || '/';
}

export function normalizeUrl(raw) {
  let url;
  try {
    url = new URL(cleanUrlCandidate(raw));
  } catch {
    return null;
  }
  if (!['http:', 'https:'].includes(url.protocol)) return null;

  const canonical = canonicalizeEmbedFixerUrl(url.toString());
  if (canonical && canonical !== url.toString()) return normalizeUrl(canonical);

  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  const path = normalizePath(url.pathname);

  // X / Twitter: the status ID is the identity, regardless of mirror domain
  // or the username segment.
  if (X_HOSTS.has(host)) {
    const status = path.match(/\/status(?:es)?\/(\d+)/i);
    if (status) return `x:status:${status[1]}`;
  }

  // PTT article readers use the same board + article filename identity.
  const pttPatterns = [
    /^(?:www\.|bbs\.)?ptt\.cc$/i,
    /^(?:www\.)?pttweb\.cc$/i,
    /^bbs\.beptt\.tw$/i
  ];
  if (pttPatterns.some((pattern) => pattern.test(host))) {
    const article = path.match(/^\/bbs\/([^/]+)\/(M\.\d+\.A\.[0-9A-F]+)(?:\.html)?$/i)
      || (host === 'bbs.beptt.tw' ? path.match(/^\/([^/]+)\/(M\.\d+\.A\.[0-9A-F]+)(?:\.html)?$/i) : null);
    if (article) return `ptt:article:${article[1].toLowerCase()}:${article[2].toUpperCase()}`;
  }
  if (host === 'webptt.com' || host === 'www.webptt.com') {
    const nested = url.searchParams.get('n') || '';
    const article = nested.match(/^bbs\/([^/]+)\/(M\.\d+\.A\.[0-9A-F]+)(?:\.html)?$/i);
    if (article) return `ptt:article:${article[1].toLowerCase()}:${article[2].toUpperCase()}`;
  }
  if (/(^|\.)disp\.cc$/i.test(host)) {
    const article = path.match(/^\/ptt\/([^/]+)\/([0-9A-Za-z_-]{8})$/);
    if (article) return `ptt:aid:${article[1].toLowerCase()}:${article[2]}`;
  }
  if (/^(?:www\.|bbs\.)?ptt\.cc$/i.test(host)) {
    const essence = path.match(/^\/man\/([^/]+)(?:\/[^/]+)*\/(M\.\d+\.A\.[0-9A-F]+)(?:\.html)?$/i);
    if (essence) return `ptt:article:${essence[1].toLowerCase()}:${essence[2].toUpperCase()}`;
  }
  if (host === 'moptt.tw' || host === 'www.moptt.tw') {
    const article = path.match(/^\/p\/([^./]+)\.(M\.\d+\.A\.[0-9A-F]+)$/i);
    if (article) return `ptt:article:${article[1].toLowerCase()}:${article[2].toUpperCase()}`;
  }
  if (host === 'nextptt.app' || host === 'www.nextptt.app') {
    const article = path.match(/^\/boards\/([^/]+)\/post\/(M\.\d+\.A\.[0-9A-F]+)(?:\.html)?$/i);
    if (article) return `ptt:article:${article[1].toLowerCase()}:${article[2].toUpperCase()}`;
  }

  // YouTube: watch, shorts, live, embed and youtu.be forms are one video.
  if (host === 'youtu.be' || host === 'www.youtu.be') {
    const id = path.split('/').filter(Boolean)[0]?.match(/^[A-Za-z0-9_-]+/)?.[0];
    if (id) return `youtube:video:${id}`;
  }
  if (YOUTUBE_HOSTS.has(host)) {
    const v = url.searchParams.get('v');
    if (v) return `youtube:video:${v}`;
    const match = path.match(/^\/(?:shorts|live|embed|v)\/([^/?#]+)/i);
    if (match) return `youtube:video:${match[1]}`;
  }

  // Reddit old/new/mobile and share-style post URLs.
  if (/(^|\.)reddit\.com$/.test(host)) {
    const post = path.match(/\/comments\/([a-z0-9]+)/i);
    if (post) return `reddit:post:${post[1].toLowerCase()}`;
    const share = path.match(/^\/(?:r|user)\/[^/]+\/s\/([a-z0-9]+)/i);
    if (share) return `reddit:share:${share[1].toLowerCase()}`;
  }

  // Pixiv artwork URLs in either language layout.
  if (/(^|\.)pixiv\.net$/.test(host)) {
    const artwork = path.match(/\/artworks\/(\d+)/i) || path.match(/illust_id=(\d+)/i);
    if (artwork) return `pixiv:artwork:${artwork[1]}`;
  }

  // Instagram post/Reels/TV shortcodes identify the same media.
  if (/(^|\.)instagram\.com$/.test(host)) {
    const media = path.match(/^\/(?:p|reel|reels|tv)\/([^/?#]+)/i)
      || path.match(/^\/share\/(?:p|reels?)\/([^/?#]+)/i);
    if (media) return `instagram:media:${media[1]}`;
    const share = path.match(/^\/share\/([^/?#]+)/i);
    if (share) return `instagram:share:${share[1]}`;
    const story = path.match(/^\/stories\/([^/]+)\/(\d+)/i);
    if (story) return `instagram:story:${story[1].toLowerCase()}/${story[2]}`;
  }

  // TikTok canonical video IDs; short links keep their short code because
  // resolving them would require fetching an untrusted redirect.
  if (/(^|\.)tiktok\.com$/.test(host)) {
    const video = path.match(/\/video\/(\d+)/i);
    if (video) return `tiktok:video:${video[1]}`;
    if (/^(vm|vt)\.tiktok\.com$/.test(host)) {
      const code = path.split('/').filter(Boolean)[0]?.match(/^[A-Za-z0-9_-]+/)?.[0];
      if (code) return `tiktok:short:${code}`;
    }
  }

  // Bluesky post URLs contain the account identifier and record key.
  if (host === 'bsky.app' || host === 'www.bsky.app') {
    const post = path.match(/^\/profile\/([^/]+)\/post\/([^/?#]+)/i);
    if (post) return `bluesky:post:${decodeURIComponent(post[1]).toLowerCase()}/${post[2]}`;
  }

  if (host === 'redd.it' || host === 'www.redd.it') {
    const code = path.split('/').filter(Boolean)[0]?.match(/^[A-Za-z0-9_-]+/)?.[0];
    if (code) return `reddit:post:${code.toLowerCase()}`;
  }


  // Major platform identities. Short links keep their code; resolving
  // untrusted redirects is intentionally not done.
  if (/(^|\.)bilibili\.com$/.test(host)) {
    const video = path.match(/\/video\/(BV[0-9A-Za-z]+|av\d+)/i);
    if (video) return `bilibili:video:${video[1]}`;
    const bangumi = path.match(/\/bangumi\/play\/((?:ep|ss)\d+)/i);
    if (bangumi) return `bilibili:bangumi:${bangumi[1].toLowerCase()}`;
    const article = path.match(/\/read\/cv(\d+)/i);
    if (article) return `bilibili:article:${article[1]}`;
    const opus = path.match(/^\/opus\/(\d+)/i);
    if (opus) return `bilibili:opus:${opus[1]}`;
  }
  if (host === 't.bilibili.com') {
    const opus = path.match(/^\/(\d+)/);
    if (opus) return `bilibili:opus:${opus[1]}`;
  }
  if (host === 'b23.tv' || host === 'bili2233.cn') {
    const code = path.split('/').filter(Boolean)[0]?.match(/^[A-Za-z0-9_-]+/)?.[0];
    if (code) return `bilibili:short:${code}`;
  }
  if (/(^|\.)threads\.(net|com)$/.test(host)) {
    const post = path.match(/^\/@[^/]+\/post\/([^/?#]+)/i);
    if (post) return `threads:post:${post[1]}`;
    const share = path.match(/^\/share\/([^/?#]+)/i);
    if (share) return `threads:share:${share[1]}`;
  }
  if (/(^|\.)facebook\.com$/.test(host)) {
    const id = url.searchParams.get('fbid') || url.searchParams.get('story_fbid') || url.searchParams.get('v');
    const media = path.match(/\/(?:reel|videos|watch)\/(\d+)/i);
    if (media || id) return `facebook:media:${media?.[1] || id}`;
    const share = path.match(/^\/share\/(?:p|r|v)\/([^/?#]+)/i);
    if (share) return `facebook:share:${share[1]}`;
  }
  if (host === 'fb.watch') {
    const code = path.split('/').filter(Boolean)[0]?.match(/^[A-Za-z0-9_-]+/)?.[0];
    if (code) return `facebook:short:${code}`;
  }
  if (/(^|\.)twitch\.tv$/.test(host)) {
    const video = path.match(/^\/videos\/(\d+)/i);
    if (video) return `twitch:video:${video[1]}`;
    const clip = path.match(/^\/[^/]+\/clip\/([^/?#]+)/i) || (host.startsWith('clips.') ? path.match(/^\/([^/?#]+)/) : null);
    if (clip) return `twitch:clip:${clip[1]}`;
  }
  if (/(^|\.)steampowered\.com$/.test(host)) {
    const app = path.match(/^\/app\/(\d+)/i);
    if (app) return `steam:app:${app[1]}`;
  }
  if (host === 'github.com' || host === 'www.github.com') {
    const repo = path.match(/^\/([^/]+)\/([^/]+)(?:\/(issues|pull)\/(\d+)(?:\/.*)?)?$/i);
    if (repo) return repo[3]
      ? `github:${repo[3].toLowerCase()}:${repo[1].toLowerCase()}/${repo[2].toLowerCase()}/${repo[4]}`
      : `github:repo:${repo[1].toLowerCase()}/${repo[2].toLowerCase()}`;
  }
  if (host === 'open.spotify.com') {
    const item = path.match(/^\/(?:intl-[^/]+\/)?(track|album|playlist|artist|episode|show)\/([^/?#]+)/i);
    if (item) return `spotify:${item[1].toLowerCase()}:${item[2]}`;
  }
  if (/(^|\.)dcard\.tw$/.test(host)) {
    const post = path.match(/\/p\/(\d+)/i);
    if (post) return `dcard:post:${post[1]}`;
  }
  if (host === 'forum.gamer.com.tw') {
    const sn = url.searchParams.get('sn') || url.searchParams.get('snA');
    const bsn = url.searchParams.get('bsn');
    if (sn) return `bahamut:article:${bsn || ''}:${sn}`;
  }
  if (/(^|\.)plurk\.com$/.test(host)) {
    const plurk = path.match(/^\/p\/([^/?#]+)/i);
    if (plurk) return `plurk:post:${plurk[1].toLowerCase()}`;
  }
  if (/(^|\.)(xiaohongshu|rednote)\.com$/.test(host)) {
    const note = path.match(/^\/(?:explore|discovery\/item)\/([^/?#]+)/i);
    if (note) return `xiaohongshu:note:${note[1]}`;
  }
  if (host === 'xhslink.com' || host === 'www.xhslink.com') {
    const code = path.split('/').filter(Boolean).at(-1)?.match(/^[A-Za-z0-9_-]+/)?.[0];
    if (code) return `xiaohongshu:short:${code}`;
  }
  if (/(^|\.)weibo\.(com|cn)$/.test(host)) {
    const post = path.match(/^\/(?:\d+|status)\/([^/?#]+)/i);
    if (post) return `weibo:post:${post[1]}`;
  }
  if (/(^|\.)zhihu\.com$/.test(host)) {
    const answer = path.match(/^\/question\/(\d+)\/answer\/(\d+)/i);
    if (answer) return `zhihu:answer:${answer[1]}:${answer[2]}`;
    const question = path.match(/^\/question\/(\d+)/i);
    if (question) return `zhihu:question:${question[1]}`;
    const article = path.match(/^\/p\/(\d+)/i);
    if (article) return `zhihu:article:${article[1]}`;
  }
  if (/(^|\.)nicovideo\.jp$/.test(host)) {
    const video = path.match(/^\/watch\/((?:sm|so|nm)\d+)/i);
    if (video) return `niconico:video:${video[1].toLowerCase()}`;
  }
  if (host === 'nico.ms') {
    const code = path.split('/').filter(Boolean)[0]?.match(/^[A-Za-z0-9_-]+/)?.[0];
    if (code) return `niconico:video:${code.toLowerCase()}`;
  }
  if (/(^|\.)vimeo\.com$/.test(host)) {
    const video = path.match(/^\/(\d+)/);
    if (video) return `vimeo:video:${video[1]}`;
  }
  if (/(^|\.)discord(app)?\.com$/.test(host)) {
    const message = path.match(/^\/channels\/(\d+|@me)\/(\d+)(?:\/(\d+))?/i);
    if (message) return `discord:message:${message[1]}/${message[2]}/${message[3] || ''}`;
  }


  if (/(^|\.)furaffinity\.net$/.test(host)) {
    const view = path.match(/^\/view\/(\d+)/i);
    if (view) return `furaffinity:view:${view[1]}`;
  }
  if (/(^|\.)iwara\.tv$/.test(host)) {
    const video = path.match(/^\/video\/([^/?#]+)/i);
    if (video) return `iwara:video:${video[1]}`;
  }
  if (/(^|\.)kemono\.cr$/.test(host)) {
    const post = path.match(/^\/([^/]+)\/user\/([^/]+)\/post\/([^/?#]+)/i);
    if (post) return `kemono:post:${post[1].toLowerCase()}/${post[2]}/${post[3]}`;
  }
  if (/(^|\.)tumblr\.com$/.test(host)) {
    const post = path.match(/^\/([^/]+)\/(\d+)/i);
    if (post) return `tumblr:post:${post[1].toLowerCase()}/${post[2]}`;
  }
  if (/(^|\.)deviantart\.com$/.test(host)) {
    const art = path.match(/^\/([^/]+)\/art\/[^/?#]*-(\d+)$/i);
    if (art) return `deviantart:art:${art[1].toLowerCase()}/${art[2]}`;
  }
  if (/(^|\.)pinterest\.com$/.test(host)) {
    const pin = path.match(/^\/pin\/(\d+)/i);
    if (pin) return `pinterest:pin:${pin[1]}`;
  }
  if (/(^|\.)hoyolab\.com$/.test(host)) {
    const article = path.match(/^\/(article|article_pre)\/([^/?#]+)/i);
    if (article) return `hoyolab:${article[1].toLowerCase()}:${article[2]}`;
  }
  if (/(^|\.)hoyo\.link$/.test(host)) {
    const code = path.split('/').filter(Boolean)[0]?.match(/^[A-Za-z0-9_-]+/)?.[0];
    if (code) return `hoyolab:short:${host}/${code}`;
  }

  url.protocol = 'https:';
  url.hostname = host.replace(/^www\./, '').replace(/^m\./, '');
  url.port = '';
  url.username = '';
  url.password = '';
  // Hash-routed sites use the fragment as the page identity; plain anchors do not.
  if (!/^#!?\//.test(url.hash) && !url.hash.startsWith('#!')) url.hash = '';
  url.pathname = path;
  removeTrackingParams(url);
  sortSearchParams(url);
  return url.toString();
}

export function normalizedLinksFromText(text = '') {
  const byNormalized = new Map();
  for (const originalUrl of extractUrls(text)) {
    const normalizedUrl = normalizeUrl(originalUrl);
    if (normalizedUrl && !byNormalized.has(normalizedUrl)) {
      byNormalized.set(normalizedUrl, originalUrl);
    }
  }
  return [...byNormalized.entries()].map(([normalizedUrl, originalUrl]) => ({
    normalizedUrl,
    originalUrl
  }));
}
