# Nicole — Old Intel Recycling

English | [繁體中文](README.zh-TW.md)

A Discord duplicate-link detection bot

![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933?logo=node.js&logoColor=white)
![discord.js](https://img.shields.io/badge/discord.js-14-5865F2?logo=discord&logoColor=white)
![Version](https://img.shields.io/badge/Version-0.7.2-pink)
![License](https://img.shields.io/badge/License-MIT-blue)

When someone posts a link that was already posted before, Nicole adds a ♻️ reaction and replies with who posted it first, when, and a link to the original message. The bot never deletes or edits any user message.

The default persona is "Nicole — Old Intel Recycling", inspired by Nicole from *Zenless Zone Zero*. You can also switch to Fu Xuan, Silver Wolf, Furina, or a neutral mode. This is an unofficial fan project and is not affiliated with HoYoverse / miHoYo. This repository does not include character avatar assets; the screenshots below are from real use with personal information masked. The MIT License applies to the code; character names and artwork remain the property of their respective owners.

For the full step-by-step setup, see [docs/SETUP.zh-TW.md](docs/SETUP.zh-TW.md) (SOP v1.1; the setup guide is currently in Traditional Chinese).

## Screenshots

<table>
  <tr>
    <td align="center" valign="top" width="50%"><img src="docs/assets/duplicate-link.png" width="420" alt="Duplicate link recycled"></td>
    <td align="center" valign="top" width="50%"><img src="docs/assets/link-config.png" width="420" alt="link-config platform and reaction settings"></td>
  </tr>
  <tr>
    <td align="center"><sub>Duplicate link recycled: adds a ♻️ reaction and replies with the first post time and original message link</sub></td>
    <td align="center"><sub><code>/link-config</code>: multi-select platform categories, toggle the recycle and signature reactions</sub></td>
  </tr>
  <tr>
    <td align="center" valign="top" width="50%"><img src="docs/assets/link-check.png" width="420" alt="link-check found a record"></td>
    <td align="center" valign="top" width="50%"><img src="docs/assets/link-stats.png" width="420" alt="link-stats ledger statistics"></td>
  </tr>
  <tr>
    <td align="center"><sub><code>/link-check</code>: check whether a link was posted before, showing the first poster and total count</sub></td>
    <td align="center"><sub><code>/link-stats</code>: total distinct links and total posts recorded for the server</sub></td>
  </tr>
</table>

## Features

- Only **Twitter/X** is enabled by default, covering `twitter.com`, `x.com`, `fxtwitter.com`, `vxtwitter.com`, `fixupx.com`, `fixvx.com` and other mirror domains, matched by Tweet ID.
- `/link-config` uses a select menu to toggle 25 platform categories; only Twitter/X is on by default. See "Supported platforms" below for the full list.
- Server-level defaults with per-channel overrides; only members with the Manage Server permission can change settings.
- Settings are stored in PostgreSQL and survive restarts and redeploys; local JSON mode also persists.
- Disabled platforms get no warnings, no reactions, and no new history index; disabling a platform does not delete existing records.
- The main reaction is ♻️ by default; 💸 is an optional Nicole signature reaction and can be on at the same time. Both can be customized or disabled individually.
- Normalizes tracking parameters, `www`, http/https, trailing slashes, and each platform's common content ID formats.
- Data is isolated by Discord Guild ID; no cross-server lookups.
- The first post is determined by the original Discord message timestamp, not by database write time.
- History backfill respects platform and channel settings, with cursor resume, batch rate limiting, duplicate-write protection, and no historical duplicate alerts.
- By default only channels listed in `MONITORED_CHANNEL_IDS` are monitored; if unset and `ALLOW_ALL_CHANNELS=false`, nothing is monitored automatically. Threads under a monitored channel are monitored too and inherit that channel's settings (unless the thread itself has an override).
- Health check `/health` verifies both the Discord connection and the database.

## Supported platforms

Each platform below can be enabled or disabled individually in `/link-config`. Newly added platforms are never auto-enabled and do not change existing server or channel settings.

| Platform | Scope / matching |
| --- | --- |
| Twitter / X | `twitter.com`, `x.com`, FxTwitter, VxTwitter, FixupX, FixVX, matched by Tweet ID |
| YouTube | watch, Shorts, Live, embed, `youtu.be`, matched by video ID |
| Bilibili | Video BV/av, bangumi ep/ss, articles cv; `b23.tv` short links matched by short code |
| Pixiv | Artwork ID |
| Reddit | Post ID and `redd.it` |
| Instagram | Post, Reels, TV shortcode |
| Threads | `threads.net` / `threads.com` post ID |
| Facebook | Post / video / Reels ID, share links and `fb.watch` short codes |
| TikTok | Video ID; `vm` / `vt` short links matched by short code |
| Bluesky | Account and post record key |
| PTT | Official, PTTweb, BePTT, MoPTT, NextPTT, WEB PTT matched by board + article filename; Disp by board + AID |
| Dcard | Article ID |
| Bahamut (巴哈姆特) | Board and article number |
| Plurk | Post ID |
| Twitch | VOD ID and Clip ID; channel pages matched by normalized URL |
| Steam | Store App ID; community pages matched by normalized URL |
| GitHub | Repository, Issue, Pull Request |
| Spotify | Track, album, playlist, artist, podcast show/episode ID |
| Xiaohongshu (小紅書) | Note ID; `xhslink.com` matched by short code |
| Weibo (微博) | Post ID |
| Zhihu (知乎) | Question, answer and column article ID |
| Niconico | Video ID and `nico.ms` |
| Vimeo | Video ID |
| Discord | Server / channel / message ID |
| Other URLs | Any http/https link not on the platforms above, matched by normalized URL |

Short URLs are not actively expanded by the bot, to avoid fetching untrusted redirects; a short link and its expanded original may therefore be treated as different records for now.

### Embed Fixer compatibility

When used alongside [seriaati/embed-fixer](https://github.com/seriaati/embed-fixer), Nicole recognizes its fixer domains (for example `fixupx.com`, `phixiv.net`, `tnktok.com`, `vxreddit.com`, `oginstagram.com`, `fxbsky.app`, `fxbilibili.seria.moe`, `fixthreads.seria.moe`, `fxptt.seria.moe`, `koutube.com`, `fxrednote.seria.moe`) and maps them back to the original platform content ID, so the original link and the fixed link count as the same intel. When Embed Fixer deletes the original message and reposts via webhook, Nicole transfers the record to the visible webhook message while keeping the original author and timestamp; duplicate alerts also land on the webhook message. FurAffinity, Iwara, Kemono, Tumblr, DeviantArt, Pinterest and HoYoLAB have no dedicated platform toggle; with "Other URLs" enabled they are matched by content ID as well.

## Default avatar

This repository does not include character avatar assets. When creating your own Discord Application, please prepare your own bot avatar.

## Commands

- `/link-config`: Manage Server permission; configure platforms and reactions, for server defaults or channel overrides.
- `/link-check url:`: Check whether a link has been posted before.
- `/link-stats`: View server statistics.
- `/link-backfill limit: resume: reset:`: Admin scan of old messages in the current channel; resumable or resettable cursor.
- `/link-forget url:`: Admin delete of a link record.

## Quick start

Requires Node.js 20 or newer. The repository has a `package-lock.json`; use `npm ci`, not `npm install`, to avoid changing locked versions.

```bash
npm ci
cp .env.example .env
# Edit .env: fill in DISCORD_TOKEN and set MONITORED_CHANNEL_IDS to a test channel ID
npm start
```

You must enable the **Message Content Intent** in the Discord Developer Portal, otherwise the bot cannot read links in regular messages. For a private bot, first set Install Link to None under Installation, then turn off Public Bot on the Bot page, and finally invite it via the OAuth2 URL Generator or a manual URL; see SOP v1.1 for the full order (setup guide currently in Traditional Chinese).

The bot only needs View Channel, Read Message History, Send Messages, Embed Links, Add Reactions and Use Application Commands. It does not need Administrator, nor Manage Messages to mark duplicate links; `/link-backfill` and `/link-forget` command visibility is controlled by Manage Messages.

## Altare deployment summary

1. Merge to `main` only after the feature branch passes GitHub Actions.
2. The Altare App deploys from GitHub `main`, Node.js 24, install command `npm ci`, start command `npm start`.
3. Create an Altare Postgres Always Free database and connect it to the App so Altare injects `DATABASE_URL` automatically.
4. Set `DISCORD_TOKEN`, `PERSONA=nicole`, `MONITORED_CHANNEL_IDS` and `ALLOW_ALL_CHANNELS=false` in the App environment variables.
5. Set the health check path to `/health`.
6. After deploying, verify in a test channel, then run `/link-backfill`.

Never put the token in code, the README, or GitHub. Keep it only in Altare environment variables or a local `.env`.

## Persona

```env
PERSONA=nicole
```

Available values: `nicole` (default), `fu-xuan`, `silver-wolf`, `furina`, `neutral`. The Discord display name and avatar must be set in the Developer Portal; the program does not change them automatically. This public repository does not include character avatar assets.

## Configuration

| Environment variable | Default | Description |
| --- | --- | --- |
| `DISCORD_TOKEN` | none | Discord Bot Token, required |
| `PERSONA` | `nicole` | Persona |
| `DATABASE_URL` | none | Postgres connection string; takes priority when set |
| `DATABASE_SSL_VERIFY` | `false` | Set `true` to verify the Postgres certificate (needs a trusted CA; keep off for Altare self-signed certificates) |
| `DATA_FILE` | `./data/links.json` | JSON file used when there is no Postgres |
| `MONITORED_CHANNEL_IDS` | example value | Only monitor these channels, comma-separated; change to a test channel ID before deploying |
| `ALLOW_ALL_CHANNELS` | `false` | Monitor all readable channels when none are specified |
| `IGNORED_CHANNEL_IDS` | empty | Channels to ignore |
| `IGNORED_DOMAINS` | empty | Domains to ignore |
| `IGNORE_BOTS` | `true` | Ignore other bots |
| `IGNORE_SAME_AUTHOR` | `false` | Do not flag reposts by the same person |
| `REPLY_TO_DUPLICATES` | `true` | Reply on duplicates |
| `REACT_TO_DUPLICATES` | `true` | Add a reaction on duplicates |
| `BACKFILL_MAX_MESSAGES` | `10000` | Max messages per backfill run |
| `BACKFILL_BATCH_DELAY_MS` | `350` | Delay between backfill batches, in milliseconds |

Platforms and reactions are not set via environment variables; use `/link-config`. By default only Twitter/X is enabled, ♻️ is on, and 💸 is off.

## Tests

```bash
npm ci
npm test
npm run check
```

## Privacy

The bot only stores links, normalized identifiers needed for platform matching, server / channel / message / author IDs, original message timestamps and settings. It does not store full message content. Only use it in servers where members are aware and you have the right to manage it.

## License

The code is MIT licensed. Character names and related trademarks belong to their respective owners.
