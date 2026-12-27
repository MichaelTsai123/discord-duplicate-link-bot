# 妮可・舊情報回收屋安裝教學

適用版本：Bot v0.7.1  
架構：Discord Bot＋Altare Always Free＋PostgreSQL＋GitHub  
最後審查：2026-12-26

這份教學保留完整逐步操作。Token 只貼進 Altare 環境變數，不要提交到 GitHub、放進截圖或公開文件。

## 0. 實作狀態與重要前提

### 已實作並驗證（本機自動測試）

- Twitter/X 替代網域以 Tweet ID 統一比對。
- 25 類平台分類與常見內容 ID 正規化，包含 Bilibili、PTT 多種閱讀站、Threads、Facebook、Dcard、巴哈姆特等；完整清單以 README「支援平台」為準。
- 預設只啟用 Twitter/X；預設反應 ♻️ 開啟、💸 關閉。
- 伺服器／頻道設定合併邏輯。
- JSON 模式的設定、回填游標持久化與 Guild ID 隔離。
- 19 項 Node.js 自動測試與語法檢查。

### 部署後建議自行驗收

- `/link-config` Select Menu、按鈕與自訂表情 Modal 在真實 Discord 的操作。
- PostgreSQL 設定表、回填游標表與資料持久化。
- Altare GitHub 部署、環境變數、Health Check 與重新部署。
- Discord 訊息建立、編輯、刪除與歷史回填的真實權限行為。
- GitHub Actions CI 與 Altare 部署版本請在各自後台確認。

### 尚未實作

- 短網址展開後再比對，例如 `vm.tiktok.com` 與一般短網址目前只用短碼本身比對，不抓取不可信轉址。
- Embed Fixer 修復網域與 Webhook 重送已兼容，並已完成真實 Discord 雙 Bot 驗收。
- 網頁管理後台。
- 本倉庫不附角色圖片；不包含官方角色圖片。
- 不需要付費服務即可用 Altare Always Free 部署。

## 1. 準備

- GitHub 倉庫：`MichaelTsai123/discord-duplicate-link-bot`，或你自己的 Fork。
- Altare 帳號：使用 Always Free 即可。
- Discord 伺服器：你必須有「管理伺服器」權限才能邀請 Bot；修改 `/link-config` 也需要「管理伺服器」權限。
- 測試頻道：先建立或指定一個專用測試頻道，不要一開始監控全伺服器。
- 頭像檔：本倉庫不附角色圖片，請自行準備。

## 2. 建立 Discord Application 與私人 Bot

### 2.1 建立 Application

