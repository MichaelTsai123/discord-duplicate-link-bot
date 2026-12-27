// Compatibility with seriaati/embed-fixer. Its fix methods mostly replace
// the original domain while preserving the content path, so canonicalizing
// the fixed URL back to the original platform lets duplicate detection use
// the same content identity for original and fixed links.

const SIMPLE_REWRITES = new Map([
  ['xeezz.com', 'x.com'],
  ['phixiv.net', 'pixiv.net'],
  ['tnktok.com', 'tiktok.com'],
  ['tiktokez.com', 'tiktok.com'],
  ['kktiktok.com', 'tiktok.com'],
  ['fxreddit.seria.moe', 'reddit.com'],
  ['vxreddit.com', 'reddit.com'],
  ['redditez.com', 'reddit.com'],
  ['eeinstagram.com', 'instagram.com'],
  ['g.embedez.com', 'instagram.com'],
  ['kkinstagram.com', 'instagram.com'],
  ['fxig.seria.moe', 'instagram.com'],
  ['zzinstagram.com', 'instagram.com'],
  ['oginstagram.com', 'instagram.com'],
  ['bskx.app', 'bsky.app'],
  ['fxbsky.app', 'bsky.app'],
  ['facebookez.com', 'facebook.com'],
  ['fxfb.seria.moe', 'facebook.com'],
  ['facebed.seria.moe', 'facebook.com'],
  ['bilibiliez.com', 'bilibili.com'],
  ['vxbilibili.com', 'bilibili.com'],
  ['fixthreads.seria.moe', 'threads.net'],
  ['vxthreads.net', 'threads.net'],
  ['fzthreads.com', 'threads.net'],
  ['fxptt.seria.moe', 'ptt.cc'],
  ['koutube.com', 'youtube.com'],
  ['koutu.be', 'youtu.be'],
  ['xfuraffinity.net', 'furaffinity.net'],
  ['fxraffinity.net', 'furaffinity.net'],
  ['fxiwara.seria.moe', 'iwara.tv'],
  ['fxkemono.seria.moe', 'kemono.cr'],
  ['tpmblr.com', 'tumblr.com'],
  ['fixdeviantart.com', 'deviantart.com'],
  ['pinterestez.com', 'pinterest.com'],
  ['hoyo.studiobutter.io.vn', 'hoyolab.com']
]);

export const EMBED_FIXER_FIXED_HOSTS = new Set([
  ...SIMPLE_REWRITES.keys(),
  'fxtwitter.com', 'fixupx.com', 'vxtwitter.com', 'fixvx.com',
  'vm.tnktok.com', 'vt.tnktok.com',
  'vm.tiktokez.com', 'vt.tiktokez.com',
  'vm.kktiktok.com', 'vt.kktiktok.com',
  'fxtwitch.seria.moe',
  'fxbilibili.seria.moe', 'vxb23.tv',
  'fixembed.app',
  'fxrednote.seria.moe'
]);

function bareHost(hostname) {
  return hostname.toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
}

export function isEmbedFixerFixedUrl(raw) {
  try {
    return EMBED_FIXER_FIXED_HOSTS.has(bareHost(new URL(raw).hostname));
  } catch {
    return false;
  }
}

// Broad original-link check used only to give Embed Fixer a short chance to
// replace a duplicate message before Nicole marks the original.
export function isEmbedFixerFixableUrl(raw) {
  try {
    const url = new URL(raw);
    const host = bareHost(url.hostname);
    if (isEmbedFixerFixedUrl(raw)) return true;
    return /(^|\.)(twitter\.com|x\.com|pixiv\.net|tiktok\.com|reddit\.com|instagram\.com|furaffinity\.net|twitch\.tv|iwara\.tv|bsky\.app|kemono\.cr|facebook\.com|bilibili\.com|b23\.tv|tumblr\.com|threads\.(net|com)|ptt\.cc|deviantart\.com|pinterest\.com|youtube\.com|youtu\.be|hoyolab\.com|hoyo\.link|xiaohongshu\.com|rednote\.com|xhslink\.com)$/.test(host);
  } catch {
    return false;
  }
}

export function canonicalizeEmbedFixerUrl(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  const host = bareHost(url.hostname);

  if (host === 'fixembed.app') {
    const nested = url.searchParams.get('url') || url.searchParams.get('q');
    if (nested) return nested;
    const embedded = decodeURIComponent(url.pathname).match(/https?:\/\/[^\s]+/);
    return embedded?.[0] ?? null;
  }

  if (host === 'fxtwitch.seria.moe') {
    const clip = url.pathname.match(/^\/clip\/([^/?#]+)/i);
    url.hostname = clip ? 'clips.twitch.tv' : 'twitch.tv';
    if (clip) url.pathname = `/${clip[1]}`;
    return url.toString();
  }

  if (host === 'fxbilibili.seria.moe') {
    const short = url.pathname.match(/^\/b23\/([^/?#]+)/i);
    url.hostname = short ? 'b23.tv' : 'bilibili.com';
    if (short) url.pathname = `/${short[1]}`;
    return url.toString();
  }

  if (host === 'vxb23.tv') {
    url.hostname = 'b23.tv';
    return url.toString();
  }

  if (host === 'fxrednote.seria.moe') {
    url.hostname = /^\/(explore|discovery\/item)\//i.test(url.pathname)
      ? 'xiaohongshu.com'
      : 'xhslink.com';
    return url.toString();
  }

  const tiktokShort = host.match(/^(vm|vt)\.(tnktok|tiktokez|kktiktok)\.com$/);
  if (tiktokShort) {
    url.hostname = `${tiktokShort[1]}.tiktok.com`;
    return url.toString();
  }

  const replacement = SIMPLE_REWRITES.get(host);
  if (!replacement) return null;
  url.hostname = replacement;
  return url.toString();
}
