# Changelog

## 0.7.2 - 2026-12-27

- Threads under a monitored channel are now monitored too, inheriting the parent channel's settings unless the thread has its own override.
- Docker image runs as the unprivileged `node` user with a writable `/app/data`.
- JSON backfill writes are batched per fetched page instead of rewriting the whole file per link.
- CJK text glued directly after a short link (youtu.be, b23.tv, vm.tiktok.com, ...) no longer corrupts the content ID.

## 0.7.1 - 2026-12-27

- Edits and deletions of messages sent before a restart are now tracked (changes made while the bot is offline are still missed).
- Discord markdown and CJK punctuation are no longer captured as part of URLs.
- GitHub sub-pages and hash-routed URLs are no longer treated as duplicates of each other. Records saved under the old keys are not migrated.
- Reaction settings accept only emoji; backfill cannot run twice at once and stops before the reply expires.
- A failed JSON write no longer blocks later writes.
- Optional `DATABASE_SSL_VERIFY=true` enables Postgres certificate verification.

## 0.7.0 - 2026-12-26

- Embed Fixer 完整兼容：辨識 seriaati/embed-fixer 全部修復網域並映射回原平台內容 ID，原始連結與修復後連結判為同一份情報。
- Embed Fixer 刪除原訊息並以 Webhook 重送時，紀錄轉移到 Webhook 訊息並保留原作者與原始時間；重複提醒延遲數秒以落在看得見的 Webhook 訊息，普通刪除仍會在寬限期後移除紀錄。
- 新增 Embed Fixer 網域對照與紀錄轉移測試。

## 0.6.1 - 2026-12-26

- SOP 狀態同步至 v0.6.1、25 類平台與 17 項測試，避免文件仍停留在 v0.2.0。

## 0.6.0 - 2026-12-26

- 平台預設清單擴充至 Discord Select Menu 上限 25 類：新增 Bilibili、Threads、Facebook、Dcard、巴哈姆特、Plurk、Twitch、Steam、GitHub、Spotify、小紅書、微博、知乎、Niconico、Vimeo、Discord；新平台預設不自動啟用。
- 補上各平台常見內容 ID 正規化，README 新增完整支援平台表與短網址限制說明。
- `/link-config` 改為已啟用清單與未啟用精簡清單，避免 25 個平台把 Embed 拉得過長。

## 0.5.2 - 2026-12-26

- `/link-config` 平台與反應狀態改為左右兩欄對齊，狀態圓點不再因名稱長度錯位。

## 0.5.1 - 2026-12-26

- PTT 網址補齊 WEB批踢踢 `webptt.com/m.aspx?n=bbs/...`、Disp `disp.cc/ptt/看板/AID`、官方精華區 `/man/...` 與 `bbs.ptt.cc` 主機；Disp AID 型與文章檔名型目前分開比對，短網址不展開。

## 0.5.0 - 2026-12-26

- 新增 PTT 平台，可在 `/link-config` 啟用；`ptt.cc`、PTTweb、BePTT、MoPTT、NextPTT 的同一篇文章以看板與文章檔名統一比對。

## 0.4.0 - 2026-12-26

- 依妮可專屬配色重整 Discord UI：妮可粉 #E5A0BB、回收綠 #57B894、丁尼金 #E8B65D、錯誤紅 #ED4245；重複提醒顯示來源平台與相對時間，Footer 改為「狡兔屋情報檔案」，原訊息改 Link Button。
- `/link-check` 改精簡 Embed 並區分找到／尚無紀錄；`/link-config` 分區列出全部實際支援平台的啟用狀態，按鈕依狀態切換文案與顏色，修改後更新原訊息。
- 新增妮可本地隨機台詞池，依一般重複、本人重貼、多次重複、久遠情報、查詢、設定成功與權限不足情境選句，不串接 AI API。

## 0.3.0 - 2026-12-26

- Discord 回覆全面改為彩色 Embed 排版：重複提醒、查詢、設定與統計依用途使用妮可粉、帳本金、回收青綠等色碼，加入妮可頭像、欄位排版與原訊息按鈕。

## 0.2.2 - 2026-12-26

- Twitter/X 替代網域新增 `fixvx.com`，與 `x.com` 等網域以 Tweet ID 統一比對。

## 0.2.1 - 2026-12-26

- 修正 Altare Postgres `sslmode=require` 與自簽憑證鏈造成 `DEPTH_ZERO_SELF_SIGNED_CERT` 無法啟動的問題；TLS 加密維持開啟。

## 0.2.0 - 2026-12-26

- 妮可預設反應改為 ♻️，回覆標題改為「♻️ 舊情報回收成功！」。
- 💸 保留為可選的妮可特色反應，可與 ♻️ 同時開啟。
- 新增 `/link-config`：Select Menu 多選監控平台，並可自訂及啟停兩種表情反應。
- 支援 Twitter/X、YouTube、Pixiv、Reddit、Instagram、TikTok、Bluesky 與其他一般網址；預設只啟用 Twitter/X。
- 支援伺服器預設與個別頻道覆寫，設定保存於 PostgreSQL；JSON 模式也會持久化。
- 未啟用平台不提醒、不加反應、不新增歷史索引；關閉平台不刪除既有紀錄。
- 歷史回填遵守平台與頻道設定，新增游標續傳、批次限速與防重複寫入。
- 預設只監控 `MONITORED_CHANNEL_IDS` 指定頻道；未設定時不自動監控。
- Health Check 同時檢查 Discord 與資料庫。
- SOP 更新為 v1.1，補上私人 Bot 安裝順序、Altare 免費額度、備份還原、回滾與公開前歷史掃描。

## 0.1.0 - 2026-12-26

- 初版重複連結標記、原訊息連結、歷史回填與查詢指令。
- Altare Postgres 或本機 JSON 儲存。
- 妮可、符玄、銀狼、芙寧娜與中性人格。
