# 測試套件

## 🎯 快速開始

```bash
# 執行所有測試
npm test

# 觀察模式（自動重跑）
npm run test:watch

# 互動式 UI
npm run test:ui

# 生成覆蓋率報告
npm run test:coverage
```

## 📊 當前狀態

✅ **598 個測試全部通過**

| 模組                        | 測試數  | 覆蓋率      | 狀態   |
| --------------------------- | ------- | ----------- | ------ |
| OTP Generator               | 45      | 59%         | ✅     |
| Encryption                  | 25      | 74%         | ✅     |
| JWT Authentication          | 52      | 核心演算法  | ✅     |
| Data Validation             | 68      | **100%** 🏆 | ✅     |
| Rate Limiting               | 54      | **96%** 🔥  | ✅     |
| API Secrets                 | 31      | 44%         | ✅     |
| Response Utils              | 35      | **100%** 🏆 | ✅     |
| Crypto (E2EE)               | 66      | **97%** 🔥  | ✅     |
| Security (安全設定)         | 47      | **98%** 🔥  | ✅     |
| Router Handler (路由處理器) | 51      | **100%** 🏆 | ✅     |
| Backup (備份系統)           | 55      | **98%** 🔥  | ✅     |
| **Logger (日誌系統)**       | **69**  | **96%** 🔥  | **✅** |
| **總計**                    | **598** | **~55%**    | **✅** |

## 🔑 核心功能測試

### OTP 生成演算法

- ✅ **RFC 6238 (TOTP)**: 18 個官方測試向量
  - SHA1, SHA256, SHA512 演算法
  - 6 個時間點（1970-2603年）
- ✅ **RFC 4226 (HOTP)**: 10 個官方測試向量
- ✅ **Base32 解碼**: RFC 4648 標準
- ✅ **功能測試**: 預設引數、時間視窗、前導零
- ✅ **效能測試**: < 100ms 單次，< 1s 併發 100 次

### 加密/解密 (AES-GCM 256位)

- ✅ **基礎功能**: 簡單/複雜物件加密往返
- ✅ **安全特性**: 錯誤金鑰拒絕、篡改檢測、IV 隨機性
- ✅ **資料支援**: 中文、Emoji、特殊字元、大型資料
- ✅ **邊界條件**: 空物件、深度巢狀、null 處理
- ✅ **效能測試**: < 100ms 加密/解密

### JWT 認證 (PBKDF2 + HMAC-SHA256)

- ✅ **密碼強度驗證**: 長度、大小寫、數字、特殊字元
- ✅ **PBKDF2 雜湊**: 100,000 迭代、隨機鹽、SHA-256
- ✅ **密碼驗證**: 正確密碼接受、錯誤密碼拒絕、格式驗證
- ✅ **JWT 生成**: HS256 簽名、Base64URL 編碼、過期時間
- ✅ **JWT 驗證**: 簽名驗證、過期檢查、格式驗證、篡改檢測
- ✅ **Cookie 處理**: HttpOnly、Secure、SameSite=Strict
- ✅ **路徑認證**: requiresAuth 邏輯測試
- ✅ **效能測試**: PBKDF2 < 500ms、JWT 操作 < 50ms
- ✅ **安全特性**: 鹽值隨機性、時間戳唯一性、多語言支援

### 資料驗證 (Base32/OTP/金鑰) - 🏆 100% 覆蓋率

- ✅ **Base32 驗證**: 格式驗證、字元集檢查、長度驗證
- ✅ **金鑰強度評估**: 弱金鑰警告、中等金鑰建議、強金鑰通過
- ✅ **位長度計算**: 正確計算 Base32 編碼的位數 (每8字元=40位)
- ✅ **金鑰資料驗證**: 服務名稱、帳戶、金鑰完整性檢查
- ✅ **OTP 引數驗證**: 類型、位數、週期、演算法、計數器
- ✅ **金鑰物件建立**: UUID 生成、標準化、類型轉換
- ✅ **輔助功能**: 排序、去重檢測
- ✅ **邊界條件**: 空值、超長字串、特殊字元、中文支援
- ✅ **效能測試**: 1000 次驗證 < 100ms

### Rate Limiting (DDoS 防護) - 🔥 96% 覆蓋率

