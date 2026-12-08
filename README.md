# 🔐 2FA

基於 Cloudflare Workers 的兩步驗證金鑰管理系統。免費部署、全球加速、支援 PWA 離線使用。

**[English](README_EN.md)**

**主要特性：** TOTP/HOTP 驗證碼自動生成 · QR 碼掃描/圖片識別/貼上截圖/拖拽圖片新增金鑰 · AES-GCM 256 位加密儲存 · 從 Google Authenticator、Aegis、2FAS、Bitwarden 等應用批次匯入 · 多格式匯出（TXT/JSON/CSV/HTML/Google 遷移QR 碼） · 自動備份與還原 · WebDAV/S3/OneDrive/Google Drive 遠端備份同步 · 設定面板（密碼修改/同步設定） · 深色/淺色主題 · 回應式設計適配手機/平板/桌面

## 🚀 快速部署

> Git 自動建置會直接使用倉庫中的 `wrangler.toml` 部署；當前設定已顯式宣告 `SECRETS_KV`，Wrangler 會在首次部署時自動建立所需 KV，並在後續部署中繼續複用當前 Worker 已繫結的資源。
> 如果你在 Cloudflare Dashboard 中手動設定 Git 建置命令，**部署命令請使用 `npm run deploy`，不要直接寫 `npx wrangler deploy`**，這樣會保留專案裡的版本注入流程，並和倉庫預設部署入口保持一致。

#### 推薦：啟用資料加密

部署後，在 **Cloudflare Dashboard → Worker → Settings → Variables** 中新增 Secret `ENCRYPTION_KEY`：

