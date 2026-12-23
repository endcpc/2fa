# 📚 2FA 專案文件

> 完整的專案文件、部署指南和開發文件。

## 🚀 快速導航

### 新使用者

- **[線上體驗主題](https://2fa-themes.pages.dev/)** - 用模擬帳號體驗社群主題，支援切換桌面、平板與手機查看
- **[部署指南](DEPLOYMENT.md)** - 一鍵部署到 Cloudflare Workers
- **[PWA 安裝指南](PWA_GUIDE.md)** - 安裝 PWA 到手機和桌面
- **[瀏覽器擴充功能指南](BROWSER_EXTENSION.md)** - Chrome / Edge / Firefox 商店安裝、驗證碼輔助填充與故障排查
- **[網盤備份配置指南](CLOUD_DRIVE_SETUP.md)** - 配置 OneDrive / Google Drive 遠端備份

### 開發者

- **[主題展示頁構建與釋出](../tools/theme-gallery/README.md)** - 產生離線預覽頁和配置 Cloudflare Pages 自動釋出
- **[開發文件](DEVELOPMENT.md)** - 本地開發、測試、部署流程
- **[架構文件](ARCHITECTURE.md)** - 系統設計和技術架構
- **[API 參考](API_REFERENCE.md)** - API 端點和整合文件

## 📦 文件列表

| 文件                                                | 說明                                 | 適用物件        |
| --------------------------------------------------- | ------------------------------------ | --------------- |
| [DEPLOYMENT.md](DEPLOYMENT.md)                      | 部署指南                             | 所有使用者      |
| [CLOUD_DRIVE_SETUP.md](CLOUD_DRIVE_SETUP.md)        | 網盤備份配置                         | 部署者 / 管理員 |
| [DEVELOPMENT.md](DEVELOPMENT.md)                    | 開發文件                             | 開發者          |
| [ARCHITECTURE.md](ARCHITECTURE.md)                  | 架構文件                             | 開發者          |
| [API_REFERENCE.md](API_REFERENCE.md)                | API 參考                             | 整合開發者      |
| [BROWSER_EXTENSION.md](BROWSER_EXTENSION.md)        | 瀏覽器擴充功能安裝、使用與許可權     | 使用者 / 開發者 |
| [Chrome / Edge 隱私說明](../extension/PRIVACY.md)   | 擴充功能資料處理與許可權邊界         | 使用者 / 稽核者 |
| [Firefox 隱私說明](../extension/PRIVACY_FIREFOX.md) | Firefox 擴充功能資料處理與許可權邊界 | 使用者 / 稽核者 |
| [PWA_GUIDE.md](PWA_GUIDE.md)                        | PWA 指南                             | 終端使用者      |

## 📌 我想...

- **部署應用** → [DEPLOYMENT.md](DEPLOYMENT.md)
- **配置 OneDrive / Google Drive 備份** → [CLOUD_DRIVE_SETUP.md](CLOUD_DRIVE_SETUP.md)
- **本地開發** → [DEVELOPMENT.md](DEVELOPMENT.md#️-开发环境)
- **瞭解架構** → [ARCHITECTURE.md](ARCHITECTURE.md)
- **呼叫 API** → [API_REFERENCE.md](API_REFERENCE.md)
- **安裝 PWA** → [PWA_GUIDE.md](PWA_GUIDE.md)
- **安裝 Chrome / Edge / Firefox 擴充功能** → [BROWSER_EXTENSION.md](BROWSER_EXTENSION.md)
- **執行測試** → [DEVELOPMENT.md](DEVELOPMENT.md#-测试指南)
- **故障排查** → [DEVELOPMENT.md](DEVELOPMENT.md#-故障排查)

## 🔗 其他資源

- [正體中文使用指南](../README.md) · [中文 Wiki](https://github.com/wuzf/2fa/wiki) · [English README](en/README.md)
- [GitHub Issues](https://github.com/wuzf/2fa/issues) - 問題反饋

---

**維護者**: wuzf
**許可證**: MIT