- ✅ **Fixed Window Counter 演算法**: 固定視窗計數器實現
- ✅ **請求計數**: 首次請求、多次請求、超限拒絕
- ✅ **視窗管理**: 視窗過期重置、獨立客戶端計數
- ✅ **安全特性**: Fail Open 策略（KV 錯誤時允許請求）
- ✅ **限流回應**: 429 狀態碼、Retry-After 頭、X-RateLimit-\* 頭
- ✅ **客戶端識別**: IP 提取（CF-Connecting-IP/X-Real-IP/X-Forwarded-For）
- ✅ **Token 識別**: Authorization 頭提取、組合模式
- ✅ **預設設定**: login、loginStrict、api、sensitive、bulk、global
- ✅ **中介軟體模式**: withRateLimit 包裝器
- ✅ **效能測試**: 100 次檢查 < 1s、併發請求處理
- ✅ **邊界條件**: 極長 key、特殊字元、極短視窗

### API Secrets (金鑰管理) - 44% 覆蓋率

- ✅ **handleGetSecrets**: 取得金鑰列表、解密、排序、錯誤處理
- ✅ **handleAddSecret**: 新增金鑰、資料驗證、重複檢測、弱金鑰警告
- ✅ **handleUpdateSecret**: 更新金鑰、重複檢測、保留ID和時間戳
- ✅ **handleDeleteSecret**: 刪除金鑰、驗證存在性、不影響其他金鑰
- ✅ **handleBatchAddSecrets**: 批次匯入、跳過無效/重複金鑰、結果統計
- ✅ **handleGenerateOTP**: 生成6/8位OTP、支援引數、JSON/HTML回應
- ✅ **整合測試**: 完整CRUD流程、資料加密透明性、多金鑰管理
- ✅ **驗證測試**: 空名稱拒絕、無效Base32拒絕、無效OTP引數拒絕
- ✅ **重複檢測**: 相同名稱+帳戶拒絕、不同帳戶允許
- ✅ **加密儲存**: AES-GCM 256位、自動加密/解密、格式驗證(v1:IV:data)

### Response Utils (回應工具) - 🏆 100% 覆蓋率

- ✅ **createJsonResponse**: 建立JSON回應、狀態碼、安全頭、CORS頭
- ✅ **createErrorResponse**: 標準錯誤回應、ISO 8601時間戳、錯誤詳情
- ✅ **createSuccessResponse**: 成功回應封裝、統一格式、資料包裝
- ✅ **createHtmlResponse**: HTML回應、字元集、安全頭整合
- ✅ **安全頭整合**: X-Frame-Options、X-Content-Type-Options、Referrer-Policy
- ✅ **CORS處理**: 動態origin驗證、向後相容模式、自定義頭優先
- ✅ **邊界條件**: 大數據物件、極長訊息、特殊字元、Unicode支援
- ✅ **效能測試**: 1000次回應建立 < 100ms

### Crypto (端到端加密 E2EE) - 🔥 97% 覆蓋率

- ✅ **deriveKey**: PBKDF2-SHA256 金鑰派生，100,000 迭代，鹽值驗證
- ✅ **encryptData**: AES-256-GCM 加密，隨機 IV/Salt，時間戳生成
- ✅ **decryptData**: AES-GCM 解密，錯誤密碼拒絕，篡改檢測
- ✅ **verifyMasterPassword**: 主密碼驗證，錯誤處理
- ✅ **isEncrypted**: 加密資料識別，格式驗證
- ✅ **evaluatePasswordStrength**: 密碼強度評分（弱/中等/強），多規則檢查
- ✅ **安全特性**: 金鑰不可匯出、隨機鹽值/IV、篡改保護
- ✅ **整合測試**: 完整加密/解密流程、密碼更改、多使用者併發
- ✅ **效能測試**: PBKDF2 < 1s，加密/解密 < 1.5s
- ✅ **邊界條件**: 極長密碼、特殊字元、Unicode、空物件

### Security (安全設定) - 🔥 98% 覆蓋率

- ✅ **getAllowedOrigin**: 同源檢測、協議匹配、localhost特殊處理
- ✅ **isOriginAllowed**: Host比對、跨域策略、埠處理
- ✅ **getSecurityHeaders**: 完整安全頭、可選CORS、可選CSP、可選憑據
- ✅ **getCorsPreflightHeaders**: 預檢回應頭、方法/頭允許、憑據支援
- ✅ **isPreflightRequest**: OPTIONS識別、Access-Control-Request-Method檢查
- ✅ **createPreflightResponse**: 204/403回應、完整預檢頭、CORS錯誤處理
- ✅ **mergeSecurityHeaders**: 頭合併策略、優先順序處理、選項傳遞
- ✅ **getCSPPolicy**: CSP策略字串、CDN白名單、指令完整性
- ✅ **整合測試**: 完整同源流程、預檢流程、跨域拒絕場景
- ✅ **邊界條件**: 空Host、畸形URL、IPv6、埠處理
- ✅ **效能測試**: 1000次呼叫 < 100ms