```bash
# 生成加密金鑰（任選一種）
openssl rand -base64 32
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

> `ENCRYPTION_KEY` 是解密現有資料的主金鑰。**推薦設定**，前提是你會把原始值立即儲存到密碼管理器、離線備份或其他安全位置。
>
> 如果你無法確保儲存原值，**寧可暫時不設定，也不要設定後丟失**：
>
> - 設定後：金鑰列表、自動備份、WebDAV/S3/OneDrive/Google Drive 憑據都會加密儲存
> - 丟失後：Cloudflare 不會再次顯示原值，已有加密資料和加密備份將無法讀取或恢復
> - 當前程式行為：檢測到已有加密資料但缺少 `ENCRYPTION_KEY` 時，會直接鎖定讀取和修改，避免誤覆蓋舊資料

#### 版本更新

一鍵部署生成的是獨立倉庫（非 Fork），升級統一使用 **Sync Upstream** 工作流原地完成。

> ⚠️ **升級前務必先備份資料**：在執行版本更新前，請先通過 **批次匯出** 或 **還原設定 → 匯出備份** 將當前資料匯出到本地，以防操作失敗導致資料丟失。

> ⚠️**首次升級前需要新增工作流檔案**：一鍵部署建立的倉庫如果不包含 `.github/workflows/` 目錄。請先在自己的倉庫中新增檔案 `.github/workflows/sync-upstream.yml`，內容複製自上游倉庫檔案：<https://github.com/wuzf/2fa/blob/main/.github/workflows/sync-upstream.yml>，並提交一次。之後就都按下面步驟原地升級。

1. 開啟一鍵部署時在你 GitHub 上生成的 2fa 倉庫
2. 進入 **Actions** → **Sync Upstream**
3. 點選 **Run workflow**
4. 等待工作流把上游最新程式碼同步到當前倉庫
5. 工作流會自動以最新上游設定為基礎，合併你當前倉庫裡的 Worker 名稱、KV 繫結和常見部署設定
6. Cloudflare 會基於當前倉庫重新部署**同一個 Worker**

這種方式不會動現有 Worker、KV 繫結或 Secrets。**如果你已經設定了 `ENCRYPTION_KEY`，升級時無需重新填寫；如果你沒設定，也照樣用這套流程升級。**

> ⚠️ `ENCRYPTION_KEY` 是解密現有資料的主金鑰，請務必在首次建立時儲存到密碼管理器。Cloudflare Secret 儲存後不會再次顯示原值；正常升級不需要重新填寫，但如果你把它刪了又沒儲存原值，已有加密資料將無法恢復。

#### 如果你想檢查合併結果

`Sync Upstream` 的設計目標是始終在**同一倉庫、同一 Worker**上完成升級。現在工作流會自動合併 `wrangler.toml`，並在摘要中展示與上游的差異，便於你確認哪些值來自本地部署設定：

1. 在 GitHub Actions 的執行摘要裡檢視 `wrangler.toml` diff
2. 開啟當前倉庫裡的 `wrangler.toml`
3. 確認 Worker 名稱、KV 繫結、路由和現有部署設定仍然正確
4. 如果你自己維護了非常特殊的 `wrangler.toml` 設定，再按需要補充提交

> 如果 Cloudflare 沒有自動開始重新部署，也是在 **Deployments** 頁面重新部署當前倉庫的最新提交，而不是刪除後重裝。

## 📖 使用指南

### 新增金鑰

點選右下角 **➕** 懸浮按鈕：

- **掃QR 碼** — 攝像頭掃描 2FA QR 碼，自動填入
- **選擇圖片** — 上傳QR 碼截圖，自動識別
- **貼上截圖** — Ctrl+V 貼上剪貼簿中的QR 碼截圖（適合無攝像頭的 PC 使用者）
- **拖拽圖片** — 直接將QR 碼圖片拖入彈窗，自動識別
- **手動新增** — 輸入服務名稱和 Base32 金鑰（可展開進階設定調整位數/週期/演算法）

### 日常使用

- **複製驗證碼**：直接點選驗證碼數字
- **管理金鑰**：點選卡片右上角 **⋯** → 編輯 / 刪除 / 檢視QR 碼
- **搜尋**：頂部搜尋框按服務名或帳戶名即時搜尋
- **排序**：按新增時間或名稱排序
- **主題**：右下角 🌓 切換淺色/深色/跟隨系統

### 批次匯入

點選懸浮按鈕 → **📥 批次匯入**，支援檔案匯入或文本貼上。

**相容格式：**

| 來源                   | 格式                                    |
| ---------------------- | --------------------------------------- |
| 通用                   | `otpauth://` URI 文本（TXT）、CSV、HTML |
| Google Authenticator   | 遷移QR 碼（`otpauth-migration://`）     |
| Aegis                  | JSON 匯出檔案                           |
| 2FAS                   | `.2fas` 匯出檔案                        |
| Bitwarden              | JSON 匯出檔案                           |
| LastPass Authenticator | JSON 匯出檔案                           |
| andOTP                 | JSON 匯出檔案                           |
| Ente Auth              | 匯出檔案                                |

### 批次匯出

點選懸浮按鈕 → **📤 批次匯出**，支援 TXT、JSON、CSV、HTML 格式，以及生成 **Google Authenticator 遷移QR 碼**（可直接掃碼匯入）。
標準 TXT / JSON / CSV / HTML 匯出在線上時優先使用統一後端格式；離線或請求體過大時會自動回退到本地相容匯出，繼續保證 PWA 可用性。

### 備份與還原

系統自動備份（資料變化後自動觸發 + 每天定時檢查），保留最近 100 個備份（可在設定中調整）。
新建立的備份檔案格式會跟隨 **設定 → 預設匯出格式**；遠端自動備份也會使用相同的副檔名（`txt` / `json` / `csv` / `html`）。

點選懸浮按鈕 → **🔄 還原設定** 檢視備份列表、預覽內容、還原或匯出；也可以上傳從 WebDAV/S3/OneDrive/Google Drive 下載的 `backup_*.(txt|json|csv|html)` 檔案進行預覽和恢復。

#### 遠端備份

支援將備份同步到遠端儲存，資料變更時自動推送，可設定多個備份目標：

