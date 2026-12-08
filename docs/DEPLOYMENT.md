# 🚀 部署指南

本文件提供三種部署方式，請根據您的技術背景選擇：

- **[一鍵部署指南](#一鍵部署指南)** - 最快捷但需要後續設定
- **[非開發者部署指南](#非開發者部署指南)** - 零基礎圖文教程，詳細到每一步
- **[開發者部署指南](#開發者部署指南)** - 快速命令列部署，5分鐘完成

---

## 🚀 一鍵部署指南

**適合人群**：想要快速體驗 Cloudflare Workers 部署，願意後續手動設定

**部署時間**：2-3 分鐘部署 + 5-10 分鐘設定

**優點**：

- ✅ 點選按鈕即可部署
- ✅ 無需安裝 Node.js 和命令列工具
- ✅ 自動建立 Worker

**缺點**：

- ⚠️ KV Namespace 需要手動設定
- ⚠️ 加密金鑰需要手動設定
- ⚠️ 需要了解 Cloudflare Dashboard 操作

---

### 第 1 步：點選一鍵部署

[![Deploy to Cloudflare Workers](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/wuzf/2fa)

1. 點選上面的部署按鈕
2. 如果未登入 Cloudflare，會提示登入
3. 授權 GitHub 訪問（首次使用需要）
4. 選擇倉庫和分支
5. 點選 "Deploy" 按鈕

**會發生什麼**：

- Worker 會被自動建立和部署
- 程式碼會從 GitHub 倉庫拉取
- 顯示部署成功的 URL

📝 **記下您的 Worker URL**（如 `https://2fa-xxxx.workers.dev`）

⚠️ **此時訪問 URL 會顯示錯誤**，因為還需要設定 KV Namespace。

---

### 第 2 步：建立 KV Namespace

1. **訪問 Cloudflare Dashboard**：
   - 登入 [Cloudflare Dashboard](https://dash.cloudflare.com)
   - 點選左側選單 **Workers & Pages**
   - 點選 **KV**

2. **建立 KV Namespace**：
   - 點選 **Create a namespace** 按鈕
   - 輸入名稱：`2fa-secrets`（可以自定義）
   - 點選 **Add**

3. **記下 Namespace ID**：
   - 建立成功後，記下顯示的 **ID**（類似 `a98735f310c24a9786cfd388241258e7`）

📝 **儲存這個 ID**，下一步需要用到。

---

### 第 3 步：繫結 KV Namespace 到 Worker

1. **開啟 Worker 設定**：
   - 在 Cloudflare Dashboard 中
   - 轉到 **Workers & Pages**
   - 找到並點選您的 Worker（名稱為 `2fa`）

2. **新增 KV 繫結**：
   - 點選 **Settings** 標籤
   - 滾動到 **Variables and Secrets** 部分
   - 點選 **KV Namespace Bindings** 旁的 **Add binding**

3. **設定繫結**：
   - **Variable name**: 輸入 `SECRETS_KV`（必須完全一致）
   - **KV namespace**: 選擇剛才建立的 `2fa-secrets`
   - 點選 **Save**

4. **重新部署**：
   - 點選 **Deployments** 標籤
   - 點選最新部署右側的 **...** 選單
   - 選擇 **Retry deployment**

✅ **完成標誌**：重新部署成功，沒有錯誤提示

> 說明：如果後續改為使用 Git 自動建置，Cloudflare 會直接讀取倉庫中的 `wrangler.toml` 進行部署。當前專案設定已顯式宣告 `SECRETS_KV`，Wrangler 會在首次部署時自動建立所需 KV，並在後續部署中繼續複用當前 Worker 已繫結的資源。
> 如果你在 Cloudflare Dashboard 中手動填寫 Git 建置命令，**部署命令請使用 `npm run deploy`，不要直接寫 `npx wrangler deploy`**，這樣會保留專案裡的版本注入流程，並和倉庫預設部署入口保持一致。

---

### 第 4 步：（強烈推薦）設定加密金鑰

**為什麼要設定**？

- 保護您的 2FA 金鑰資料
- AES-GCM 256 位加密
- 防止資料洩露

1. **生成加密金鑰**：

   **方法 1：線上生成（推薦）**
   - 訪問：https://generate-secret.vercel.app/32
   - 複製生成的 Base64 字串

   **方法 2：使用瀏覽器控制台**
   - 按 `F12` 開啟瀏覽器控制台
   - 貼上以下程式碼並回車：

   ```javascript
   crypto
   	.getRandomValues(new Uint8Array(32))
   	.reduce((s, b) => s + String.fromCharCode(b), '')
   	.split('')
   	.map((c) => btoa(c))
   	.join('')
   	.slice(0, 44);
   ```

   - 複製輸出的字串

2. **在 Worker 中新增 Secret**：
   - 在 Worker 的 **Settings** 頁面
   - 滾動到 **Environment Variables** 部分
   - 點選 **Add variable**
   - **Type**: 選擇 **Secret**
   - **Variable name**: 輸入 `ENCRYPTION_KEY`
   - **Value**: 貼上剛才生成的加密金鑰
   - 點選 **Save and deploy**

⚠️ **重要**：將加密金鑰儲存到密碼管理器，丟失後資料無法解密！

✅ **完成標誌**：看到 "Successfully saved" 提示

---

### 第 5 步：首次訪問設定密碼

1. **訪問您的 Worker URL**：
   - 在瀏覽器中開啟記下的 URL
   - 例如：`https://2fa-xxxx.workers.dev`

2. **自動跳轉到設定頁面**：
   - 首次訪問會自動跳轉到 `/setup` 頁面
   - 看到 "歡迎使用 2FA" 的設定介面

3. **設定管理密碼**：
   - 輸入密碼（至少 8 位，包含大小寫字母、數字、特殊字元）
   - 確認密碼
   - 點選 "完成設定"

4. **自動登入**：
   - 設定成功後自動登入
   - 跳轉到主頁面
   - 可以開始新增 2FA 金鑰

✅ **恭喜！一鍵部署完成！**

---

### 一鍵部署常見問題

**Q1: 點選部署按鈕後顯示 "Repository not found"**

**原因**：GitHub 倉庫許可權問題

**解決**：

- 確認已登入 GitHub
- 授權 Cloudflare Workers 訪問 GitHub
- 重試部署

---

**Q2: 部署成功但訪問顯示 "Error 1101"**

**原因**：KV Namespace 未正確繫結

**解決**：

- 檢查 KV Namespace 是否已建立
- 檢查 Variable name 是否為 `SECRETS_KV`（區分大小寫）
- 重新部署 Worker

---

**Q3: 訪問頁面顯示 "服務未設定"**

**原因**：KV 繫結不正確

**解決**：

1. 在 Worker Settings 中檢查 KV Namespace Bindings
2. 確認 Variable name 完全一致：`SECRETS_KV`
3. 重新部署

---

**Q4: 忘記儲存加密金鑰怎麼辦？**

**解決**：

- 如果還沒有新增資料，可以重新生成並設定新的金鑰
- 如果已有資料，舊資料無法解密（建議重新匯入）
- 未來新增的資料將使用新金鑰加密

---

### 一鍵部署 vs 命令列部署

| 特性         | 一鍵部署               | 命令列部署                |
| ------------ | ---------------------- | ------------------------- |
| **部署速度** | ⚡ 快（2-3分鐘）       | 中等（5-10分鐘）          |
| **技術要求** | 低（僅需瀏覽器）       | 中等（需要命令列）        |
| **後續設定** | ⚠️ 較多（手動設定 KV） | ✅ 較少（自動化指令碼）   |
| **加密設定** | 手動（Dashboard）      | 命令列（wrangler secret） |
| **適合人群** | 快速體驗使用者         | 開發者和高階使用者        |

**推薦**：

- 如果只是想快速體驗 → 使用一鍵部署
- 如果要長期使用或瞭解技術細節 → 使用命令列部署

---

## 📖 非開發者部署指南

**適合人群**：第一次使用命令列，沒有程式設計經驗

**部署時間**：15-20 分鐘

**所需工具**：

- 一臺電腦（Windows/Mac/Linux 都可以）
- 瀏覽器（Chrome/Firefox/Safari/Edge）
- 穩定的網路連線

---

### 準備工作

#### 第 1 步：註冊 Cloudflare 帳戶

1. 訪問 [Cloudflare 註冊頁面](https://dash.cloudflare.com/sign-up)
2. 輸入您的郵箱和密碼
3. 點選"Create Account"
4. 到郵箱查收驗證郵件，點選驗證連結
5. 完成註冊

✅ **完成標誌**：能夠登入 [Cloudflare Dashboard](https://dash.cloudflare.com)

---

#### 第 2 步：安裝 Node.js

**什麼是 Node.js**？它是執行部署工具的必需軟體，就像安裝其他普通軟體一樣。

**Windows 系統**：

1. 訪問 [Node.js 官網](https://nodejs.org/)
2. 點選綠色的"LTS"版本下載按鈕（推薦版本，如 v20.x.x）
3. 下載完成後，雙擊安裝包
4. 安裝過程中一路點選"Next"（保持預設選項即可）
5. 安裝完成後，點選"Finish"

**Mac 系統**：

1. 訪問 [Node.js 官網](https://nodejs.org/)
2. 點選綠色的"LTS"版本下載按鈕
3. 下載完成後，雙擊 `.pkg` 檔案
4. 安裝過程中一路點選"繼續"（保持預設選項即可）
5. 輸入系統密碼完成安裝

**驗證安裝**：

開啟命令列工具：

- **Windows**：按 `Win + R`，輸入 `cmd`，按回車
- **Mac**：按 `Cmd + Space`，輸入 `Terminal`，按回車

在命令列中輸入以下命令（輸入後按回車）：

```bash
node --version
```

如果顯示類似 `v20.11.0` 的版本號，說明安裝成功。

✅ **完成標誌**：能看到 Node.js 版本號

---

#### 第 3 步：下載專案程式碼

**方法 1：使用 Git（推薦）**

如果您已安裝 Git：

1. 開啟命令列工具
2. 進入您想儲存專案的資料夾，例如：

   ```bash
   # Windows
   cd C:\Users\你的使用者名稱\Documents

   # Mac
   cd ~/Documents
   ```

3. 克隆專案：

   ```bash
   git clone https://github.com/wuzf/2fa.git
   ```

4. 進入專案目錄：
   ```bash
   cd 2fa
   ```

**方法 2：直接下載 ZIP（無需 Git）**

1. 訪問 [專案頁面](https://github.com/wuzf/2fa)
2. 點選綠色的"Code"按鈕
3. 點選"Download ZIP"
4. 下載完成後，解壓到任意資料夾
5. 開啟命令列，進入解壓後的資料夾：
   ```bash
   # 例如解壓到桌面
   cd Desktop/2fa-main
   ```

✅ **完成標誌**：命令列顯示的路徑包含 `2fa` 資料夾

---

### 開始部署

#### 第 4 步：安裝專案依賴

在命令列中，確保您在 `2fa` 專案資料夾內，然後輸入：

```bash
npm install
```

**會發生什麼**：

- 命令列會顯示很多下載資訊
- 大約需要 1-3 分鐘（取決於網速）
- 最後顯示"added XXX packages"表示成功

**如果出現錯誤**：

- 檢查網路連線是否正常
- 嘗試切換到手機熱點
- 如果還是失敗，嘗試執行：`npm install --registry=https://registry.npmmirror.com`

✅ **完成標誌**：命令列回到輸入提示符，沒有紅色錯誤資訊

---

#### 第 5 步：登入 Cloudflare

在命令列中輸入：

```bash
npx wrangler login
```

**會發生什麼**：

1. 瀏覽器會自動開啟一個 Cloudflare 授權頁面
2. 如果您已登入 Cloudflare，直接點選"Allow"（允許）
3. 如果未登入，先登入後再點選"Allow"
4. 看到"Success"頁面後，可以關閉瀏覽器
5. 命令列顯示"Successfully logged in"

**常見問題**：

**Q: 瀏覽器沒有自動開啟怎麼辦？**

- 命令列會顯示一個連結（以 `https://` 開頭）
- 複製這個連結，手動貼上到瀏覽器開啟

**Q: 點選 Allow 後沒反應？**

- 等待 10 秒左右
- 檢查是否有彈窗被瀏覽器攔截
- 重新整理頁面重試

✅ **完成標誌**：命令列顯示"Successfully logged in"

---

#### 第 6 步：建立儲存空間（KV）

**什麼是 KV**？它是 Cloudflare 提供的資料儲存服務，用來儲存您的 2FA 金鑰。

**建立生產環境 KV**：

在命令列中輸入：

```bash
npx wrangler kv:namespace create SECRETS_KV
```

命令列會輸出類似以下內容（**重要！需要儲存**）：

```
✨ Success!
Add the following to your wrangler.toml:

[[kv_namespaces]]
binding = "SECRETS_KV"
id = "a98735f310c24a9786cfd388241258e7"
```

📝 **請記下 `id` 後面的這串字元**（每個人都不一樣）

**建立預覽環境 KV**：

繼續輸入：

```bash
npx wrangler kv:namespace create SECRETS_KV --preview
```

輸出類似：

```
✨ Success!
preview_id = "b60723194832445f8f3abc1b69fb693c"
```

📝 **請記下 `preview_id` 後面的這串字元**

✅ **完成標誌**：獲得兩個 ID（`id` 和 `preview_id`）

---

#### 第 7 步：修改設定檔案

1. **開啟設定檔案**：
   - 在專案資料夾中找到 `wrangler.toml` 檔案
   - 用記事本（Windows）或文本編輯（Mac）開啟

2. **找到這幾行**：

   ```toml
   [[kv_namespaces]]
   binding = "SECRETS_KV"
   id = "a98735f310c24a9786cfd388241258e7"
   preview_id = "b60723194832445f8f3abc1b69fb693c"
   ```

3. **替換 ID**：
   - 將 `id = "..."` 中的內容替換為第 6 步記下的 `id`
   - 將 `preview_id = "..."` 中的內容替換為第 6 步記下的 `preview_id`

4. **儲存檔案**：
   - Windows：按 `Ctrl + S`
   - Mac：按 `Cmd + S`
   - 關閉文本編輯器

✅ **完成標誌**：檔案已儲存，ID 已更新

---

#### 第 8 步：（可選但強烈推薦）設定加密

**為什麼要設定加密**？

- 保護您的 2FA 金鑰資料
- 即使有人獲得 Cloudflare 訪問許可權，也無法讀取資料
- **強烈建議設定**

**生成加密金鑰**：

在命令列中輸入：

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

會輸出一串隨機字元，例如：

```
dGhpc2lzYXNlY3VyZXJhbmRvbXRva2VuMTIzNDU2Nzg5MA==
```

📝 **將這串字元複製並儲存到安全的地方**（如密碼管理器）

⚠️ **重要警告**：

- 這是您唯一的加密金鑰
- 丟失後資料將無法解密
- 請務必備份到安全位置

**設定加密金鑰**：

在命令列中輸入：

```bash
npx wrangler secret put ENCRYPTION_KEY
```

提示"Enter a secret value:"時，貼上剛才生成的金鑰，按回車。

**不會顯示任何字元，這是正常的**（密碼輸入模式）。

✅ **完成標誌**：命令列顯示"Success! Uploaded secret ENCRYPTION_KEY"

---

#### 第 9 步：部署到 Cloudflare

終於到最後一步了！在命令列中輸入：

```bash
npm run deploy
```

**會發生什麼**：

1. 專案會被打包和上傳（大約 10-30 秒）
2. 顯示上傳進度和大小
3. 最後顯示部署的 URL

**輸出示例**：

```
✨ Total Upload: 518.76 KiB / gzip: 102.84 KiB
✨ Deployed 2fa triggers (1.80 sec)
   https://2fa-abc123.workers.dev
   schedule: 0 16 * * *
Current Version ID: 63b40cd3-91de-421b-bd97-f556cc27fa83
```

📝 **記下您的 Worker URL**（如 `https://2fa-abc123.workers.dev`）

✅ **完成標誌**：看到"Deployed"和您的專屬 URL

---

#### 第 10 步：首次設定密碼

1. **訪問您的 URL**：
   - 在瀏覽器中開啟剛才記下的 URL
   - 例如：`https://2fa-abc123.workers.dev`

2. **自動跳轉到設定頁面**：
   - 首次訪問會自動跳轉到 `/setup` 頁面
   - 看到"歡迎使用 2FA"的設定介面

3. **設定管理密碼**：

   **密碼要求**（必須全部滿足）：
   - ✅ 至少 8 個字元
   - ✅ 包含大寫字母（A-Z）
   - ✅ 包含小寫字母（a-z）
   - ✅ 包含數字（0-9）
   - ✅ 包含特殊字元（如 `!@#$%^&*`）

   **示例密碼**：
   - `MySecure2FA@2025`
   - `Strong!Pass123`
   - `CloudFlare#2FA`

4. **確認密碼**：
   - 在第二個輸入框中再次輸入相同的密碼

5. **點選"完成設定"**：
   - 等待幾秒
   - 自動登入並跳轉到主頁

✅ **恭喜！部署成功！**

---

### 使用您的 2FA 管理器

現在您可以：

1. **新增 2FA 金鑰**：
   - 點選右下角的 ➕ 按鈕
   - 選擇"掃QR 碼"或"手動新增"

2. **管理金鑰**：
   - 檢視驗證碼
   - 複製驗證碼
   - 編輯或刪除金鑰

3. **批次匯入**：
   - 從其他 2FA 應用匯入金鑰

4. **定期備份**：
   - 點選"批次匯出"儲存備份

---

### 常見問題

**Q1: 忘記管理密碼怎麼辦？**

**解決方法**：

1. 開啟命令列，進入專案資料夾
2. 執行以下命令（替換為您的 KV ID）：
   ```bash
   npx wrangler kv:key delete "user_password" --namespace-id=your-kv-id
   ```
3. 重新訪問 URL，會自動跳轉到設定頁面
4. 設定新密碼

**如何找到 KV ID**？

- 開啟 `wrangler.toml` 檔案
- 找到 `id = "......"` 這一行
- 引號內的字串就是您的 KV ID

**Q2: 部署後訪問顯示錯誤怎麼辦？**

**檢查清單**：

1. 確認部署成功（看到"Deployed"字樣）
2. 等待 1-2 分鐘（DNS 傳播需要時間）
3. 重新整理瀏覽器頁面（按 `Ctrl + F5` 或 `Cmd + Shift + R`）
4. 檢查 `wrangler.toml` 中的 KV ID 是否正確

**Q3: 提示"服務未設定"怎麼辦？**

**原因**：KV 儲存未正確設定

**解決方法**：

1. 檢查 `wrangler.toml` 中的 `id` 是否正確
2. 重新執行 `npm run deploy`
3. 清除瀏覽器快取後重試

**Q4: 如何更新到最新版本？**

如果你是 **一鍵部署** 使用者，統一使用 GitHub 倉庫中的 **Sync Upstream** 工作流原地升級。無論有沒有設定 `ENCRYPTION_KEY`，都是同一套流程：

一鍵部署建立的倉庫不包含 `.github/workflows/` 目錄。如果你的倉庫裡還沒有 **Actions → Sync Upstream**，先在自己的倉庫中新增檔案 `.github/workflows/sync-upstream.yml`，內容複製自上游倉庫檔案：<https://github.com/wuzf/2fa/blob/main/.github/workflows/sync-upstream.yml>，並提交一次；之後再按下面步驟升級。

1. 開啟一鍵部署生成的 GitHub 倉庫
2. 進入 **Actions** → **Sync Upstream**
3. 點選 **Run workflow**
4. 等待工作流提交最新程式碼
5. 工作流會自動以最新上游設定為基礎，合併你當前倉庫裡的 Worker 名稱、KV 繫結和常見部署設定
6. Cloudflare 會自動重新部署同一個 Worker

這種方式不會刪除原 Worker、KV 繫結或 Secrets，已經設定好的 `ENCRYPTION_KEY` 會繼續生效；沒有設定 `ENCRYPTION_KEY` 的使用者也照樣用這套流程升級。

⚠️ **重要**：

- `ENCRYPTION_KEY` 是解密已有資料的主金鑰，請在首次建立時儲存到密碼管理器
- Cloudflare Secret 儲存後不會再次顯示原值
- 正常升級不要刪除 Worker、GitHub 倉庫或 KV 名稱空間
- 如果 Cloudflare 沒有自動部署，就在當前 Worker 的 **Deployments** 頁面重新部署最新提交，而不是刪除後重裝

如果你是 **本地 clone + wrangler deploy** 使用者，按下面命令升級：

```bash
# 1. 在專案資料夾中開啟命令列
cd path/to/2fa

# 2. 拉取最新程式碼
git pull origin main

# 3. 更新依賴
npm install

# 4. 重新部署
npm run deploy
```

**Q5: 如何更換電腦繼續管理？**

您的資料儲存在 Cloudflare，不在本地電腦：

1. 在新電腦上重複第 1-5 步（不需要重新建立 KV）
2. 使用原來的 `wrangler.toml` 設定
3. 重新部署即可（資料不會丟失）

---

### 取得幫助

如果遇到問題：

1. **檢視詳細錯誤資訊**：
   - 命令列顯示的紅色文字
   - 瀏覽器控制台（按 `F12` 開啟）

2. **搜尋已知問題**：
   - 檢視 [GitHub Issues](https://github.com/wuzf/2fa/issues)
   - 搜尋錯誤關鍵詞

3. **提交問題**：
   - [建立新 Issue](https://github.com/wuzf/2fa/issues/new)
   - 描述問題和錯誤資訊
   - 附上命令列輸出截圖

---

## ⚡ 開發者部署指南

**適合人群**：熟悉命令列，有基本開發經驗

**部署時間**：5 分鐘

### 步驟 1: 克隆專案

```bash
git clone https://github.com/wuzf/2fa.git
cd 2fa
```

### 步驟 2: 安裝依賴

```bash
npm install
```

### 步驟 3: 登入 Cloudflare

```bash
npx wrangler login
```

瀏覽器會自動開啟，完成授權。

### 步驟 4: 建立 KV 名稱空間

```bash
# 生產環境
npx wrangler kv:namespace create SECRETS_KV

# 輸出示例:
# ✨ Success!
# Add the following to your wrangler.toml:
# [[kv_namespaces]]
# binding = "SECRETS_KV"
# id = "a98735f310c24a9786cfd388241258e7"

# 預覽環境
npx wrangler kv:namespace create SECRETS_KV --preview

# 輸出示例:
# preview_id = "b60723194832445f8f3abc1b69fb693c"
```

### 步驟 5: 更新設定檔案

編輯 `wrangler.toml`，填入步驟 4 生成的 ID：

```toml
[[kv_namespaces]]
binding = "SECRETS_KV"
id = "a98735f310c24a9786cfd388241258e7"        # 替換為你的 id
preview_id = "b60723194832445f8f3abc1b69fb693c"  # 替換為你的 preview_id
```

### 步驟 6: （推薦）設定加密金鑰

如果需要加密儲存資料，設定 `ENCRYPTION_KEY`：

```bash
# 1. 生成加密金鑰（256位）
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"

# 示例輸出:
# dGhpc2lzYXNlY3VyZXJhbmRvbXRva2VuMTIzNDU2Nzg5MA==

# 2. 設定為 Secret
npx wrangler secret put ENCRYPTION_KEY
# 提示輸入時，貼上步驟1生成的金鑰
```

⚠️ **重要提示**：

- 如果不設定 `ENCRYPTION_KEY`，資料將以明文形式儲存在 KV 中
- 一旦設定加密金鑰，請務必妥善保管，丟失將無法解密資料
- **建議生產環境啟用加密**

### 步驟 7: 部署

```bash
npm run deploy
```

或使用 Wrangler 直接部署：

```bash
npx wrangler deploy
```

**輸出示例**:

```
✨ Total Upload: 518.76 KiB / gzip: 102.84 KiB
✨ Deployed 2fa triggers (1.80 sec)
   https://2fa.your-subdomain.workers.dev
   schedule: 0 16 * * *
Current Version ID: 63b40cd3-91de-421b-bd97-f556cc27fa83
```

### 步驟 8: 首次訪問

訪問部署的 URL：

```
https://2fa.your-subdomain.workers.dev
```

首次訪問會自動跳轉到設定頁面。

---

## 首次設定

### 設定管理密碼

首次訪問應用時，系統會自動跳轉到設定頁面：

**步驟**：

1. 訪問部署的 URL
2. 自動跳轉到 `/setup` 設定頁面
3. 輸入管理密碼
4. 確認密碼
5. 點選"完成設定"
6. 自動登入並跳轉到主頁

**密碼強度要求**：

- ✅ 至少 8 個字元
- ✅ 包含大寫字母（A-Z）
- ✅ 包含小寫字母（a-z）
- ✅ 包含數字（0-9）
- ✅ 包含特殊字元（如 !@#$%^&\*）

**密碼安全**：

- 密碼使用 PBKDF2 加密（100,000 次迭代）
- 雜湊值儲存在 Cloudflare KV
- 使用 JWT token 進行身份驗證
- Token 儲存在 HttpOnly Cookie

**示例強密碼**：

```
MySecure2FA@Pass2025
CloudFlare#Worker2024
Strong!Password123
```

### 後續登入

設定完成後，後續訪問輸入密碼即可登入：

1. 訪問應用 URL
2. 顯示登入介面
3. 輸入密碼
4. 點選"登入"
5. JWT token 有效期 1 天

---

## 環境設定

### 環境變數（Variables / Secrets）

| 變數名                       | 必需 | 說明                                             | 生成方法 / 來源                                                               |
| ---------------------------- | ---- | ------------------------------------------------ | ----------------------------------------------------------------------------- |
| `ENCRYPTION_KEY`             | 推薦 | AES-GCM 256位加密金鑰                            | `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"` |
| `ONEDRIVE_CLIENT_ID`         | 按需 | OneDrive OAuth 客戶端 ID                         | Microsoft Entra 應用註冊                                                      |
| `ONEDRIVE_CLIENT_SECRET`     | 按需 | OneDrive OAuth 客戶端金鑰                        | Microsoft Entra 應用註冊                                                      |
| `GOOGLE_DRIVE_CLIENT_ID`     | 按需 | Google Drive OAuth 客戶端 ID                     | Google Cloud Console                                                          |
| `GOOGLE_DRIVE_CLIENT_SECRET` | 按需 | Google Drive OAuth 客戶端金鑰                    | Google Cloud Console                                                          |
| `OAUTH_REDIRECT_BASE_URL`    | 按需 | OAuth 回撥基準地址；使用自定義域名時推薦顯式設定 | 例如 `https://2fa.example.com`                                                |
| `LOG_LEVEL`                  | ❌   | 日誌級別（DEBUG/INFO/WARN/ERROR）                | 預設 `INFO`                                                                   |
| `SENTRY_DSN`                 | ❌   | Sentry 錯誤追蹤 DSN                              | 從 Sentry 取得                                                                |

如果你準備啟用 OneDrive / Google Drive 遠端備份，設定完上表中的 OAuth 變數後，再按 [網盤備份設定指南](CLOUD_DRIVE_SETUP.md) 完成平臺回撥地址和授權步驟。

⚠️ **認證說明**：

- 系統使用密碼認證（儲存在 KV 的 `user_password` 鍵）
- 首次訪問時通過網頁設定管理員密碼
- 密碼使用 PBKDF2 加密儲存，無法逆向解密

### KV 名稱空間

| Binding      | 用途                        | 必需 | 儲存的鍵                                                   |
| ------------ | --------------------------- | ---- | ---------------------------------------------------------- |
| `SECRETS_KV` | 儲存2FA金鑰、備份、密碼雜湊 | ✅   | `secrets`, `user_password`, `backup_*`, `last_backup_hash` |

### Cron 觸發器

```toml
[triggers]
crons = ["0 16 * * *"]  # 每天北京時間凌晨0點（UTC 16:00）
```

**備份機制**：

- ✅ **事件驅動**: 資料變化後立即觸發自動備份；有請求上下文時會轉入後臺執行
- ✅ **定時檢查**: 每天凌晨檢查資料變化
- ✅ **智慧備份**: 使用 SHA-256 雜湊檢測變化
- ✅ **自動清理**: 保留最新 100 個備份

**調整備份頻率**：

```toml
# 每6小時
crons = ["0 */6 * * *"]

# 每週日凌晨
crons = ["0 0 * * 0"]

# 每月1號凌晨
crons = ["0 0 1 * *"]
```

---

## 生產環境設定

### 多環境部署

`wrangler.toml` 支援多環境設定：

```toml
# 預設環境
name = "2fa"
[[kv_namespaces]]
binding = "SECRETS_KV"
id = "your-default-kv-id"
preview_id = "your-preview-kv-id"

# 開發環境
[env.development]
name = "2fa-dev"
[[env.development.kv_namespaces]]
binding = "SECRETS_KV"
id = "your-dev-kv-id"
```

### 為每個環境設定 Secrets

```bash
# 開發環境
npx wrangler secret put ENCRYPTION_KEY --env development

# 部署到開發環境
npx wrangler deploy --env development
```

### 自定義域名

#### 方法 1: 在 Cloudflare Dashboard 設定

1. 登入 [Cloudflare Dashboard](https://dash.cloudflare.com)
2. 選擇你的域名
3. 轉到 **Workers & Pages** → 選擇你的 Worker
4. 點選 **Triggers** → **Custom Domains**
5. 點選 **Add Custom Domain**
6. 輸入域名（如 `2fa.example.com`）
7. 點選 **Add Custom Domain**

#### 方法 2: 在 wrangler.toml 設定

```toml
routes = [
  { pattern = "2fa.example.com/*", zone_name = "example.com" }
]
```

**重新部署**：

```bash
npx wrangler deploy
```

### CORS 白名單設定

生產環境應該限制 CORS 來源。

編輯 `src/utils/security.js`:

```javascript
const ALLOWED_ORIGINS = ['https://2fa.example.com', 'https://2fa.your-worker.workers.dev'];
```

---

## 驗證部署

### 健康檢查清單

#### 1. 訪問主頁

```
✅ 頁面正常載入
✅ 首次訪問跳轉到設定頁面
✅ 無控制台錯誤
```

#### 2. 設定密碼

```
✅ 密碼強度驗證正常工作
✅ 設定成功後自動登入
✅ Cookie 正確設定（HttpOnly）
```

#### 3. 登入認證

```
✅ 使用密碼成功登入
✅ JWT token 儲存在 HttpOnly Cookie
✅ 登入後可以訪問主介面
✅ Token 有效期 1 天
```

#### 4. 金鑰管理

```
✅ 可以新增新金鑰
✅ 可以編輯金鑰
✅ 可以刪除金鑰
✅ 金鑰列表正確顯示
```

#### 5. OTP 生成

```
✅ 驗證碼正確生成
✅ 倒計時正常工作
✅ 可以複製驗證碼
✅ 支援 TOTP/HOTP
```

#### 6. 備份功能

```
✅ 可以手動觸發備份
✅ 可以檢視備份列表
✅ 可以匯出備份（支援 TXT/JSON/CSV/HTML）
✅ 可以恢復備份
✅ 定時備份正常執行
```

#### 7. 加密功能

```
✅ 資料加密儲存（如果設定了 ENCRYPTION_KEY）
✅ 備份檔案已加密
✅ 可以正常解密讀取
```

#### 8. PWA 功能

```
✅ Service Worker 註冊成功
✅ Manifest 檔案可訪問（/manifest.json）
✅ 可以安裝 PWA
✅ 圖示正確顯示
```

#### 9. 工具箱功能

```
✅ QR 碼解析正常
✅ QR 碼生成正常
✅ Base32 編解碼正常
✅ 時間戳工具正常
✅ 金鑰檢查器正常
✅ 金鑰生成器正常
```

---

## 故障排查

### 問題 1: 部署失敗

**錯誤**: `Error: Unknown binding name: SECRETS_KV`

**原因**: KV 名稱空間未設定或 ID 錯誤

**解決**:

```bash
# 1. 檢查 wrangler.toml 中的 KV 設定
# 2. 重新建立 KV 名稱空間
npx wrangler kv:namespace create SECRETS_KV
# 3. 更新 wrangler.toml 中的 id
```

---

### 問題 2: 無法訪問設定頁面

**現象**: 訪問應用後顯示錯誤或空白頁

**原因**: KV 儲存未正確設定

**解決**:

```bash
# 1. 檢查 KV 是否已建立
npx wrangler kv:namespace list

# 2. 檢查 wrangler.toml 中的 KV ID 是否正確
# 3. 重新部署
npx wrangler deploy
```

---

### 問題 3: 設定密碼失敗

**錯誤**: 「密碼強度不足」

**原因**: 密碼不滿足強度要求

**解決**: 確保密碼滿足以下要求：

- 至少 8 個字元
- 包含大寫字母
- 包含小寫字母
- 包含數字
- 包含特殊字元

---

### 問題 4: 登入失敗

**錯誤**: 「密碼錯誤」

**可能原因**:

1. 密碼輸入錯誤
2. KV 中的密碼雜湊損壞

**解決**:

**方法 1: 重置密碼（刪除 KV 資料）**

```bash
# 1. 列出 KV 中的所有鍵
npx wrangler kv:key list --namespace-id=your-kv-id

# 2. 刪除密碼雜湊
npx wrangler kv:key delete "user_password" --namespace-id=your-kv-id

# 3. 重新訪問應用，會自動跳轉到設定頁面
```

**方法 2: 通過 Dashboard 重置**

1. 登入 Cloudflare Dashboard
2. 轉到 Workers & Pages → KV
3. 選擇你的 KV 名稱空間
4. 找到並刪除 `user_password` 鍵
5. 重新訪問應用設定密碼

---

### 問題 5: 資料無法加密

**現象**: 控制台顯示「金鑰以明文儲存」

**原因**: `ENCRYPTION_KEY` 未設定

**解決**:

```bash
# 1. 生成加密金鑰
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"

# 2. 設定為 Secret
npx wrangler secret put ENCRYPTION_KEY

# 3. 重新部署
npx wrangler deploy
```

⚠️ **注意**: 設定加密金鑰後，舊的明文資料仍可讀取，但新資料會被加密。

---

### 問題 6: CORS 錯誤

**錯誤**: 瀏覽器控制台顯示 CORS 錯誤

**原因**: 生產環境未正確設定 CORS 白名單

**解決**:

編輯 `src/utils/security.js`，新增你的域名：

```javascript
const ALLOWED_ORIGINS = ['https://your-domain.com', 'https://your-worker.workers.dev'];
```

重新部署：

```bash
npx wrangler deploy
```

---

### 問題 7: Service Worker 未註冊

**檢查方法**:

```
Chrome DevTools (F12) → Application → Service Workers
```

**可能原因**:

1. 未使用 HTTPS（Cloudflare Workers 自動提供）
2. Service Worker 檔案路徑錯誤
3. 瀏覽器不支援

**解決**:

```bash
# 1. 確認 /sw.js 可以訪問
curl https://your-worker.workers.dev/sw.js

# 2. 檢查控制台錯誤
# 3. 清除瀏覽器快取後重試
```

---

### 問題 8: 備份未自動觸發

**檢查方法**:

```bash
# 檢視 Worker 日誌
npx wrangler tail
```

**可能原因**:

1. Cron 觸發器未設定
2. 資料未發生變化（智慧備份機制）
3. Worker 未正確部署

**解決**:

檢查 `wrangler.toml`:

```toml
[triggers]
crons = ["0 16 * * *"]
```

確保已部署：

```bash
npx wrangler deploy
```

手動觸發備份測試：

```bash
# 通過頁面手動觸發備份功能
# 或使用 cron 觸發器：
npx wrangler tail  # 觀察定時任務日誌
```

---

### 問題 9: 忘記密碼

**解決方法**:

**方法 1: 刪除密碼重新設定**

```bash
# 刪除 KV 中的密碼雜湊
npx wrangler kv:key delete "user_password" --namespace-id=your-kv-id

# 重新訪問應用設定密碼
```

**方法 2: 通過 Dashboard 重置**

1. Cloudflare Dashboard → Workers & Pages → KV
2. 選擇 SECRETS_KV
3. 刪除 `user_password` 和 `setup_completed` 鍵
4. 重新訪問應用

⚠️ **注意**: 刪除密碼不會影響已儲存的 2FA 金鑰資料。

---

## 升級指南

### 一鍵部署升級（推薦）

適用於通過 Deploy 按鈕建立 GitHub 倉庫並連線 Cloudflare 的使用者。

一鍵部署建立的倉庫不包含 `.github/workflows/` 目錄。如果你的倉庫裡還沒有 **Actions → Sync Upstream**，先在自己的倉庫中新增檔案 `.github/workflows/sync-upstream.yml`，內容複製自上游倉庫檔案：<https://github.com/wuzf/2fa/blob/main/.github/workflows/sync-upstream.yml>，並提交一次；之後就都按下面步驟升級。

1. 開啟自己的 GitHub 倉庫
2. 進入 **Actions** → **Sync Upstream**
3. 點選 **Run workflow**
4. 等待工作流提交最新程式碼
5. 工作流會自動以最新上游設定為基礎，合併你當前倉庫裡的 Worker 名稱、KV 繫結和常見部署設定
6. 等待 Cloudflare 自動重新部署同一個 Worker

**優點**：

- 不需要刪除 Worker
- 不需要刪除 GitHub 倉庫
- 不需要重新繫結 KV
- 不需要重新填寫 `ENCRYPTION_KEY`
- 不區分是否設定了 `ENCRYPTION_KEY`

**注意**：

- 工作流會優先保留當前倉庫中的部署設定，自動合併 Worker 名稱、KV ID、路由和常見現有設定
- GitHub Actions 摘要裡的 `wrangler.toml` diff 主要用於審計合併結果；只有在你維護了非常特殊的 `wrangler.toml` 設定時，才需要人工再檢查
- 如果你改過專案原始碼，而不只是用預設一鍵部署，請先自行評估差異

### 本地克隆升級

```bash
# 1. 備份當前資料
# 在應用中匯出所有金鑰

# 2. 拉取最新程式碼
git pull origin main

# 3. 更新依賴
npm install

# 4. 檢查設定變更
git diff wrangler.toml

# 5. 部署新版本
npx wrangler deploy
```

---

## 生產環境最佳實踐

### 安全

- ✅ 設定強管理密碼
- ✅ 啟用 `ENCRYPTION_KEY` 加密資料
- ✅ 設定 CORS 白名單
- ✅ 使用自定義域名
- ✅ 定期更新依賴
- ✅ 啟用 Rate Limiting（已內建）

### 效能

- ✅ 使用 Cloudflare CDN
- ✅ 啟用 Service Worker 快取
- ✅ 使用生產環境 KV
- ✅ 設定合理的 Cron 間隔

### 監控

- ✅ 設定 Sentry 錯誤追蹤
- ✅ 定期檢視 Worker 日誌
- ✅ 監控 KV 儲存使用量
- ✅ 設定告警規則

### 備份

- ✅ 啟用自動備份（已內建）
- ✅ 定期手動匯出備份
- ✅ 備份管理密碼到密碼管理器
- ✅ 備份加密金鑰到安全位置
- ✅ 測試備份恢復流程

---

## 解除安裝

### 刪除 Worker

```bash
npx wrangler delete
```

### 刪除 KV 資料

```bash
# 列出所有 KV 名稱空間
npx wrangler kv:namespace list

# 刪除指定名稱空間（謹慎操作！）
npx wrangler kv:namespace delete --namespace-id=your-kv-id
```

### 清理 Secrets

```bash
# 列出所有 Secrets
npx wrangler secret list

# 刪除指定 Secret
npx wrangler secret delete ENCRYPTION_KEY
npx wrangler secret delete LOG_LEVEL
npx wrangler secret delete SENTRY_DSN
```

---

## 相關文件

- [架構文件](ARCHITECTURE.md) - 瞭解系統設計
- [API 參考](API_REFERENCE.md) - API 端點文件
- [網盤備份設定指南](CLOUD_DRIVE_SETUP.md) - OneDrive / Google Drive OAuth 設定步驟
- [功能文件](features/) - 各功能詳解
- [PWA 指南](PWA_GUIDE.md) - PWA 安裝和設定

---

**支援**: 如有問題，請提交 [GitHub Issue](https://github.com/wuzf/2fa/issues)