### Router Handler (路由處理器) - 🏆 100% 覆蓋率

- ✅ **首次設定流程**: 設定頁面渲染、完成後重定向、API請求處理
- ✅ **認證檢查**: verifyAuth整合、401回應、503錯誤（未設定KV、未設定密碼）
- ✅ **靜態資源路由**: 主頁面、PWA manifest、Service Worker、圖示檔案
- ✅ **登入和Token重新整理**: handleLogin整合、handleRefreshToken整合
- ✅ **API路由分發**: CRUD操作（GET/POST/PUT/DELETE）、方法驗證、404處理
  - `/api/secrets` - 金鑰列表和新增
  - `/api/secrets/batch` - 批次匯入
  - `/api/secrets/{id}` - 更新和刪除
  - `/api/backup` - 備份建立和取得
  - `/api/backup/restore` - 恢復備份
  - `/api/backup/export/{key}` - 匯出備份
- ✅ **OTP生成路由**: `/otp`使用說明、`/otp/{secret}`生成、查詢引數傳遞
- ✅ **404和錯誤處理**: 未知路徑404、異常捕獲500、錯誤日誌記錄
- ✅ **CORS處理**: 預檢請求識別、204回應、非預檢返回null
- ✅ **整合測試**: 完整CRUD流程、備份流程、公開OTP路由
- ✅ **邊界條件**: 無KV環境、極長路徑、特殊字元、查詢引數
- ✅ **效能測試**: 100次路由匹配 < 500ms

### Backup (備份系統) - 🔥 98% 覆蓋率

- ✅ **BackupManager**: 建構函式初始化、狀態管理、單例模式
- ✅ **防抖機制**: shouldBackup檢查、5分鐘防抖間隔、首次立即執行
- ✅ **執行備份**: executeBackup核心邏輯、加密/明文備份、備份資料結構
- ✅ **事件驅動**: triggerBackup觸發、immediate立即模式、防抖排程
- ✅ **延遲備份**: setTimeout排程、取消待處理備份、延遲執行驗證
- ✅ **備份檔名**: 生成格式（backup_YYYY-MM-DD_HH-MM-SS.json）、時間戳唯一性
- ✅ **自動清理**: \_cleanupOldBackupsAsync、保留最新100個、按檔名排序
- ✅ **狀態跟蹤**: lastBackupTime、getTimeSinceLastBackup、backupInProgress標誌
- ✅ **取消機制**: cancelPendingBackup、清理timeout、狀態重置
- ✅ **工廠函式**: getBackupManager單例、env隔離、例項複用
- ✅ **快捷方法**: triggerBackup包裝、executeImmediateBackup立即執行
- ✅ **整合測試**: 完整備份流程、加密對比、防抖混合場景
- ✅ **效能監控**: recordMetric整合、錯誤不影響備份
- ✅ **錯誤監控**: captureError整合、監控系統異常處理
- ✅ **邊界條件**: 極大數量金鑰、空列表、特殊字元、KV錯誤處理
- ✅ **效能測試**: 備份 < 1s、防抖檢查1000次 < 10ms

### Logger (日誌系統) - 🔥 96% 覆蓋率

- ✅ **LogLevel 列舉**: 5 個日誌級別（DEBUG < INFO < WARN < ERROR < FATAL）、遞增驗證
- ✅ **Logger 類構造**: 預設設定、自定義設定、enableConsole 預設 true
- ✅ **訊息格式化**: 基本日誌、附加資料、錯誤資訊、上下文、圖示驗證
- ✅ **頭部清理**: 敏感頭部脫敏（authorization/cookie/x-api-key）、保留非敏感頭
- ✅ **控制台輸出**: DEBUG→console.debug、INFO→console.log、WARN→console.warn、ERROR/FATAL→console.error
- ✅ **遠端日誌**: enableRemote 開關、POST 傳送、fetch 失敗容錯
- ✅ **日誌方法**: debug/info/warn/error/fatal、日誌級別過濾、錯誤物件支援
- ✅ **子 Logger**: child() 建立、上下文繼承、上下文覆蓋
- ✅ **設定管理**: setMinLevel 動態調整、setRemoteLogging 啟用/停用
- ✅ **單例模式**: getLogger 工廠函式、環境變數設定（LOG_LEVEL/ENVIRONMENT）
- ✅ **快捷方法**: log.debug/info/warn/error/fatal 全域性快捷方式
- ✅ **效能計時**: PerformanceTimer 類、checkpoint 檢查點、end 完成計時、cancel 取消
- ✅ **請求日誌**: createRequestLogger 中介軟體、logRequest 記錄請求、logResponse 記錄回應
- ✅ **狀態碼分類**: 2xx→info、4xx→warn、5xx→error、請求失敗→error
- ✅ **整合測試**: 完整請求流程、上下文層級、效能與日誌整合
- ✅ **邊界條件**: 空訊息、null資料、undefined、特殊字元、極長訊息、迴圈引用
- ✅ **效能測試**: 1000 條日誌 < 1s、100 個子 Logger < 100ms

