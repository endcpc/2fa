# 🚀 部署指南

本文件提供兩種部署方式：

- **[一鍵部署](#一键部署)** — 點選按鈕即可完成，適合大多數使用者
- **[命令列部署](#命令行部署)** — 適合開發者或需要自定義配置的使用者

---

## 一鍵部署

**部署時間**：約 5 分鐘

### 第 1 步：部署 Worker

[![Deploy to Cloudflare Workers](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/wuzf/2fa)

1. 點選上方部署按鈕，使用 GitHub 登入並授權
2. 登入 Cloudflare 帳戶，點選 **Deploy** 等待部署完成
3. 記下您的 Worker URL（如 `https://2fa-xxxx.workers.dev`）

> 專案 `wrangler.toml` 已顯式宣告 `SECRETS_KV` 和 Durable Object `SECRETS_STORE`，Wrangler 會在首次部署時自動建立它們並在後續部署中複用，無需手動建立。
> 部署頁面的 **Name your KV namespace** 會另外新建一個 KV（預設名為 `2fa`），但它不會被使用：首次部署時 Wrangler 建立並繫結的是 `<Worker 名>-secrets-kv`，帳戶資料都儲存在那裡。前者始終為空，可以在 **Workers KV** 頁面刪除；刪除前先在 Worker 的 **設定 → 繫結** 中確認 `SECRETS_KV` 指向的不是它。
> 如果您在 Cloudflare Dashboard 中手動配置 Git 構建命令，**部署命令請使用 `npm run deploy`，不要直接寫 `npx wrangler deploy`**。專案構建器會為頁面、主題離線快照和懶載入模組生成一致的構建身份。
> 在 Workers Builds 中構建時，`npm run deploy` 按 Cloudflare 提供的實際 Worker 名稱（環境變數 `WRANGLER_CI_OVERRIDE_NAME`）查詢已有 KV。即使 Dashboard 中的 Worker 名與 `wrangler.toml` 的 `name` 不同，也不會繫結到同一帳戶裡按配置名建立的其他部署的 KV。

### 第 2 步：（強烈推薦）配置加密金鑰

配置 `ENCRYPTION_KEY` 後，金鑰資料將使用 AES-GCM 256 位加密儲存。

1. 生成加密金鑰（任選一種方式）：

   ```bash
   openssl rand -base64 32
   # 或
   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
   ```

   沒有命令列環境時，也可以按 `F12` 在瀏覽器控制台執行：

   ```javascript
   btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));
   ```

2. 在 Cloudflare Dashboard 中開啟您的 Worker → **Settings** → **Variables and Secrets** → **Add**：
   - **Type**: `Secret`
   - **Variable name**: `ENCRYPTION_KEY`
   - **Value**: 貼上剛才生成的金鑰
   - 點選 **Save and deploy**

⚠️ **重要**：`ENCRYPTION_KEY` 是解密資料的唯一主金鑰，Cloudflare 儲存後不會再次顯示原值。請立即將其儲存到密碼管理器或其他安全位置——**丟失後已加密的資料將無法恢復**。如果無法確保儲存原值，寧可暫時不設定。

### 第 3 步：設定管理密碼

訪問您的 Worker URL，首次訪問會自動跳轉到 `/setup` 設定頁面：

1. 設定管理密碼（至少 8 位，需包含大寫字母、小寫字母、數字和特殊字元）
2. 確認密碼後點擊"完成設定"，自動登入進入主頁

✅ 部署完成，可以開始新增 2FA 金鑰了。

---

## 命令行部署

**適合人群**：熟悉命令列，本機已安裝 [Node.js](https://nodejs.org/)（LTS 版本）和 [Git](https://git-scm.com/)

### 步驟 1：克隆專案並安裝依賴

```bash
git clone https://github.com/wuzf/2fa.git
cd 2fa
npm install
```

### 步驟 2：登入 Cloudflare

```bash
npx wrangler login
```

瀏覽器會自動開啟授權頁面，點選 **Allow** 完成授權。

### 步驟 3：建立 KV 名稱空間

```bash
npx wrangler kv namespace create SECRETS_KV            # 生产环境，输出 id
npx wrangler kv namespace create SECRETS_KV --preview  # 预览环境，输出 preview_id
```

### 步驟 4：更新配置檔案

編輯 `wrangler.toml`，填入上一步輸出的 ID：

部署指令碼始終保留目標環境中明確填寫的 `SECRETS_KV.id`。未填寫時，只複用與當前 Worker 和環境名稱精確匹配的唯一帳戶庫；匹配到多個庫或無法讀取列表時會停止，要求先明確繫結，不會按模糊名稱或列表順序選擇。開發環境的 KV 繫結獨立配置，不繼承生產環境 ID。

```toml
[[kv_namespaces]]
binding = "SECRETS_KV"
id = "你的 id"
preview_id = "你的 preview_id"
```

### 步驟 5：（強烈推薦）配置加密金鑰

```bash
# 1. 生成加密密钥（256 位）
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"

# 2. 设置为 Secret（提示输入时粘贴上面生成的密钥）
npx wrangler secret put ENCRYPTION_KEY
```

⚠️ **重要**：

- 不設定 `ENCRYPTION_KEY` 時，資料將以明文儲存在 KV 中，**建議生產環境啟用加密**
- 金鑰丟失後已加密資料無法解密，請務必儲存到密碼管理器

### 步驟 6：部署並完成設定

```bash
npm run deploy
```

部署成功後會輸出 Worker URL。訪問該 URL，按照頁面提示設定管理密碼即可（密碼要求同上）。

部署指令碼不修改 `wrangler.toml`：先構建帶內容雜湊 `buildId` 的 Worker，再將版本號、構建入口和 KV ID 寫入被 Git 忽略的臨時檔案 `wrangler.deploy.<进程号>.tmp.toml`，部署結束後自動刪除該配置。部署被強制中斷時如有殘留，可直接刪除該臨時配置。構建產物位於 `.wrangler/` 下，不應提交到倉庫。

`npm run build` 生成的 `dist/worker.js` 已內嵌構建身份，可以直接部署；主題伺服器儲存仍需繫結下文的 `SECRETS_STORE`。直接從原始碼繞過專案構建入口的模式只提供內建介面，不啟用主題釋出和新版離線快照。

---

## 環境配置

### 環境變數（Variables / Secrets）

| 變數名                       | 必需 | 說明                                             | 生成方法 / 來源                                                               |
| ---------------------------- | ---- | ------------------------------------------------ | ----------------------------------------------------------------------------- |
| `ENCRYPTION_KEY`             | 推薦 | AES-GCM 256 位加密金鑰                           | `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` |
| `ONEDRIVE_CLIENT_ID`         | 按需 | OneDrive OAuth 客戶端 ID                         | Microsoft Entra 應用註冊                                                      |
| `ONEDRIVE_CLIENT_SECRET`     | 按需 | OneDrive OAuth 客戶端金鑰                        | Microsoft Entra 應用註冊                                                      |
| `GOOGLE_DRIVE_CLIENT_ID`     | 按需 | Google Drive OAuth 客戶端 ID                     | Google Cloud Console                                                          |
| `GOOGLE_DRIVE_CLIENT_SECRET` | 按需 | Google Drive OAuth 客戶端金鑰                    | Google Cloud Console                                                          |
| `OAUTH_REDIRECT_BASE_URL`    | 按需 | OAuth 回撥基準地址；使用自定義域名時推薦顯式配置 | 例如 `https://2fa.example.com`                                                |

`OAUTH_REDIRECT_BASE_URL` 這類普通變數請寫進 `wrangler.toml` 的 `[vars]`，或作為 Secret 新增。專案沒有啟用 `keep_vars`，只在 Dashboard 新增的 Text 變數會在下一次部署時被移除。

如需啟用 OneDrive / Google Drive 遠端備份，配置上表中的 OAuth 變數後，參考 [網盤備份配置指南](CLOUD_DRIVE_SETUP.md) 完成回撥地址和授權步驟。

### 儲存繫結

| Binding         | 型別           | 用途                                 | 必需                       | 儲存的內容                                                 |
| --------------- | -------------- | ------------------------------------ | -------------------------- | ---------------------------------------------------------- |
| `SECRETS_KV`    | KV 名稱空間    | 儲存 2FA 金鑰、備份、密碼雜湊        | ✅                         | `secrets`, `user_password`, `backup_*`, `last_backup_hash` |
| `SECRETS_STORE` | Durable Object | 協調金鑰修改；獨立物件儲存主題與外觀 | 主題儲存必需；帳戶操作推薦 | 金鑰／HOTP 副本；主題庫、資源和外觀配置的權威資料          |

Workers KV 是最終一致的儲存：兩個同時進行的修改都會讀到同一份舊資料，後寫入的一次會覆蓋另一次；剛寫入後的一段時間內還可能讀到舊值。因此讀寫金鑰的請求都交給 `SECRETS_STORE` 依次處理，它在自己的儲存裡保留最近一次寫入的副本，並把每次寫入同步到 `SECRETS_KV`。帳戶資料仍完整儲存在 `SECRETS_KV` 中。

`SECRETS_STORE` 使用 SQLite 儲存後端，Workers 免費計劃可用，由 `wrangler.toml` 中的 `migrations` 在首次部署時建立。沒有這個繫結時（例如把 `dist/worker.js` 直接貼上到 Dashboard 而未補齊繫結）帳戶功能仍可用，但只有同一個實例收到的請求會依次處理，多臺裝置同時修改時仍可能丟失其中一次修改。

主題系統使用同一名稱空間中的獨立物件 `appearance:v1`，儲存已安裝主題、主題設定和素材。主題資料以 DO 為權威來源，KV 中的內容雜湊素材只是可重建映象。沒有 `SECRETS_STORE` 時可預覽內建主題，不能安裝主題或向伺服器應用外觀；不需要新增 DO 類、R2 或其他繫結。使用方法和主題格式見 [主題指南](THEMES.md)。

### Cron 觸發器

```toml
[triggers]
crons = ["0 16 * * *"]  # 每天北京时间凌晨 0 点（UTC 16:00）检查并备份
```

備份機制：資料變化後立即觸發自動備份；定時任務通過 SHA-256 雜湊檢測變化，僅在有變化時建立備份；自動保留最新 100 個備份。如需調整頻率，修改 cron 表示式即可（每 6 小時：`"0 */6 * * *"`；每週日凌晨：`"0 0 * * 0"`）。定時任務同時刪除已不再使用的 HOTP 計數器記錄（已刪除的金鑰、編輯後換代的金鑰、壓實前的紀元），這一步只在綁定了 `SECRETS_STORE` 時執行。

---

## 生產環境配置

### 多環境部署

`wrangler.toml` 支援多環境配置：

```toml
# 默认环境
name = "2fa"
[[kv_namespaces]]
binding = "SECRETS_KV"
id = "your-default-kv-id"

# 开发环境
[env.development]
name = "2fa-dev"
[[env.development.kv_namespaces]]
binding = "SECRETS_KV"
id = "your-dev-kv-id"

[[env.development.durable_objects.bindings]]
name = "SECRETS_STORE"
class_name = "SecretsStore"
```

繫結不會繼承，每個環境都要單獨宣告 `SECRETS_KV` 和 `SECRETS_STORE`；頂層的 `migrations` 會被各環境繼承。

```bash
npx wrangler secret put ENCRYPTION_KEY --env development  # 为环境单独配置 Secret
npm run deploy:dev                                         # 部署到开发环境（保留版本注入流程）
```

### 自定義域名

**方法 1：Dashboard 配置** — Worker → **Triggers** → **Custom Domains** → **Add Custom Domain**，輸入域名（如 `2fa.example.com`）。

**方法 2：`wrangler.toml` 配置**（修改後需執行 `npm run deploy` 生效）：

```toml
routes = [
  { pattern = "2fa.example.com", zone_name = "example.com", custom_domain = true }
]
```

### CORS 說明

CORS 採用動態同源策略：僅允許與當前請求 Host 同源的來源（自動適配 workers.dev 域名和自定義域名），無需任何配置。

---

## 部署後驗證

快速確認部署是否成功：

1. 訪問 Worker URL，首次自動跳轉到 `/setup`，設定密碼後能正常登入
2. 新增一條測試金鑰，驗證碼正常重新整理；退出重新登入後資料仍在（KV 讀寫正常）
3. 配置了 `ENCRYPTION_KEY` 的部署：在 Dashboard → **KV** 中檢視 `secrets` 鍵，值應以 `v1:` 開頭
4. 建議定期通過 **批次匯出** 儲存帳戶備份，並實際演練一次備份恢復流程
5. 帳戶自動備份不包含主題；主題可隨時從社群目錄或主題 ZIP 重新安裝，主題設定需要重新調整

---

## 升級指南

> ⚠️ **升級前請先備份資料**：通過應用內 **批次匯出** 或 **還原配置 → 匯出備份** 將資料匯出到本地。
> 正常升級**不要**刪除 Worker、GitHub 倉庫或 KV 名稱空間，已配置的 Secrets（含 `ENCRYPTION_KEY`）會繼續生效。
> 已使用主題時，遷移新 Worker、刪除 DO 類或執行要求刪除 DO 類的舊版回滾會清空主題庫和主題設定，之後需要重新安裝主題。保留 KV 無法恢復它們。
>
> ⚠️ **切換版本前後各約一分鐘內不要修改帳戶**：從 1.11.0 之前的版本升級、回滾到 1.11.0 之前的版本，以及回滾後再次升級時，請在新版本部署生效的前後各約一分鐘內，不要新增、編輯、刪除或匯入帳戶，也不要複製 HOTP 驗證碼。切換時新版本會讀取 `SECRETS_KV` 中的資料接手，而剛寫入 KV 的修改可能要約一分鐘才能在各地讀到；這段時間內再做修改，可能覆蓋掉切換前一刻的那次修改。部署完成後稍等片刻再使用即可。

### 一鍵部署使用者：Sync Upstream 工作流

一鍵部署建立的是獨立倉庫（非 Fork），統一使用 **Sync Upstream** 工作流原地升級。

**升級步驟**：

1. 開啟一鍵部署時在您 GitHub 上生成的 2fa 倉庫
2. 進入 **Actions** → **Sync Upstream** → **Run workflow**
3. 上游分支保持預設的 `main`，發起一次新執行
4. 等待同步完成及 Cloudflare 自動部署，之後重新整理應用即可

工作流會自動合併您倉庫中的 Worker 名稱、KV 繫結等部署配置，保留倉庫中已有的工作流檔案。升級到 1.11.0 時會同時帶入 `SECRETS_STORE` 繫結和建立它的 `migrations`，部署時自動建立，無需手動操作。Cloudflare 會重新部署同一個 Worker；如未自動部署，在 **Deployments** 頁面重新部署最新提交。

**沒有 Sync Upstream 入口時**：一鍵部署匯入倉庫時不會複製 `.github/workflows`，所以新建的倉庫裡沒有這個工作流，第一次升級前要先補上。把下面連結裡的 `OWNER/REPO` 換成您的倉庫（例如 `alice/2fa`）後在瀏覽器開啟，GitHub 會填好檔名和內容，點 **Commit changes** 即可：

```text
https://github.com/OWNER/REPO/new/main?filename=.github/workflows/sync-upstream.yml&value=%23%20Save%20as%20.github%2Fworkflows%2Fsync-upstream.yml%20in%20your%20repository.%0A%23%20The%20upgrade%20steps%20come%20from%20wuzf%2F2fa%2C%20so%20this%20file%20never%20needs%20updating.%0Aname%3A%20Sync%20Upstream%0A%0Aon%3A%0A%20%20workflow_dispatch%3A%0A%20%20%20%20inputs%3A%0A%20%20%20%20%20%20upstream_ref%3A%0A%20%20%20%20%20%20%20%20description%3A%20Upstream%20branch%20or%20tag%20to%20sync%0A%20%20%20%20%20%20%20%20required%3A%20false%0A%20%20%20%20%20%20%20%20default%3A%20main%0A%0Apermissions%3A%0A%20%20contents%3A%20write%0A%0Ajobs%3A%0A%20%20sync%3A%0A%20%20%20%20uses%3A%20wuzf%2F2fa%2F.github%2Fworkflows%2Fsync-upstream.yml%40main%0A%20%20%20%20with%3A%0A%20%20%20%20%20%20upstream_ref%3A%20%24%7B%7B%20inputs.upstream_ref%20%7D%7D%0A
```

也可以手動新建 `.github/workflows/sync-upstream.yml`，內容複製自 <https://github.com/wuzf/2fa/blob/main/.github/sync-upstream-entry.yml>。这个入口只有十几行，实际的升级步骤由上游的 Sync Upstream 工作流提供，以後不用再更新它。提交入口後 Cloudflare 會按當前版本重新部署一次，這是正常現象。之後按上面步驟升級。已有完整版入口的倉庫不用改動；換成這個短入口後，以後同步流程的修復也會自動生效。

工作流執行摘要中會展示 `wrangler.toml` 與上游的 diff，如果您維護了特殊配置，可據此確認合併結果。

### 升級故障排查

**Actions 成功、`package.json` 已更新，但 `src/utils/version.js` 仍是舊版本**：舊工作流的 `rsync -a` 只比較檔案大小和修改時間。檢出與克隆在同一秒完成時，大小相同但內容不同的檔案可能被跳過。自 **v1.8.1** 起，包含 **Merge deployment config** 步驟的舊入口會自動按內容補齊遺漏，再合併原有部署配置；新版工作流同時使用 `--checksum` 避免漏同步。請選擇 `main`（或 `v1.8.1`）發起一次新的 **Run workflow**，確認倉庫中的版本檔案更新，再等待 Cloudflare 部署該提交。無需手動編輯 YAML。不要隻手動改版本號，因為其他同樣大小的程式碼檔案也可能漏更新。

如需手動修正舊工作流，可在自己的 `.github/workflows/sync-upstream.yml` 中將 `rsync -a --delete` 改為 `rsync -a --checksum --delete`，保留其餘引數和步驟，提交後發起新執行。若倉庫版本已正確而頁面仍舊，請檢查 Cloudflare 是否成功部署最新提交，再重新整理頁面。

**提示 `refusing to allow a GitHub App to create or update workflow ... without workflows permission`**：這是舊同步流程嘗試更新工作流檔案時觸發的許可權錯誤。修復釋出到上游 `main` 後，包含 **Merge deployment config**（自動合併部署配置）步驟的現有 **Sync Upstream** 工作流會自動獲得相容修復，包括 [Issue #18](https://github.com/wuzf/2fa/issues/18) 對應的版本。直接選擇 `main`，通過 **Run workflow** 發起一次新執行即可，無需手動修改 YAML、增加令牌許可權或配置 PAT。不要選擇不含修復的舊版本標籤。

同步會保留您倉庫中原有的工作流檔案，因此上游新增的統計等工作流不會影響應用升級。極早期、不包含自動合併部署配置步驟的入口無法自動獲得這個修復，需要先把入口換成上面的短入口；完全沒有入口的倉庫按上面的方法補上即可。

### 命令列部署使用者

```bash
git pull origin main
npm install
git diff wrangler.toml   # 检查配置变更，确认自己维护的 KV ID、路由等仍然正确，并保留上游新增的绑定（如 SECRETS_STORE）
npm run deploy
```

### 回滾到 1.11.0 之前的版本

1.11.0 起部署會建立 Durable Object `SecretsStore`。Cloudflare 不允許跨越 Durable Object 類的變更回滾，因此 Dashboard 的 **Deployments** 頁面無法回到 1.11.0 之前的版本，需要用命令列部署舊版本。

> ⚠️ **一鍵部署（Git 自動構建）使用者**：
>
> - 不要用 Sync Upstream 填寫 1.11.0 之前的標籤來回滾。舊版本的合併指令碼不處理遷移，舊版 `wrangler.toml` 也沒有 `SECRETS_STORE` 和 `migrations`，同步後的自動部署會失敗：Worker 仍停在 1.11.0，倉庫裡卻已經是舊程式碼。請克隆自己的倉庫，按下面的步驟用命令列回滾。
> - 命令列回滾後，GitHub 倉庫裡仍是 1.11.0 的程式碼，遷移只有 `v1`。之後任何推送或 Sync Upstream 觸發的自動構建都會按倉庫內容重新部署：Wrangler 找不到線上的 `rollback-1` 標籤，會重放全部遷移，結果可能是把 1.11.0 部署回去、撤銷回滾，也可能部署失敗。回滾期間請在 Worker 的 **Settings → Build** 中斷開 Git 倉庫連線，或者確保不推送、不執行 Sync Upstream。
> - 決定再升級時，先在倉庫的 `wrangler.toml` 末尾追加下文「之後再升級」的兩段遷移並提交，再恢復連線或執行 Sync Upstream。

命令列回滾步驟：

1. 檢出舊版本，例如 v1.10.0。命令列部署使用者在自己的克隆中執行 `git fetch --tags` 和 `git checkout v1.10.0`。一鍵部署生成的倉庫沒有上游的版本標籤，克隆後先取標籤：

   ```bash
   git fetch https://github.com/wuzf/2fa.git tag v1.10.0 --no-tags
   git checkout v1.10.0
   ```

2. 把舊版 `wrangler.toml` 指向正在執行的 Worker。舊版配置寫的是 `name = "2fa"`，也沒有 KV ID，原樣部署會部署到名為 `2fa` 的 Worker，並繫結按這個名稱找到或新建的 KV，而不是回滾當前實例。部署前按當前部署改好：
   - `name`：Cloudflare **Workers & Pages** 列表中這個實例的 Worker 名稱。
   - `[[kv_namespaces]]`（`binding = "SECRETS_KV"`）下加上 `id`：在 Worker 的 **Settings → Bindings** 中檢視 `SECRETS_KV` 繫結的名稱空間，到 KV 頁面複製它的 ID，也可以用 `npx wrangler kv namespace list` 檢視。
   - `routes`、`[triggers]` 和 `[vars]` 中自己加的變數：與當前部署保持一致。命令列部署使用者照抄自己 1.11.0 的 `wrangler.toml`；一鍵部署使用者對照自己倉庫裡的 `wrangler.toml` 和 Worker 的 **Settings → Domains & Routes**。

   確認檔案中沒有 `SECRETS_STORE` 繫結，然後在檔案末尾加上：

   ```toml
   [[migrations]]
   tag = "v1"
   new_sqlite_classes = ["SecretsStore"]

   [[migrations]]
   tag = "rollback-1"
   deleted_classes = ["SecretsStore"]
   ```

3. 執行 `npm ci` 和 `npm run deploy`（未登入 Cloudflare 時先執行 `npx wrangler login`），確認部署輸出中的 Worker 名稱與 Dashboard 中的實例一致。

帳戶資料始終完整儲存在 `SECRETS_KV` 中；就帳戶而言，刪除這個類會刪掉其協調副本，舊版本仍可讀取帳戶資料。**主題系統使用同一個類的獨立物件儲存權威資料，刪除類也會永久刪除主題庫、主題設定及素材，之後需要從社群目錄或主題 ZIP 重新安裝主題；帳戶備份和 KV 素材映象不包含這些資料。** 之後再升級時，新版本的 `wrangler.toml` 已有 `v1`，在檔案末尾追加：

```toml
[[migrations]]
tag = "rollback-1"
deleted_classes = ["SecretsStore"]

[[migrations]]
tag = "restore-1"
new_sqlite_classes = ["SecretsStore"]
```

升級後的版本會接管舊版本期間寫入的資料。這幾段遷移記錄了線上 Worker 的遷移歷史，之後不要刪除：Sync Upstream 合併配置時會保留它們，並把上游以後新增的遷移接在後面；無法自動合併時（例如某段遷移和上游的同名遷移內容不同），同步會停止並提示手動合併，不會改動倉庫。標籤不要用 `v2`、`v3` 這類名字，以免和上游以後的遷移重名；再次回滾時保留已有的遷移，按同樣方式追加 `rollback-2`，再升級時追加 `restore-2`。要回到 1.8.0 之前的版本，還需要先完成下一節的壓實。

重新建立 DO 類後主題庫為空。在 **外觀與主題** 中重新安裝並應用主題。正常升級同一 Worker、保留 DO 類時無需執行這一步。

### 回滾到 1.8.0 之前的版本

1.8.0 起，HOTP 金鑰每次複製驗證碼後的計數器遞增寫入獨立的 KV 鍵（`hotp-counter:*`，當前紀元記錄在 `hotp-counter-epoch`），不再改寫加密主文件 `secrets`。1.8.0 之前的版本只讀主文件，**直接回滾會讓 HOTP 計數器退回到升級時的值**，之後生成的驗證碼會被服務方判定為已使用。

回滾前先登入，再呼叫一次壓實介面把有效計數器寫回主文件：

```bash
# 1. 登录并保存 Cookie
curl -X POST https://your-worker.workers.dev/api/login \
  -H "Content-Type: application/json" \
  -d '{"credential":"YOUR_PASSWORD"}' \
  -c cookies.txt

# 2. 压实 HOTP 计数器
curl -X POST https://your-worker.workers.dev/api/secrets/counters/compact \
  -H "X-Confirm-Maintenance: compact-hotp-counters" \
  -b cookies.txt
```

返回 `"success":true` 並帶有 `compactedCount`（HOTP 金鑰數）即完成，之後再到 Cloudflare Dashboard → Worker → **Deployments** 回滾，或用命令列部署舊版本。返回 500 時直接重試，輪換成功前舊計數器仍然有效。壓實期間不要在其他裝置複製 HOTP 驗證碼。沒有 HOTP 金鑰的部署可以跳過這一步。

介面細節見 [API 參考：壓實 HOTP 計數器](API_REFERENCE.md#压实-hotp-计数器)。

---

## 故障排查

### 部署前的環境問題

- **`npx wrangler login` 瀏覽器未自動開啟**：複製命令列中顯示的 `https://` 連結，手動貼上到瀏覽器完成授權
- **`npm install` 失敗**：檢查網路後重試，或使用國內映象 `npm install --registry=https://registry.npmmirror.com`
- **一鍵部署提示 `Repository not found`**：確認已登入 GitHub 並授權 Cloudflare Workers 訪問，重試部署

### 部署或訪問異常（Error 1101 / "服務未配置" / Unknown binding）

原因基本都是 KV 未正確繫結：

1. 檢查 Worker **Settings** → **Bindings** 中是否存在名為 `SECRETS_KV` 的 KV 繫結（名稱需完全一致，區分大小寫）
2. 命令列部署使用者檢查 `wrangler.toml` 中的 KV `id` 是否正確（`npx wrangler kv namespace list` 可檢視現有名稱空間）
3. 修正後重新部署

### 忘記管理密碼 / 登入失敗

刪除 KV 中的密碼雜湊後重新設定（不影響已儲存的 2FA 金鑰資料）：

- **Dashboard 方式**：**Workers & Pages** → **KV** → 選擇您的名稱空間 → 刪除 `user_password` 鍵
- **命令行方式**：

  ```bash
  npx wrangler kv key delete "user_password" --namespace-id=your-kv-id
  ```

之後重新訪問應用，會自動跳轉到設定頁面。

### 資料以明文儲存

未配置 `ENCRYPTION_KEY`。按部署章節的說明生成並設定金鑰後重新部署；舊的明文資料仍可讀取，新資料將被加密。

### 忘記儲存加密金鑰

Cloudflare 不會再次顯示 Secret 原值。如果尚未新增資料，可直接重新生成並覆蓋 `ENCRYPTION_KEY`；如果已有加密資料，舊資料無法解密，只能重新匯入。

### CORS 錯誤

系統按請求 Host 動態放行同源請求，正常直接訪問不會出現 CORS 錯誤。如果瀏覽器控制台出現 CORS 報錯，通常是通過反向代理或中轉域名訪問導致回源 `Host` 與頁面域名不一致——請改用 Cloudflare 原生的自定義域名繫結（見上文"自定義域名"），或確保代理透傳正確的 `Host` 頭。

### 備份未自動觸發

1. 檢查 `wrangler.toml` 中的 `[triggers]` cron 配置是否存在
2. 定時備份僅在資料發生變化時建立（SHA-256 雜湊比對），資料無變化不生成新備份
3. `npx wrangler tail` 可即時檢視 Worker 日誌確認執行情況

### 頁面異常 / Service Worker 問題

主題或自定義程式碼影響頁面時，先訪問 `/?safeMode=1`，使用獨立基礎介面修正外觀；儲存後通過明確按鈕退出安全模式。舊 `disableCustomCode=1` 入口也會停用主題和自定義程式碼。

頁面提示應用已更新時，先儲存或關閉正在編輯的內容，再重新整理。舊頁面未快取的功能模組不能由新部署的模組替代，以免混用構建版本。可在 DevTools（F12）→ **Application** → **Service Workers** 中檢視註冊狀態。清除站點資料會刪除本機草稿和離線快照，應先匯出需要保留的內容。

---

## 解除安裝

解除安裝前匯出帳戶備份。刪除 Worker 或 DO 類後，主題資料不能僅依靠 KV 恢復。

```bash
# 删除 Worker
npx wrangler delete

# 删除 KV 命名空间（谨慎操作，数据将永久丢失！）
npx wrangler kv namespace list
npx wrangler kv namespace delete --namespace-id=your-kv-id
```

---

## 相關文件

- [網盤備份配置指南](CLOUD_DRIVE_SETUP.md) — WebDAV / S3 / OneDrive / Google Drive 遠端備份配置
- [API 參考](API_REFERENCE.md) — API 端點文件
- [架構文件](ARCHITECTURE.md) — 系統設計
- [PWA 指南](PWA_GUIDE.md) — PWA 安裝和配置
- [主題指南](THEMES.md) — 外觀定製、主題製作和完整外觀備份

---

**支援**：如有問題，請提交 [GitHub Issue](https://github.com/wuzf/2fa/issues)
