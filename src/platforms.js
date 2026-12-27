export const PLATFORMS = [
  { id: 'twitter', label: 'Twitter / X', description: 'twitter.com、x.com 與常見替代網域' },
  { id: 'youtube', label: 'YouTube', description: 'watch、Shorts、Live 與 youtu.be' },
  { id: 'bilibili', label: 'Bilibili', description: 'bilibili.com 影片、番劇與 b23.tv' },
  { id: 'pixiv', label: 'Pixiv', description: 'pixiv.net 作品連結' },
  { id: 'reddit', label: 'Reddit', description: 'reddit.com 貼文連結' },
  { id: 'instagram', label: 'Instagram', description: '貼文、Reels 與 TV 連結' },
  { id: 'threads', label: 'Threads', description: 'threads.net / threads.com 貼文' },
  { id: 'facebook', label: 'Facebook', description: '貼文、影片、Reels 與分享連結' },
  { id: 'tiktok', label: 'TikTok', description: '影片與短連結' },
  { id: 'bluesky', label: 'Bluesky', description: 'bsky.app 貼文連結' },
  { id: 'ptt', label: 'PTT', description: '官方與常見 PTT 閱讀站文章' },
  { id: 'dcard', label: 'Dcard', description: 'dcard.tw 文章連結' },
  { id: 'bahamut', label: '巴哈姆特', description: 'forum.gamer.com.tw 文章連結' },
  { id: 'plurk', label: 'Plurk', description: 'plurk.com 噗文連結' },
  { id: 'twitch', label: 'Twitch', description: '直播頻道、VOD 與 Clip' },
  { id: 'steam', label: 'Steam', description: '商店、社群與遊戲頁面' },
  { id: 'github', label: 'GitHub', description: 'Repository、Issue 與 Pull Request' },
  { id: 'spotify', label: 'Spotify', description: '歌曲、專輯、播放清單與 Podcast' },
  { id: 'xiaohongshu', label: '小紅書', description: 'xiaohongshu.com / xhslink.com' },
  { id: 'weibo', label: '微博', description: 'weibo.com / weibo.cn 貼文' },
  { id: 'zhihu', label: '知乎', description: '問題、回答與專欄文章' },
  { id: 'niconico', label: 'Niconico', description: 'nicovideo.jp 影片連結' },
  { id: 'vimeo', label: 'Vimeo', description: 'vimeo.com 影片連結' },
  { id: 'discord', label: 'Discord', description: 'Discord 訊息與頻道連結' },
  { id: 'other', label: '其他一般網址', description: '不屬於以上平台的 http/https 連結' }
];

export const PLATFORM_IDS = PLATFORMS.map((platform) => platform.id);

const HOST_PLATFORM = [
  ['twitter', /(^|\.)(twitter\.com|x\.com|fxtwitter\.com|vxtwitter\.com|fixupx\.com|fixvx\.com|xeezz\.com)$/],
  ['youtube', /(^|\.)(youtube\.com|youtube-nocookie\.com|youtu\.be|koutube\.com|koutu\.be)$/],
  ['bilibili', /(^|\.)(bilibili\.com|b23\.tv|bili2233\.cn|fxbilibili\.seria\.moe|bilibiliez\.com|vxbilibili\.com|vxb23\.tv)$/],
  ['pixiv', /(^|\.)(pixiv|phixiv)\.net$/],
  ['reddit', /(^|\.)(reddit\.com|redd\.it|fxreddit\.seria\.moe|vxreddit\.com|redditez\.com)$/],
  ['instagram', /(^|\.)(instagram\.com|eeinstagram\.com|g\.embedez\.com|kkinstagram\.com|fxig\.seria\.moe|zzinstagram\.com|oginstagram\.com)$/],
  ['threads', /(^|\.)(threads\.(net|com)|fixthreads\.seria\.moe|vxthreads\.net|fzthreads\.com|fixembed\.app)$/],
  ['facebook', /(^|\.)(facebook\.com|fb\.watch|fb\.com|facebookez\.com|fxfb\.seria\.moe|facebed\.seria\.moe)$/],
  ['tiktok', /(^|\.)(tiktok\.com|tnktok\.com|tiktokez\.com|kktiktok\.com)$/],
  ['bluesky', /(^|\.)(bsky|bskx|fxbsky)\.app$/],
  ['ptt', /(^|\.)(ptt\.cc|pttweb\.cc|beptt\.tw|moptt\.tw|nextptt\.app|disp\.cc|webptt\.com|fxptt\.seria\.moe)$/],
  ['dcard', /(^|\.)dcard\.tw$/],
  ['bahamut', /(^|\.)gamer\.com\.tw$/],
  ['plurk', /(^|\.)plurk\.com$/],
  ['twitch', /(^|\.)(twitch\.tv|fxtwitch\.seria\.moe)$/],
  ['steam', /(^|\.)(steampowered\.com|steamcommunity\.com|steam\.link)$/],
  ['github', /(^|\.)github\.com$/],
  ['spotify', /(^|\.)spotify\.com$/],
  ['xiaohongshu', /(^|\.)(xiaohongshu\.com|rednote\.com|xhslink\.com|fxrednote\.seria\.moe)$/],
  ['weibo', /(^|\.)weibo\.(com|cn)$/],
  ['zhihu', /(^|\.)zhihu\.com$/],
  ['niconico', /(^|\.)nicovideo\.jp$|(^|\.)nico\.ms$/],
  ['vimeo', /(^|\.)vimeo\.com$/],
  ['discord', /(^|\.)discord\.com$|(^|\.)discordapp\.com$/]
];

export function classifyPlatform(originalUrl, normalizedUrl = '') {
  const prefix = String(normalizedUrl).split(':')[0];
  if (prefix === 'x') return 'twitter';
  if (PLATFORM_IDS.includes(prefix)) return prefix;
  try {
    const host = new URL(originalUrl).hostname.toLowerCase();
    return HOST_PLATFORM.find(([, pattern]) => pattern.test(host))?.[0] ?? 'other';
  } catch {
    return 'other';
  }
}

export function sanitizePlatforms(values) {
  if (!Array.isArray(values)) return null;
  return [...new Set(values.filter((value) => PLATFORM_IDS.includes(value)))];
}