## 🐛 已修復的 Bug

### Bug #1: 大時間戳精度錯誤

- **症狀**: 時間戳 > 2^32 時 OTP 計算錯誤
- **原因**: 64 位 counter 未正確拆分為高/低 32 位
- **修復**: 正確實現大端序 64 位整數編碼
- **測試**: 通過 2603 年的 RFC 測試向量

## 📁 測試檔案結構

```
tests/
├── api/
│   └── secrets.test.js          # API 金鑰管理測試 (31 個)
├── otp/
│   └── generator.test.js        # OTP 演算法測試 (45 個)
├── router/
│   └── handler.test.js          # 路由處理器測試 (51 個) 🏆 100% 覆蓋率
└── utils/
    ├── encryption.test.js       # 加密功能測試 (25 個)
    ├── auth.test.js             # JWT 認證測試 (52 個)
    ├── validation.test.js       # 資料驗證測試 (68 個) 🏆 100% 覆蓋率
    ├── rateLimit.test.js        # Rate Limiting 測試 (54 個) 🔥 96% 覆蓋率
    ├── response.test.js         # Response 工具測試 (35 個) 🏆 100% 覆蓋率
    ├── crypto.test.js           # Crypto E2EE 測試 (66 個) 🔥 97% 覆蓋率
    ├── security.test.js         # Security 安全測試 (47 個) 🔥 98% 覆蓋率
    ├── backup.test.js           # Backup 備份測試 (55 個) 🔥 98% 覆蓋率
    └── logger.test.js           # Logger 日誌測試 (69 個) 🔥 96% 覆蓋率
```

## 📈 覆蓋率詳情

```bash
npm run test:coverage
```

覆蓋率報告會生成在 `coverage/` 目錄，使用瀏覽器開啟 `coverage/index.html` 檢視詳細報告。

## 🚀 下一步

### 高優先順序

- [x] 資料驗證測試 (validation.js) - ✅ **已完成 68 個測試，100% 覆蓋率** 🏆
- [x] JWT 認證測試 (auth.js) - ✅ **已完成 52 個測試**
- [x] Rate Limiting 測試 (rateLimit.js) - ✅ **已完成 54 個測試，96% 覆蓋率** 🔥
- [x] API Secrets 測試 (secrets.js) - ✅ **已完成 31 個測試，44% 覆蓋率**
- [x] 回應工具測試 (response.js) - ✅ **已完成 35 個測試，100% 覆蓋率** 🏆
- [x] Crypto E2EE 測試 (crypto.js) - ✅ **已完成 66 個測試，97% 覆蓋率** 🔥
- [x] Security 安全測試 (security.js) - ✅ **已完成 47 個測試，98% 覆蓋率** 🔥
- [x] Router Handler 路由測試 (handler.js) - ✅ **已完成 51 個測試，100% 覆蓋率** 🏆
- [x] Backup 備份系統測試 (backup.js) - ✅ **已完成 55 個測試，98% 覆蓋率** 🔥
- [x] Logger 日誌系統測試 (logger.js) - ✅ **已完成 69 個測試，96% 覆蓋率** 🔥

### 中優先順序

- [ ] 監控工具測試 (monitoring.js)
- [ ] API 備份功能測試 (handleBackupSecrets/GetBackups/ExportBackup/RestoreBackup)

### 長期

- [ ] E2E 測試 (Playwright)
- [ ] 效能基準測試

## 💡 編寫新測試

1. 在 `tests/` 目錄建立對應的測試檔案
2. 使用 Vitest 的 `describe` 和 `it`
3. 參考現有測試的結構

示例:

```javascript
import { describe, it, expect } from 'vitest';

describe('My Module', () => {
	it('應該正確處理輸入', () => {
		expect(myFunction('test')).toBe('expected');
	});
});
```

## 🔬 測試工具

- **Vitest**: 快速、現代的測試框架
- **@vitest/ui**: 互動式測試介面
- **@vitest/coverage-v8**: V8 引擎覆蓋率

## 📚 參考

- [Vitest 文件](https://vitest.dev/)
- [RFC 6238 - TOTP](https://tools.ietf.org/html/rfc6238)
- [RFC 4226 - HOTP](https://tools.ietf.org/html/rfc4226)
