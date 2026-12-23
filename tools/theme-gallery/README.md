# 2FA 主題展示頁

[線上體驗](https://2fa-themes.pages.dev/) · [直接開啟 Cupertino](https://2fa-themes.pages.dev/#cupertino-for-2fa)

## 本地構建

從本地的[社群主題目錄](https://github.com/wuzf/2fa-theme-mytheme)產生獨立 HTML。可切換桌面、平板、手機、深淺色以及中英文。展示頁使用主程式的模擬 SDK 和虛構帳戶，複製、編輯等操作僅作示範。不要在展示頁貼上真實金鑰。

在主倉根目錄安裝專案依賴後執行以下命令。預設讀取主倉同級目錄 `../2fa-theme-mytheme`，也可在命令末尾傳入其他經過稽核的本地目錄路徑。

```sh
node tools/theme-gallery/build.js
```

用瀏覽器開啟 `dist/theme-gallery/index.html`。分享單個主題時可在地址末尾加上主題 ID，例如 `#cupertino-for-2fa`。預覽本身支援離線使用，訪問 GitHub 或 Cloudflare 部署頁面需要聯網。

產生器讀取 `catalog.json`、主題 ZIP 和許可檔案，檢查目錄格式、檔案大小、SHA-256、主題標識和版本，再通過宿主匯入校驗。僅收錄完整前端主題（v2）。預覽在隔離的 iframe 內執行，主題程式碼不會加入 Worker 構建。僅使用可信目錄，釋出前核對主題版本與許可。

## Cloudflare Pages

[Theme gallery 工作流](../../.github/workflows/theme-gallery.yml) 在主倉 main 的相關程式碼更新時釋出，也可以在 Actions 手動執行。每小時第 23 分鐘檢查社群目錄 main，內容未變化時跳過釋出。GitHub 可能延遲排程。釋出前會校驗主題包並執行迴歸測試。

線上版執行 `node tools/theme-gallery/build.js ../2fa-theme-mytheme --site`，將首頁和按需載入的主題資源寫入 `dist/theme-site`。使用空的輸出目錄，僅釋出該目錄。Cloudflare Pages 專案名為 `2fa-themes`，生產分支為 `main`。部署任務使用倉庫的 `CLOUDFLARE_ACCOUNT_ID` 和 `CLOUDFLARE_API_TOKEN`，令牌需要對應帳戶的 Pages 編輯許可權。構建任務無法訪問部署憑據。

直接分享某個主題時在站點地址後新增 `#` 和目錄中的主題 ID。展示頁使用獨立站點和模擬資料，不需要連線 2FA 實例。