1. 開啟 [Discord Developer Portal](https://discord.com/developers/applications)。
2. 右上角按 **New Application**。
3. Name 填 `妮可・舊情報回收屋`，勾選同意條款，按 **Create**。
4. 左側進入 **General Information**：
   - App Icon 上傳妮可頭像 PNG。
   - Description 填：`有人貼出以前貼過的連結時，妮可會加上 ♻️，並附上第一次貼文的連結。舊情報回收成功！`
   - Tags 可填 `utility`、`moderation`、`links`。
   - 按 **Save Changes**。

### 2.2 先處理 Installation，再關閉 Public Bot

私人 Bot 的順序很重要。Discord Provided Link 通常需要 Public Bot；若先開著 Discord Provided Link，Portal 可能不讓你關閉 Public Bot。

1. 左側進入 **Installation**。
2. **Installation Contexts** 只勾 **Guild Install**；不要勾 **User Install**。這隻 Bot 要讀伺服器頻道訊息，不做個人帳號安裝。
3. **Install Link** 選 **None**，按 **Save Changes**。
4. 如果畫面有 **Default Install Settings**，在 Guild Install 設定：
   - Scopes：`bot`、`applications.commands`
   - Permissions：View Channel、Read Message History、Send Messages、Embed Links、Add Reactions
   - 不要勾 Administrator。
   - 按 **Save Changes**。
5. 左側進入 **Bot**。
6. Username 填 `妮可・舊情報回收屋`。
7. Avatar 上傳同一張妮可頭像 PNG。General Information 的 App Icon 與 Bot Avatar 是兩個位置，都要設定。
8. **Public Bot** 關閉。這樣只有你與開發團隊能把 Bot 加進伺服器。
9. **Require OAuth2 Code Grant** 保持關閉。
10. 往下找到 **Privileged Gateway Intents**，開啟 **Message Content Intent**。沒開的話，Bot 讀不到一般訊息裡的連結。
11. Presence Intent 與 Server Members Intent 不需要開啟。
12. 按 **Save Changes**。
13. 在 Bot 頁按 **Reset Token**，完成驗證後複製 Token。下一步直接貼進 Altare，不要提交到 GitHub。

### 2.3 產生私人邀請連結

因為 Install Link 已設為 None，使用 OAuth2 URL Generator：

1. 左側進入 **OAuth2 → URL Generator**。
2. Scopes 勾 `bot` 與 `applications.commands`。
3. Bot Permissions 勾：
   - View Channel
   - Read Message History
   - Send Messages
   - Embed Links
   - Add Reactions
4. 不要勾 Administrator，也不需要 Manage Messages 來標記重複連結。
5. 複製畫面下方 URL。權限整數應為 `85056`；如果不同，先檢查是否多勾或少勾。
6. 先不要公開分享這個 URL。等 Altare 部署完成後再開啟邀請。

手動 URL 格式如下，把 `YOUR_APPLICATION_ID` 換成 General Information 的 Application ID：

```text
https://discord.com/oauth2/authorize?client_id=YOUR_APPLICATION_ID&scope=bot+applications.commands&permissions=85056
```

## 3. GitHub 與 CI 流程

### 3.1 同步程式碼到 GitHub

把程式碼推到自己的倉庫或 Fork 的 `main`。若使用 GitHub App 推送，先確認 App 已授權該倉庫與 workflow 權限。

推送前確認沒有 `.env`、Token、資料庫檔案、Discord 頻道 ID 或個人截圖。`.env.example` 只能有空 Token 與範例頻道 ID。

### 3.2 之後更新走分支與 PR

1. 從 `main` 建立功能分支，例如 `feat/link-config`。
2. 推送分支並建立 Pull Request。
3. 等 GitHub Actions CI 通過。CI 使用 `npm ci`、`npm test`、`npm run check`。
4. CI 綠燈後才合併到 `main`。
5. Altare 只部署 `main`；不要讓 Altare 直接部署未通過 CI 的功能分支。
6. 如果 GitHub 方案與倉庫設定允許，可啟用 branch protection，要求 CI 通過才能合併。

本機驗證指令：

```bash
npm ci
npm test
npm run check
```

倉庫已有 `package-lock.json`，所以安裝依賴用 `npm ci`，不要用 `npm install` 任意改動鎖定版本。只有刻意升級依賴時才更新 lockfile，並在 PR 說明。

## 4. Altare Always Free 額度與限制

2026-12-26 查到的 Altare 價格頁顯示 Always Free 為 1 個 App、4 GiB RAM、125% CPU、15 GiB App disk；Postgres 為 1 個資料庫、256 MB memory、1 GB storage、每日備份保留 3 天。Altare 文件頁可能與價格頁更新速度不同，實際以你的 Console **Plan usage** 顯示為準。

這隻 Bot 建議只分配：

- RAM：512 MB
- CPU：50%
- Disk：2 GB
- Postgres：256 MB memory、1 GB disk

Always Free 沒有 uptime SLA。Bot Hosting／App Hosting 宣稱閒置不休眠，但免費服務仍可能故障、維護或調整政策；重要資料靠 Postgres 備份與 Discord 歷史回填重建，不要只靠單一副本。

## 5. 在 Altare 建立 Postgres

1. 開啟 [Altare Console](https://console.altare.gg/apps)。
2. 左側或上方進入 **Storage → Postgres**。
3. 按 **Create database**。
4. Name 填 `nicole-links`。
5. Region 選 Asia，優先離台灣近的位置；如果只有 Bangkok／Jakarta，任選其一即可，Bot 對資料庫延遲不敏感。
6. Size 選最小 256 MB，Disk 選 1 GB，確認在 Always Free 額度內，不要選到付費加購。
7. 建立完成後先不要複製密碼，下一步用 Connect 自動注入 `DATABASE_URL`。

## 6. 在 Altare 建立 App

1. 回到 [Altare Apps](https://console.altare.gg/apps)，按 **New app**。
2. 選 **GitHub repository**，按 **Connect GitHub**，安裝 Altare GitHub App 時只勾選 `discord-duplicate-link-bot`。
3. 選倉庫 `MichaelTsai123/discord-duplicate-link-bot`，Branch 選 `main`，Root directory 留空或填 `/`。
4. Build and run 確認：
   - Runtime：Node.js 24
   - Install command：`npm ci`
   - Build command：留空；如果不能留空，填 `npm run check`
   - Start command：`npm start`
   - Health check path：`/health`
5. Region 優先 Singapore；沒有就選離台灣最近的亞洲區。
6. Size 先選 512 MB RAM、50% CPU、2 GB disk；如果免費方案只能選固定規格，就用預設值，但不要超過免費額度。
7. 建立 App。第一次部署可能因還沒有 Token 或測試頻道 ID 而無法正常監控，這是預期行為，下一步補齊。

## 7. 連接 Postgres 與環境變數

### 7.1 連接 Postgres

1. 回到 **Storage → Postgres → nicole-links**。
2. 在 **Connect to an app** 選妮可 App，按 **Connect**。
3. Altare 會自動加入 `DATABASE_URL` 並重新部署。不要把 `DATABASE_URL` 提交到 GitHub 或公開分享。

### 7.2 設定環境變數

回到 App 的 **Deployments → Settings**，加入：

| 變數 | 值 | 說明 |
| --- | --- | --- |
| `DISCORD_TOKEN` | 你的 Bot Token | 標記 Secret |
| `PERSONA` | `nicole` | 妮可人格 |
| `MONITORED_CHANNEL_IDS` | 測試頻道 ID | 只監控指定測試頻道；多個用逗號分隔 |
| `ALLOW_ALL_CHANNELS` | `false` | 未指定頻道時不監控全伺服器 |
| `IGNORE_BOTS` | `true` | 忽略其他 Bot |
| `IGNORE_SAME_AUTHOR` | `false` | 同一人重貼也標記 |
| `REPLY_TO_DUPLICATES` | `true` | 重複時回覆 |
| `REACT_TO_DUPLICATES` | `true` | 重複時加反應 |
| `BACKFILL_MAX_MESSAGES` | `10000` | 單次回填上限 |
| `BACKFILL_BATCH_DELAY_MS` | `350` | 回填限速 |

取得頻道 ID：Discord 設定 → 進階 → 開啟開發者模式，右鍵測試頻道 → 複製頻道 ID。

平台與表情反應不要寫在環境變數，部署後用 `/link-config` 設定。預設只啟用 Twitter/X，♻️ 開啟，💸 關閉。

儲存後等待重新部署。打開 Logs，看到 `妮可・舊情報回收屋 logged in as ...` 代表 Discord 登入成功。若 Logs 出現 `MONITORED_CHANNEL_IDS is empty`，代表測試頻道還沒設定，自動監控會保持關閉。

### 7.3 Health Check

如果 App 有 HTTPS 網址，開啟：

```text
https://你的-altare-app網址/health
```

正常應回傳類似：

```json
{"ok":true,"discord":true,"database":true,"persona":"nicole"}
```

只要 Discord 或 PostgreSQL 任一失敗，`/health` 會回傳 503。Altare 的 Health check path 請設 `/health`。

## 8. 邀請 Bot 進 Discord 伺服器

1. 開啟第 2.3 節產生的私人邀請 URL。
2. 選擇你的伺服器，按繼續並授權。
3. 回到 Discord，確認妮可出現在成員清單且顯示在線。
4. 如果測試頻道有私人權限，到頻道設定 → 權限，把妮可角色或 Bot 成員加入，允許：
   - 查看頻道
   - 讀取訊息歷史
   - 傳送訊息
   - 嵌入連結
   - 新增反應
5. 不要給 Administrator。

## 9. 第一次驗收：預設 Twitter/X 與 ♻️

在 `MONITORED_CHANNEL_IDS` 指定的測試頻道依序做：

1. 貼第一個 X 連結，例如 `https://x.com/example/status/1234567890`。妮可應該不回覆，只建立索引。
2. 再貼同一個連結。妮可應該加 ♻️，回覆標題「♻️ 舊情報回收成功！」，並附第一次貼文者、時間與原訊息連結。
3. 貼同一篇的 FxTwitter 連結，例如 `https://fxtwitter.com/example/status/1234567890`，應該判為重複。
4. 分別測 `twitter.com`、`vxtwitter.com`、`fixupx.com`、`fixvx.com` 同一 Tweet ID，應該判為重複。
5. 貼 YouTube 連結。預設只啟用 Twitter/X，所以妮可不應提醒、不加反應、不新增索引。
6. 輸入 `/link-stats`，確認統計只增加已啟用平台的紀錄。
7. 輸入 `/link-check` 加已貼過的 X 連結，確認查得到。
8. 確認妮可沒有刪除或修改任何使用者訊息。

## 10. 使用 /link-config

只有具備「管理伺服器」權限的人可以修改設定。

### 10.1 伺服器預設

1. 輸入 `/link-config`，scope 選「伺服器預設」。
2. 在 Select Menu 多選要監控的平台：
   - Twitter/X
   - YouTube
   - Pixiv
   - Reddit
   - Instagram
   - TikTok
   - Bluesky
   - 其他一般網址
3. 選完會立即保存到 PostgreSQL。
4. 按「開啟 💸」可同時加入 ♻️ 與 💸；再按一次可關閉 💸。
5. 按「關閉 ♻️」可停用主要反應；兩個反應可以個別啟停。
6. 按「自訂表情符號」可修改主要反應與妮可特色反應。支援一般 Unicode emoji 或 Discord 自訂 emoji token。
7. 關閉某平台後，該平台不再提醒、不加反應、不新增索引，但既有歷史紀錄保留。重新開啟後，舊紀錄仍可被查到。

### 10.2 頻道覆寫

1. 輸入 `/link-config`，scope 選「頻道覆寫」，channel 選目標文字頻道；不選 channel 時使用目前頻道。
2. 設定平台與反應後，只影響該頻道，其他頻道沿用伺服器預設。
3. 按「清除頻道覆寫」可回到伺服器預設。
4. 注意：頻道覆寫只改平台與反應，不會突破 `MONITORED_CHANNEL_IDS` 安全清單。未列入監控清單的頻道仍不自動監控或回填。

## 11. 歷史回填

1. 先用 `/link-config` 確認要回填的平台已啟用。未啟用平台不會新增歷史索引。
2. 在測試頻道輸入 `/link-backfill limit:1000`。
3. Bot 會分批讀取，每批最多 100 則，批次之間依 `BACKFILL_BATCH_DELAY_MS` 延遲限速。
4. 回填不發送歷史重複提醒、不加反應。
5. 同一訊息與同一正規化連結重跑不會重複寫入。
6. 如果中途停止或 App 重啟，再次執行 `/link-backfill` 會依 PostgreSQL 保存的游標續傳。
7. 如果你後來啟用了新平台，想補掃已掃過的舊訊息，請執行 `/link-backfill reset:true` 從最新訊息重新掃描；既有紀錄不會因此重複。
8. 回填完成後，貼一個舊連結，確認妮可找得到原訊息，且第一次貼文時間是原始訊息時間，不是回填時間。

## 12. 重啟與重新部署持久化驗收

1. 在測試頻道貼一個 X 連結，再貼同一個，確認有紀錄。
2. 用 `/link-config` 開啟 💸，並多啟用一個平台，例如 YouTube。
3. 到 Altare App 按 Restart，或重新部署同一個 `main` commit。
4. 等 Logs 顯示登入成功，開啟 `/health` 確認 Discord 與 database 都是 true。
5. 再貼同一個 X 連結，確認妮可仍找得到第一次貼文。
6. 再次執行 `/link-config`，確認 YouTube 與 💸 設定仍保留。
7. 如果回填曾中斷，再執行 `/link-backfill`，確認能從游標續傳。

## 13. 資料庫匯出、還原與版本回滾

### 13.1 Altare 內建備份與還原

1. 到 **Storage → Postgres → nicole-links → Backups**。
2. 免費版每日備份保留 3 天；重大更新前按 **Back up now**。
3. 還原時 Altare 會建立一個新的資料庫，不會直接覆蓋原資料庫。
4. 還原完成後，把新資料庫 Connect 到妮可 App，確認 `DATABASE_URL` 已更新並重新部署。
5. 用 `/health`、`/link-stats`、`/link-check` 驗收後，再決定是否刪除舊資料庫。不要在未驗收前刪除原資料庫。

### 13.2 手動匯出

只在你自己的可信電腦操作，不要把 `DATABASE_URL` 提交到 GitHub 或公開分享。

```bash
pg_dump "$DATABASE_URL" --format=custom --file=nicole-links.dump
```

匯出檔含伺服器、頻道、訊息與作者 ID，請放在私人備份位置，不要提交到 GitHub。`.gitignore` 已排除 `*.dump`、`*.sql` 與 `backups/`。

### 13.3 手動還原到新資料庫

先建立一個新的空 Postgres 資料庫，再還原：

```bash
pg_restore --dbname="$NEW_DATABASE_URL" --clean --if-exists nicole-links.dump
```

還原後把 Altare App 的 `DATABASE_URL` 改成新資料庫，或用 Altare Connect 重新連接，再重新部署並驗收。不要直接覆蓋唯一一份正式資料庫。

### 13.4 程式版本回滾

1. 優先在 Altare **Deployments → History** 選上一個正常 commit，按 Roll back。
2. 如果 Altare 回滾不可用，在 GitHub 建立 revert PR，CI 通過後合併 `main`，讓 Altare 重新部署。
3. 回滾程式不會自動回滾資料庫。v0.2.0 新增的設定表與回填表可保留，舊版程式會忽略它們；不要為了回滾就刪表。
4. 回滾後檢查 `/health`、Logs、`/link-stats` 與測試頻道重複連結。

## 14. 安全檢查

公開 Fork 或分享倉庫前，逐項確認：

1. 確認倉庫可見性符合你的預期。
2. 搜尋目前檔案中的 `DISCORD_TOKEN`、`DATABASE_URL`、Token、密碼與私人頻道 ID，確認只有空值、範例值與文件說明。
3. 掃描完整 Git 歷史，不只掃最新檔案。可用其中一種工具在可信電腦執行：

```bash
gitleaks git --redact .
trufflehog git file://. --only-verified
git log --all -p -- . ':!package-lock.json' | grep -E 'DISCORD_TOKEN=|DATABASE_URL=|ghp_|github_pat_|-----BEGIN'
```

4. 如果歷史中曾出現真 Token 或資料庫密碼，先到 Discord／Altare 輪替密鑰，再處理歷史；只刪最新檔案不夠。
5. 確認沒有 `.env`、資料庫匯出、Discord 伺服器 ID、真實頻道 ID 或個人截圖。
6. 確認 README、`.env.example`、`.gitignore`、CHANGELOG 與實際功能一致。
7. 確認 GitHub Actions CI 綠燈。
8. 若要公開，到 GitHub 倉庫 **Settings → General → Danger Zone → Change repository visibility** 修改可見性。
9. 倉庫公開不代表 Discord Bot 必須公開；Bot 仍可維持 Private Bot。

## 15. 常見問題排查

- Bot 沒反應：檢查 Altare App 是否 Running、Logs 是否登入成功、Message Content Intent 是否開啟、頻道權限是否允許。
- 只有 X 有反應：這是預設值。用 `/link-config` 啟用其他平台。
- 設定了頻道覆寫仍沒反應：檢查該頻道是否在 `MONITORED_CHANNEL_IDS`，以及 `ALLOW_ALL_CHANNELS` 是否仍為 false。
- 回填被拒絕：目前頻道不在監控清單，或執行者沒有 Manage Messages 權限。
- `/link-config` 不能改：執行者需要「管理伺服器」權限。
- Health Check 503：看回傳的 `discord` 與 `database` 哪個是 false，再查 Altare Logs 與 Postgres 狀態。
- Token 外洩：立刻到 Discord Developer Portal → Bot → Reset Token，再更新 Altare 環境變數並重新部署。
- Altare 部署失敗：確認 Install command 是 `npm ci`、Start command 是 `npm start`、Branch 是 `main`、Root directory 正確。