- **WebDAV** — 支援標準 WebDAV 協議的網盤或自建服務（⚠️ 不支援經 Cloudflare 代理的服務如堅果雲，會觸發 520 迴環錯誤）
- **S3 相容儲存** — 支援 AWS S3、Cloudflare R2、MinIO、阿里雲 OSS 等 S3 相容服務
- **OneDrive** — 通過 Microsoft OAuth 授權後，將備份寫入 OneDrive 應用專用目錄下的子路徑
- **Google Drive** — 通過 Google OAuth 授權後，將備份寫入 Google Drive 指定目錄

在 **設定 → 同步設定** 中新增和管理遠端備份目標。

遠端備份儲存的是應用生成的同一份備份內容。若建立備份時已設定 `ENCRYPTION_KEY`，遠端檔案內容也是加密密文；恢復時需在 Worker 中保留同一個 `ENCRYPTION_KEY`。

詳細設定步驟見：[網盤備份設定指南](docs/CLOUD_DRIVE_SETUP.md)

### 設定

點選懸浮按鈕 → **⚙️ 設定**：

- **修改密碼** — 更改管理密碼
- **登入有效期** — 自定義 JWT 過期時間
- **預設匯出格式** — 控制匯出按鈕預設格式，也用於新建備份檔案和遠端自動備份的副檔名
- **備份保留數量** — 調整自動備份保留份數
- **遠端備份** — 設定 WebDAV/S3/OneDrive/Google Drive 備份目標
- **退出登入** — 一鍵清除當前會話 Cookie 與本地快取，離線/服務端故障時仍能本地登出

### 安裝為手機應用（PWA）

- **iOS**：Safari 開啟 → 分享按鈕 → 新增到主螢幕
- **Android**：Chrome 開啟 → 選單（⋮）→ 新增到主螢幕

安裝後可像原生應用一樣全屏使用，支援離線訪問。

## 🔒 安全

- **密碼**：PBKDF2-SHA256（100,000 次迭代）加鹽雜湊，JWT 儲存在 HttpOnly + Secure + SameSite=Strict Cookie 中
- **資料加密**：設定 `ENCRYPTION_KEY` 後所有金鑰、備份以及 WebDAV/S3/OneDrive/Google Drive 憑據使用 AES-GCM 256 位加密；請務必儲存原始金鑰，丟失後無法解密已有資料
- **傳輸**：全程 HTTPS，TLS 1.2+
- **隱私**：OTP 在客戶端生成，不收集使用資料，完全開源
- **登入有效期**：預設 30 天，可在設定中自定義，活躍使用自動續期（剩餘 < 7 天時自動延長）

## 🔗 公開 OTP API

無需登入，通過 URL 直接生成驗證碼：

```
https://your-worker.workers.dev/otp/YOUR_SECRET_KEY
https://your-worker.workers.dev/otp/YOUR_SECRET_KEY?digits=8&period=60
https://your-worker.workers.dev/otp/YOUR_SECRET_KEY?type=hotp&counter=5
```

引數：`type`（totp/hotp）、`digits`（6/8）、`period`（30/60/120）、`algorithm`（sha1/sha256/sha512）、`counter`（HOTP 用）

## 📚 更多文件

| 文件                                          | 說明                                                   |
| --------------------------------------------- | ------------------------------------------------------ |
| [部署指南](docs/DEPLOYMENT.md)                | 手動部署、KV 設定、Secrets 管理                        |
| [網盤備份設定指南](docs/CLOUD_DRIVE_SETUP.md) | OneDrive / Google Drive 正體中文設定步驟與簡化設計建議 |
| [API 參考](docs/API_REFERENCE.md)             | 完整 API 端點文件                                      |
| [架構設計](docs/ARCHITECTURE.md)              | 系統架構與技術實現                                     |
| [開發指南](docs/DEVELOPMENT.md)               | 本地開發、測試、程式碼規範                             |
| [PWA 指南](docs/PWA_GUIDE.md)                 | PWA 安裝與離線功能                                     |

## 📄 許可證

[MIT License](LICENSE)
