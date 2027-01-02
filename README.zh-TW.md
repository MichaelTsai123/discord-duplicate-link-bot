# 妮可・舊情報回收屋

[English](README.md) | 繁體中文

Discord 重複連結標記 Bot

![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933?logo=node.js&logoColor=white)
![discord.js](https://img.shields.io/badge/discord.js-14-5865F2?logo=discord&logoColor=white)
![Version](https://img.shields.io/badge/Version-0.7.2-pink)
![License](https://img.shields.io/badge/License-MIT-blue)

有人在 Discord 貼出以前已經貼過的連結時，妮可會加上 ♻️，並回覆「♻️ 舊情報回收成功！」、第一次貼出的人、時間與原訊息連結。Bot 不刪除、不修改任何使用者訊息。

預設人格是《絕區零》妮可風格的「妮可・舊情報回收屋」，也可切換符玄、銀狼、芙寧娜或中性模式。這是非官方粉絲專案，與 HoYoverse／米哈遊無關；本倉庫不附角色頭像素材，下方截圖為實際使用畫面，個人資訊已遮蔽；MIT License 適用於程式碼，角色名稱與圖片權利仍屬各自權利人。

完整逐步設定請看 [docs/SETUP.zh-TW.md](docs/SETUP.zh-TW.md)（SOP v1.1）。

## 實際畫面

<table>
  <tr>
    <td align="center" valign="top" width="50%"><img src="docs/assets/duplicate-link.png" width="420" alt="重複連結回收成功"></td>
    <td align="center" valign="top" width="50%"><img src="docs/assets/link-config.png" width="420" alt="link-config 平台與反應設定"></td>
  </tr>
  <tr>
    <td align="center"><sub>重複連結回收：加上 ♻️ 反應並回覆第一次貼出的時間與原訊息連結</sub></td>
    <td align="center"><sub><code>/link-config</code>：多選啟用平台分類，開關回收反應與特色反應</sub></td>
  </tr>
  <tr>
    <td align="center" valign="top" width="50%"><img src="docs/assets/link-check.png" width="420" alt="link-check 找到情報紀錄"></td>
    <td align="center" valign="top" width="50%"><img src="docs/assets/link-stats.png" width="420" alt="link-stats 情報帳本統計"></td>
  </tr>
  <tr>
    <td align="center"><sub><code>/link-check</code>：查詢連結是否貼過，顯示首次提供者與累計次數</sub></td>
    <td align="center"><sub><code>/link-stats</code>：伺服器累計收錄的不同連結數與總次數</sub></td>
  </tr>
</table>

## 功能

- 預設只啟用 **Twitter/X**，涵蓋 `twitter.com`、`x.com`、`fxtwitter.com`、`vxtwitter.com`、`fixupx.com`、`fixvx.com` 等替代網域，以 Tweet ID 統一比對。
- `/link-config` 用 Select Menu 多選 25 種平台分類，預設只啟用 Twitter/X；完整清單見下方「支援平台」。
- 支援伺服器層級預設與個別頻道覆寫；只有具備「管理伺服器」權限的人可以修改。
- 設定保存於 PostgreSQL，重新啟動或重新部署後保留；本機 JSON 模式也會保存。
- 未啟用平台不發警告、不加表情反應、不新增歷史索引；關閉平台不會刪除既有紀錄。
- 預設主要反應 ♻️；💸 是可選的妮可特色反應，可同時開啟。兩者都可自訂或個別停用。
- 正規化追蹤參數、`www`、http/https、結尾斜線，以及各支援平台常見的內容 ID 格式。
- 資料依 Discord Guild ID 隔離，不跨伺服器查詢。
- 第一次貼文依原始 Discord 訊息時間判定，不依資料庫寫入時間。
- 歷史回填遵守平台與頻道設定，具備游標續傳、批次限速、防重複寫入，且不發送歷史重複提醒。
- 預設只監控 `MONITORED_CHANNEL_IDS` 指定的測試頻道；未設定且 `ALLOW_ALL_CHANNELS=false` 時不自動監控。指定頻道底下的討論串會一併監控，並繼承該頻道的設定（討論串本身有覆寫時以覆寫為準）。
- Health Check `/health` 同時檢查 Discord 連線與資料庫。

## 支援平台

`/link-config` 可個別啟用或停用下列平台。新增平台預設不會自動開啟，不會改變既有伺服器或頻道設定。

| 平台 | 辨識範圍／比對方式 |
| --- | --- |
| Twitter / X | `twitter.com`、`x.com`、FxTwitter、VxTwitter、FixupX、FixVX，以 Tweet ID 比對 |
| YouTube | watch、Shorts、Live、embed、`youtu.be`，以影片 ID 比對 |
| Bilibili | 影片 BV/av、番劇 ep/ss、專欄 cv；`b23.tv` 短連結以短碼比對 |
| Pixiv | 作品 ID |
| Reddit | 貼文 ID 與 `redd.it` |
| Instagram | 貼文、Reels、TV shortcode |
| Threads | `threads.net` / `threads.com` 貼文 ID |
| Facebook | 貼文／影片／Reels ID、分享連結與 `fb.watch` 短碼 |
| TikTok | 影片 ID；`vm` / `vt` 短連結以短碼比對 |
| Bluesky | 帳號與貼文 record key |
| PTT | 官方、PTTweb、BePTT、MoPTT、NextPTT、WEB批踢踢以看板＋文章檔名比對；Disp 以看板＋AID 比對 |
| Dcard | 文章 ID |
| 巴哈姆特 | 看板與文章序號 |
| Plurk | 噗文 ID |
| Twitch | VOD ID 與 Clip ID；頻道頁以正規化網址比對 |
| Steam | 商店 App ID；社群頁以正規化網址比對 |
| GitHub | Repository、Issue、Pull Request |
| Spotify | 歌曲、專輯、播放清單、藝人、Podcast 節目／單集 ID |
| 小紅書 | 筆記 ID；`xhslink.com` 以短碼比對 |
| 微博 | 貼文 ID |
| 知乎 | 問題、回答與專欄文章 ID |
| Niconico | 影片 ID 與 `nico.ms` |
| Vimeo | 影片 ID |
| Discord | 伺服器／頻道／訊息 ID |
| 其他一般網址 | 不屬於以上平台的 http/https 連結，以正規化網址比對 |

短網址不會被 Bot 主動展開，避免抓取不可信轉址；因此短連結與展開後的原始連結目前可能被視為不同紀錄。

### Embed Fixer 兼容

與 [seriaati/embed-fixer](https://github.com/seriaati/embed-fixer) 同時使用時，妮可會辨識其修復網域（例如 `fixupx.com`、`phixiv.net`、`tnktok.com`、`vxreddit.com`、`oginstagram.com`、`fxbsky.app`、`fxbilibili.seria.moe`、`fixthreads.seria.moe`、`fxptt.seria.moe`、`koutube.com`、`fxrednote.seria.moe`），並映射回原平台內容 ID，所以原始連結與修復後連結會判為同一份情報。Embed Fixer 刪除原訊息並以 Webhook 重送時，妮可會把紀錄轉移到看得見的 Webhook 訊息，同時保留原作者與原始時間；重複提醒也會落在 Webhook 訊息上。FurAffinity、Iwara、Kemono、Tumblr、DeviantArt、Pinterest、HoYoLAB 沒有獨立平台開關，啟用「其他一般網址」時同樣會以內容 ID 比對。

## 預設頭像

本倉庫不附角色頭像素材；建立自己的 Discord Application 時，請自行準備 Bot 頭像。

## 指令

- `/link-config`：管理伺服器權限；設定平台與表情反應，可選伺服器預設或頻道覆寫。
- `/link-check url:`：查詢連結是否貼過。
- `/link-stats`：查看伺服器統計。
- `/link-backfill limit: resume: reset:`：管理員掃描目前頻道舊訊息；可續傳或重置游標。
- `/link-forget url:`：管理員刪除某個連結的紀錄。

## 快速開始

需要 Node.js 20 以上。倉庫有 `package-lock.json`，請使用 `npm ci`，不要用 `npm install` 改動鎖定版本。

```bash
npm ci
cp .env.example .env
# 編輯 .env：填 DISCORD_TOKEN，並把 MONITORED_CHANNEL_IDS 改成測試頻道 ID
npm start
```

Discord Developer Portal 必須開啟 **Message Content Intent**，否則 Bot 讀不到一般訊息中的連結。私人 Bot 請先在 Installation 把 Install Link 設為 None，再到 Bot 頁關閉 Public Bot，最後用 OAuth2 URL Generator 或手動 URL 邀請；完整順序見 SOP v1.1。

Bot 權限只需要 View Channel、Read Message History、Send Messages、Embed Links、Add Reactions 與 Use Application Commands。不需要 Administrator，也不需要 Manage Messages 來標記重複連結；`/link-backfill` 與 `/link-forget` 的指令可見性則以 Manage Messages 控制。

## Altare 部署摘要

1. 功能分支通過 GitHub Actions 後再合併 `main`。
2. Altare App 從 GitHub `main` 部署，Node.js 24，Install command 用 `npm ci`，Start command 用 `npm start`。
3. 建立 Altare Postgres Always Free 資料庫並 Connect 到 App，讓 Altare 自動注入 `DATABASE_URL`。
4. 在 App 環境變數設定 `DISCORD_TOKEN`、`PERSONA=nicole`、`MONITORED_CHANNEL_IDS` 與 `ALLOW_ALL_CHANNELS=false`。
5. Health check path 設 `/health`。
6. 部署後用測試頻道驗收，再執行 `/link-backfill`。

不要把 Token 寫進程式碼、README 或 GitHub。Token 只放在 Altare 環境變數或本機 `.env`。

## 人格切換

```env
PERSONA=nicole
```

可用值：`nicole`（預設）、`fu-xuan`、`silver-wolf`、`furina`、`neutral`。Discord 顯示名稱與頭像要在 Developer Portal 設定，程式不會自動更改。公開倉庫不附角色頭像素材。

## 設定

| 環境變數 | 預設 | 說明 |
| --- | --- | --- |
| `DISCORD_TOKEN` | 無 | Discord Bot Token，必填 |
| `PERSONA` | `nicole` | 人格 |
| `DATABASE_URL` | 無 | Postgres 連線字串；有值時優先使用 |
| `DATABASE_SSL_VERIFY` | `false` | 設 `true` 時驗證 Postgres 憑證（需受信任 CA；Altare 自簽憑證請保持關閉） |
| `DATA_FILE` | `./data/links.json` | 沒有 Postgres 時的 JSON 檔案 |
| `MONITORED_CHANNEL_IDS` | 範例值 | 只監控這些頻道，逗號分隔；部署前改成測試頻道 ID |
| `ALLOW_ALL_CHANNELS` | `false` | 是否在未指定頻道時監控所有可讀頻道 |
| `IGNORED_CHANNEL_IDS` | 空 | 忽略這些頻道 |
| `IGNORED_DOMAINS` | 空 | 忽略這些網域 |
| `IGNORE_BOTS` | `true` | 是否忽略其他 Bot |
| `IGNORE_SAME_AUTHOR` | `false` | 同一人重貼是否不標記 |
| `REPLY_TO_DUPLICATES` | `true` | 重複時是否回覆 |
| `REACT_TO_DUPLICATES` | `true` | 重複時是否加 reaction |
| `BACKFILL_MAX_MESSAGES` | `10000` | 單次回填上限 |
| `BACKFILL_BATCH_DELAY_MS` | `350` | 回填每批之間的延遲毫秒 |

平台與表情反應不在環境變數設定，請用 `/link-config`；預設只啟用 Twitter/X、♻️ 開啟、💸 關閉。

## 測試

```bash
npm ci
npm test
npm run check
```

## 隱私

Bot 只保存連結、平台判定所需的正規化識別碼、伺服器／頻道／訊息／作者 ID、原始訊息時間與設定，不保存完整訊息內容。請只在成員知情且你有權管理的伺服器使用。

## 授權

程式碼使用 MIT License。角色名稱與相關商標屬其權利人所有。
