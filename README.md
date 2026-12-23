# 🔐 2FA

在自己的 Cloudflare 帳戶中一鍵部署兩步驗證器，無需購買伺服器。電腦上用瀏覽器擴充功能自動填碼，手機離線也能查看驗證碼。

<!-- README_LANGUAGE_NAV_START -->

**[正體中文](README.md)** · [English](docs/en/README.md) · [日本語](docs/ja/README.md) · [한국어](docs/ko/README.md) ·
[Deutsch](docs/de/README.md) · [Français](docs/fr/README.md) · [Español](docs/es/README.md) · [Português (Brasil)](docs/pt-BR/README.md) · [Italiano](docs/it/README.md) ·
[Русский](docs/ru/README.md) · [Türkçe](docs/tr/README.md) · [Bahasa Indonesia](docs/id/README.md) · [Tiếng Việt](docs/vi/README.md) · [ไทย](docs/th/README.md)

<!-- README_LANGUAGE_NAV_END -->

**[一鍵部署](https://deploy.workers.cloudflare.com/?url=https://github.com/wuzf/2fa) · [線上體驗](https://2fa-dev.wzf.workers.dev) · [使用指南](https://github.com/wuzf/2fa/wiki) · [線上體驗主題](https://2fa-themes.pages.dev/)**

示範密碼 `2fa-Demo.` · 請勿在示範站輸入真實金鑰。

![桌面端預設主題與手機端 Cupertino 深色主題](docs/images/overview.webp)

![Version](https://img.shields.io/badge/version-2.1.1-blue)
![License](https://img.shields.io/badge/license-MIT-green)
![Platform](https://img.shields.io/badge/platform-Cloudflare%20Workers-orange)

<a name="community-themes"></a>

## 主題預覽

|                                           [Cupertino](https://github.com/wuzf/2fa-theme-cupertino)                                            |                                          [Linear Slate](https://github.com/wuzf/2fa-theme-linear)                                          |                                             [Glassmorphism](https://github.com/wuzf/2fa-theme-glassmorphism)                                              |
| :-------------------------------------------------------------------------------------------------------------------------------------------: | :----------------------------------------------------------------------------------------------------------------------------------------: | :-------------------------------------------------------------------------------------------------------------------------------------------------------: |
| [![Cupertino](https://raw.githubusercontent.com/wuzf/2fa-theme-cupertino/main/preview.webp)](https://2fa-themes.pages.dev/#cupertino-for-2fa) | [![Linear Slate](https://raw.githubusercontent.com/wuzf/2fa-theme-linear/main/preview.webp)](https://2fa-themes.pages.dev/#linear-for-2fa) | [![Glassmorphism](https://raw.githubusercontent.com/wuzf/2fa-theme-glassmorphism/main/preview.webp)](https://2fa-themes.pages.dev/#glassmorphism-for-2fa) |

|                                         [Pixel](https://github.com/wuzf/2fa-theme-pixel)                                          |                                           [Neon Vault](https://github.com/wuzf/2fa-theme-cyberpunk)                                            |                                          [Sketch](https://github.com/wuzf/2fa-theme-sketch)                                          |
| :-------------------------------------------------------------------------------------------------------------------------------: | :--------------------------------------------------------------------------------------------------------------------------------------------: | :----------------------------------------------------------------------------------------------------------------------------------: |
| [![Pixel](https://raw.githubusercontent.com/wuzf/2fa-theme-pixel/main/preview.webp)](https://2fa-themes.pages.dev/#pixel-for-2fa) | [![Neon Vault](https://raw.githubusercontent.com/wuzf/2fa-theme-cyberpunk/main/preview.webp)](https://2fa-themes.pages.dev/#cyberpunk-for-2fa) | [![Sketch](https://raw.githubusercontent.com/wuzf/2fa-theme-sketch/main/preview.webp)](https://2fa-themes.pages.dev/#sketch-for-2fa) |

在 **設定 → 外觀與主題 → 主題 → 社群主題** 中預覽和安裝。查看[全部社群主題](https://github.com/wuzf/2fa-theme-mytheme)。

## 主要特色

- **新增帳號**　掃描 QR Code、貼上截圖或拖入圖片，產生 TOTP 和 HOTP 驗證碼。
- **Steam Guard**　支援 Steam 令牌（5 位字元、30 秒週期、SHA1），可直接新增，也可從 Watt Toolkit（Steam++）匯出的 `.mpo`（含密碼保護與舊版無密碼）或 `.mafile` 檔案批次匯入。
- **遷移帳號**　從 Google Authenticator、Aegis、2FAS、Bitwarden 等批次匯入，支援 TXT、JSON、CSV、HTML 和 Google 遷移 QR Code 匯出。
- **備份與恢復**　可將自動備份同步到 WebDAV、S3、OneDrive 或 Google Drive。配置 `ENCRYPTION_KEY` 後，新建備份使用 AES-256-GCM 加密。

網頁和擴充功能支援 14 種語言，可跟隨瀏覽器或手動切換。不同介面語言匯出的 CSV 和 HTML 備份可相互匯入。

## 🧩 瀏覽器擴充功能

安裝 2FA 驗證助手：**[Chrome Web Store](https://chromewebstore.google.com/detail/2fa-%E9%AA%8C%E8%AF%81%E5%8A%A9%E6%89%8B/lifeiloiefdlbohelpjajdbopeocalhl)** · **[Microsoft Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/kmchncmoddhdlbpfoejeahdjhieghklm)** · **[Firefox Add-ons](https://addons.mozilla.org/zh-TW/firefox/addon/2fa-%E9%AA%8C%E8%AF%81%E5%8A%A9%E6%89%8B/)**。

請使用對應瀏覽器開啟安裝連結。安裝後，在擴充功能設定中填寫自己的 2FA 實例網址，並在同一瀏覽器中登入實例，即可查看、複製及填入 TOTP 驗證碼；自動填入按網站授權，可在首次填入時一併啟用。Steam 帳號會顯示在「全部帳號」中，可查看與複製 5 位 Steam Guard 驗證碼。擴充功能需搭配已部署的本專案使用，介面支援上述 14 種語言。Firefox 桌面版與 Android 版均要求 153 及以上版本，並使用一般分頁；不支援桌面容器分頁及兩端的隱私分頁。Firefox 附加元件商店自 1.2.0 版起支援 Android，尚未完成 Firefox Android 實機驗證。Firefox Android 不提供擴充功能快捷鍵。Edge Android 已有使用者實測可用。

[安裝與使用指南](docs/BROWSER_EXTENSION.md) · [Chrome / Edge 隱私權政策](extension/PRIVACY.md) · [Firefox 隱私權政策](extension/PRIVACY_FIREFOX.md)

如果擴充功能對你有幫助，歡迎在 [Chrome 應用商店](https://chromewebstore.google.com/detail/lifeiloiefdlbohelpjajdbopeocalhl/reviews)、[Microsoft Edge 商店](https://microsoftedge.microsoft.com/addons/detail/kmchncmoddhdlbpfoejeahdjhieghklm) 或 [Firefox 附加元件商店](https://addons.mozilla.org/firefox/addon/2fa-%E9%AA%8C%E8%AF%81%E5%8A%A9%E6%89%8B/reviews/) 留下簡短評分或評價，幫助更多自託管使用者發現它。

## 📸 截圖預覽

|                    桌面端                     |                    平板端                    |                    手機端                    |
| :-------------------------------------------: | :------------------------------------------: | :------------------------------------------: |
| ![桌面端](docs/images/screenshot-desktop.png) | ![平板端](docs/images/screenshot-tablet.png) | ![手機端](docs/images/screenshot-mobile.png) |

## 🚀 快速部署

### 一鍵部署（推薦）

[![Deploy to Cloudflare Workers](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/wuzf/2fa)

> 推薦一鍵部署；所有使用者統一透過 **Sync Upstream** 原地升級，請勿透過刪除 Worker、刪除儲存庫或重新安裝的方式升級。

1. 點選上方按鈕，使用 GitHub 登入並授權
2. 登入 Cloudflare 帳戶，點選 **Deploy** 等待部署完成（KV 儲存自動建立）
3. 開啟 Cloudflare 提供的 Workers 連結，**設定管理密碼**即可開始使用

> Git 自動建置會直接使用儲存庫中的 `wrangler.toml` 部署；目前設定已顯式宣告 `SECRETS_KV`，Wrangler 會在首次部署時自動建立所需 KV，並在後續部署中繼續沿用目前 Worker 已綁定的資源。
> 若你在 Cloudflare Dashboard 中手動設定 Git 建置指令，**部署指令請使用 `npm run deploy`，請勿直接輸入 `npx wrangler deploy`**，以保留專案中的版本注入流程，並與儲存庫預設部署入口維持一致。

#### 推薦：啟用資料加密

部署後，在 **Cloudflare Dashboard → Worker → Settings → Variables** 中新增 Secret `ENCRYPTION_KEY`：

```bash
# 產生加密金鑰（任選一種）
openssl rand -base64 32
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

> `ENCRYPTION_KEY` 是解密現有資料的主金鑰。**強烈建議設定**，前提是請務必將原始數值立即儲存至密碼管理器、離線備份或其他安全位置。
>
> 若你無法確保妥善保管原始數值，**寧可暫時不設定，也切勿在設定後遺失**：
>
> - 設定後：金鑰列表、自動備份、WebDAV/S3/OneDrive/Google Drive 憑證皆會加密儲存
> - 遺失後：Cloudflare 不會再次顯示原值，已有的加密資料與加密備份將無法讀取或復原
> - 目前程式行為：偵測到已有加密資料但缺少 `ENCRYPTION_KEY` 時，會直接鎖定讀取與修改，避免意外覆蓋舊資料

#### 版本更新

一鍵部署產生的是獨立儲存庫（非 Fork），升級統一使用 **Sync Upstream** 工作流程原地完成。

> ⚠️ **升級前務必先備份資料**：在執行版本更新前，請先透過 **批次匯出** 或 **還原配置 → 匯出備份** 將目前資料匯出至本機，以防操作失敗導致資料遺失。

1. 開啟一鍵部署時在你 GitHub 上產生的 2fa 儲存庫
2. 進入 **Actions** → **Sync Upstream**
3. 點選 **Run workflow**，上游分支維持預設的 `main`，發起一次新執行
4. 等待同步完成及 Cloudflare 自動部署，完成後重新整理應用程式即可

工作流程會自動保留你目前儲存庫裡的 Worker 名稱、KV 綁定與常見部署設定，並重新部署**同一個 Worker**。儲存庫中已有的工作流程檔案也會一併保留。

> **沒有 Sync Upstream 入口時**：一鍵部署匯入儲存庫時不會複製 `.github/workflows`，所以新建立的儲存庫裡沒有這個工作流程，第一次升級前要先補上。把下面連結裡的 `OWNER/REPO` 換成你的儲存庫（例如 `alice/2fa`）後在瀏覽器開啟，GitHub 會填好檔名和內容，點選 **Commit changes** 即可：
>
> ```text
> https://github.com/OWNER/REPO/new/main?filename=.github/workflows/sync-upstream.yml&value=%23%20Save%20as%20.github%2Fworkflows%2Fsync-upstream.yml%20in%20your%20repository.%0A%23%20The%20upgrade%20steps%20come%20from%20wuzf%2F2fa%2C%20so%20this%20file%20never%20needs%20updating.%0Aname%3A%20Sync%20Upstream%0A%0Aon%3A%0A%20%20workflow_dispatch%3A%0A%20%20%20%20inputs%3A%0A%20%20%20%20%20%20upstream_ref%3A%0A%20%20%20%20%20%20%20%20description%3A%20Upstream%20branch%20or%20tag%20to%20sync%0A%20%20%20%20%20%20%20%20required%3A%20false%0A%20%20%20%20%20%20%20%20default%3A%20main%0A%0Apermissions%3A%0A%20%20contents%3A%20write%0A%0Ajobs%3A%0A%20%20sync%3A%0A%20%20%20%20uses%3A%20wuzf%2F2fa%2F.github%2Fworkflows%2Fsync-upstream.yml%40main%0A%20%20%20%20with%3A%0A%20%20%20%20%20%20upstream_ref%3A%20%24%7B%7B%20inputs.upstream_ref%20%7D%7D%0A
> ```
>
> 也可以手動新增 `.github/workflows/sync-upstream.yml`，內容複製自 <https://github.com/wuzf/2fa/blob/main/.github/sync-upstream-entry.yml>。這個入口只有十幾行，升級步驟由上游提供，以後不必再更新它。之後依照上面步驟升級。

> **之前因 `without workflows permission` 升級失敗**：修復釋出到上游 `main` 後，已有自動合併部署配置步驟的 **Sync Upstream** 可以直接按上面步驟升級，無需修改 YAML 或配置 PAT。請選擇 `main` 發起新執行，不要選擇不含修復的舊版本標籤。其他情況見[升級故障排查](docs/DEPLOYMENT.md#升級故障排查)。

這種方式不會動現有 Worker、KV 繫結或 Secrets。**如果你已經設定了 `ENCRYPTION_KEY`，升級時無需重新填寫；如果你沒設定，也照樣用這套流程升級。**

> ⚠️ `ENCRYPTION_KEY` 是解密現有資料的主金鑰，請務必在首次建立時儲存到密碼管理器。Cloudflare Secret 儲存後不會再次顯示原值；正常升級不需要重新填寫，但如果你把它刪了又沒儲存原值，已有加密資料將無法恢復。

> ⚠️ **回滾到 1.8.0 之前的版本**：1.8.0 起 HOTP 計數器的遞增單獨儲存，回滾前需要先呼叫一次壓實介面把計數器寫回主資料，否則 HOTP 計數器會退回到升級時的值。步驟見[回滾到 1.8.0 之前的版本](docs/DEPLOYMENT.md#回滾到-180-之前的版本)。只用 TOTP 的部署不受影響。

#### 如果你想檢查合併結果

`Sync Upstream` 的設計目標是始終在**同一倉庫、同一 Worker**上完成升級。現在工作流會自動合併 `wrangler.toml`，並在摘要中展示與上游的差異，便於你確認哪些值來自本地部署配置：

1. 在 GitHub Actions 的執行摘要裡查看 `wrangler.toml` diff
2. 開啟當前倉庫裡的 `wrangler.toml`
3. 確認 Worker 名稱、KV 繫結、路由和現有部署設定仍然正確
4. 如果你自己維護了非常特殊的 `wrangler.toml` 配置，再按需要補充提交

> 如果 Cloudflare 沒有自動開始重新部署，也是在 **Deployments** 頁面重新部署當前倉庫的最新提交，而不是刪除後重灌。

<a name="guide"></a>

## 📖 使用指南

### 新增金鑰

點選右下角 **➕** 懸浮按鈕：

- **掃描 QR Code** — 相機掃描 2FA QR Code，自動填入
- **選擇圖片** — 上傳 QR Code 截圖，自動識別
- **貼上截圖** — Ctrl+V 貼上剪貼簿中的 QR Code 截圖（適合無相機的 PC 使用者）
- **拖曳圖片** — 直接將 QR Code 圖片拖入彈出視窗，自動識別
- **手動新增** — 輸入服務名稱和 Base32 金鑰（可展開進階設定選擇 TOTP / HOTP / Steam Guard 型別，調整位數/週期/演算法）

### 日常使用

- **複製驗證碼**：直接點選驗證碼數字
- **管理金鑰**：點選卡片右上角 **⋯** → 查看 QR Code / 複製 URI / 複製網頁連結 / 編輯 / 刪除
- **搜尋**：頂部搜尋框按服務名或帳戶名即時搜尋
- **智慧聚合**：預設按服務家族自動聚合，同一服務的多個帳戶歸在一起，也可切換為全部平鋪；重新整理後的預設顯示方式可在偏好設定中固定
- **排序**：按新增時間或名稱排序
- **主題**：懸浮按鈕 → **設定 → 偏好設定 → 主題模式**，選擇淺色、深色或跟隨系統

### 批次匯入

點選懸浮按鈕 → **📥 批次匯入**，支援檔案匯入或文字貼上。

**相容格式：**

| 來源                    | 格式                                                                |
| ----------------------- | ------------------------------------------------------------------- |
| 通用                    | `otpauth://` URI 文本（TXT）、JSON、CSV、HTML（支援明文或密碼加密） |
| Google Authenticator    | 遷移 QR Code（`otpauth-migration://`）                              |
| Aegis                   | JSON 匯出檔案                                                       |
| 2FAS                    | `.2fas` 匯出檔案                                                    |
| Bitwarden               | JSON、Authenticator CSV 匯出檔案                                    |
| LastPass Authenticator  | JSON 匯出檔案                                                       |
| andOTP                  | JSON 匯出檔案                                                       |
| Ente Auth               | 匯出檔案                                                            |
| Watt Toolkit（Steam++） | `.mpo`（密碼保護或舊版無密碼）、`.mafile`                           |

### 批次匯出

點選懸浮按鈕 → **📤 批次匯出**，支援 TXT、JSON、CSV、HTML 及多種驗證器應用格式，以及產生 **Google Authenticator 遷移 QR Code**（可直接掃碼匯入）。匯出預設保持明文以便跨工具遷移；勾選頂部的可選密碼加密開關（`AES-256-GCM + PBKDF2-SHA256`）即可對任意檔案匯出格式（含歷史備份匯出）加密保護，並可在批次匯入中解密恢復或下載原檔案。
標準 TXT / JSON / CSV / HTML 匯出在連線時優先使用統一後端格式；離線或請求內容過大時會自動降級至本機相容匯出，持續保證 PWA 可用性。

### 備份與還原

系統自動備份（資料異動後自動觸發 + 每日定時檢查），保留最近 100 份備份（可在設定中調整）。
新建立的備份檔案格式會跟隨 **設定 → 預設匯出格式**；遠端自動備份亦會使用相同的副檔名（`txt` / `json` / `csv` / `html`）。

點選懸浮按鈕 → **🔄 還原配置** 檢視備份清單、預覽內容、還原或匯出；亦可上傳從 WebDAV/S3/OneDrive/Google Drive 下載的 `backup_*.(txt|json|csv|html)` 檔案進行預覽與復原。

#### 遠端備份

支援將備份同步至遠端儲存空間，資料異動時自動推送，可設定多個備份目標：

- **WebDAV** — 支援標準 WebDAV 協定的雲端硬碟或自建服務
- **S3 相容儲存** — 支援 AWS S3、Cloudflare R2、MinIO、阿里雲 OSS 等 S3 相容服務
- **OneDrive** — 透過 Microsoft OAuth 授權後，將備份寫入 OneDrive 應用程式專用目錄下的子路徑
- **Google Drive** — 透過 Google OAuth 授權後，將備份寫入 Google Drive 指定目錄

在 **設定 → 同步設定** 中新增和管理遠端備份目標。

遠端備份儲存的是應用產生的同一份備份內容。若建立備份時已配置 `ENCRYPTION_KEY`，遠端檔案內容也是加密密文；恢復時需在 Worker 中保留同一個 `ENCRYPTION_KEY`。

詳細配置步驟見：[網盤備份配置指南](docs/CLOUD_DRIVE_SETUP.md)

### 設定

點選懸浮按鈕 → **⚙️ 設定**：

- **修改密碼** — 更改管理密碼
- **主題模式** — 選擇淺色、深色或跟隨系統
- **驗證碼交接動效** — 關閉或選擇流轉、翻牌、聚光動效
- **登入有效期** — 自定義 JWT 過期時間
- **預設匯出格式** — 控制匯出按鈕預設格式，也用於新建備份檔案和遠端自動備份的副檔名
- **備份保留數量** — 調整自動備份保留份數
- **遠端備份** — 配置 WebDAV/S3/OneDrive/Google Drive 備份目標
- **退出登入** — 一鍵清除當前會話 Cookie 與本地快取，離線/服務端故障時仍能本地登出

### 主題

點選懸浮按鈕 → **⚙️ 設定 → 外觀與主題**：

- **更換主題** — 選擇官方預設主題或社群主題，在右側預覽，點選 **套用外觀** 後生效
- **匯入主題** — 安裝自己做好的主題 ZIP，或新增自己的主題目錄
- **製作主題** — 只換配色和版面用 v1（不寫 JavaScript）；自行設計整個介面用 v2，從 [主題範本](https://github.com/wuzf/2fa-theme-template) 開始。詳見 [自訂主題](docs/THEMES.md) 與 [主題 SDK](docs/THEME_APP_SDK.md)

主題導致頁面無法操作時，造訪 `https://你的網域/?safeMode=1` 暫時停用主題。

---

- **iOS**：Safari 開啟 → 分享按鈕 → 新增到主螢幕
- **Android**：Chrome 開啟 → 選單（⋮）→ 新增到主螢幕

安裝後可像原生應用一樣全屏使用，支援離線訪問。

### Chrome / Edge / Firefox 驗證碼輔助填充

在目標網站點選擴充功能選擇帳戶，或按 `Ctrl+Shift+U` 填入已繫結帳戶的當前 TOTP。為網站授權後，可在該網站自動檢測驗證碼框並填充；多個帳戶匹配時顯示選擇面板。支援單框和 6/8 格輸入，不主動提交表單。Steam Guard 為 5 位字元，當前僅在擴充功能中查看和複製，不參與自動填充。

擴充功能使用網頁登入會話，支援明確啟用離線快取，均無需保持主網頁開啟。網頁登入模式在後臺臨時讀取金鑰，離線模式則在本機保留獨立金鑰快取，斷網後仍可取碼。種子不傳給彈窗或目標網站，離線快取沒有額外密碼加密。支援開放 Shadow DOM 與同源 iframe；暫不支援 HOTP、跨域 iframe、關閉的 Shadow DOM 或隱私模式。

詳見[安裝與使用指南](docs/BROWSER_EXTENSION.md)、[Chrome / Edge 隱私說明](extension/PRIVACY.md)及[Firefox 隱私說明](extension/PRIVACY_FIREFOX.md)。

## 🔒 安全

[**資料如何儲存與恢復**](.github/SECURITY.md#storage-zh)

- **密碼**：PBKDF2-SHA256（100,000 次迭代）加鹽雜湊，JWT 儲存在 HttpOnly + Secure + SameSite=Strict Cookie 中
- **資料加密**：配置 `ENCRYPTION_KEY` 後所有金鑰、備份以及 WebDAV/S3/OneDrive/Google Drive 憑據使用 AES-GCM 256 位加密；請務必儲存原始金鑰，丟失後無法解密已有資料
- **傳輸**：全程 HTTPS，TLS 1.2+
- **隱私**：OTP 在客戶端產生，不收集使用資料，完全開源
- **登入有效期**：預設 30 天，可在設定中自定義，活躍使用自動續期（剩餘 < 7 天時自動延長）

## 🔗 公開 OTP API

無需登入，透過 URL 直接產生驗證碼：

```
https://your-worker.workers.dev/otp/YOUR_SECRET_KEY
https://your-worker.workers.dev/otp/YOUR_SECRET_KEY?digits=8&period=60
https://your-worker.workers.dev/otp/YOUR_SECRET_KEY?type=hotp&counter=5
```

引數：`type`（totp/hotp/steam）、`digits`（6/8，Steam 固定 5）、`period`（30/60/120，Steam 固定 30）、`algorithm`（sha1/sha256/sha512，Steam 固定 sha1）、`counter`（HOTP 用）

TOTP 網頁同時顯示當前和下一個驗證碼，均可點選複製，到期後原地更新。HOTP 網頁顯示連結中指定計數器的驗證碼，複製不會推進計數器。

## 📚 更多檔案

| 檔案                                            | 說明                                               |
| ----------------------------------------------- | -------------------------------------------------- |
| [部署指南](docs/DEPLOYMENT.md)                  | 手動部署、KV 配置、Secrets 管理                    |
| [網盤備份配置指南](docs/CLOUD_DRIVE_SETUP.md)   | OneDrive / Google Drive 中文配置步驟與簡化設計建議 |
| [API 參考](docs/API_REFERENCE.md)               | 完整 API 端點檔案                                  |
| [架構設計](docs/ARCHITECTURE.md)                | 系統架構與技術實現                                 |
| [開發指南](docs/DEVELOPMENT.md)                 | 本地開發、測試、程式碼規範                         |
| [PWA 指南](docs/PWA_GUIDE.md)                   | PWA 安裝與離線功能                                 |
| [瀏覽器擴充功能指南](docs/BROWSER_EXTENSION.md) | Chrome / Edge / Firefox 擴充功能安裝、使用與許可權 |
| [自定義主題](docs/THEMES.md)                    | 安裝、切換和製作主題                               |
| [主題 SDK](docs/THEME_APP_SDK.md)               | 完整前端主題的介面、打包與驗收                     |

## 🤝 參與貢獻

歡迎提交 [Issue](https://github.com/wuzf/2fa/issues) 和 [Pull Request](https://github.com/wuzf/2fa/pulls)。開發相關請參考 [開發指南](docs/DEVELOPMENT.md)。

## 📄 許可證

[MIT License](LICENSE)

## 🌟 Star History

<p align="center">
  <a href="https://github.com/wuzf/2fa/tree/star-history">
    <img alt="Star History Chart" src="https://raw.githubusercontent.com/wuzf/2fa/refs/heads/star-history/star-history.svg" />
  </a>
</p>

---

## 📄 授權條款

**如果 2FA 幫到了你，歡迎在 [GitHub](https://github.com/wuzf/2fa) 上點個 Star。**

Made with ❤️ by [wuzf](https://github.com/wuzf)

</div>
