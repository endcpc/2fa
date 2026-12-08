# 🔌 API 參考文件

## 📋 目錄

- [認證](#认证)
- [端點列表](#端点列表)
- [金鑰管理 API](#密钥管理-api)
- [時間校準 API](#时间校准-api)
- [OTP 生成 API](#otp-生成-api)
- [備份管理 API](#备份管理-api)
- [WebDAV 與 S3 同步 API](#webdav-与-s3-同步-api)
- [雲盤同步 API](#云盘同步-api)
- [首次設定與系統設定 API](#首次设置与系统设置-api)
- [認證 API](#认证-api)
- [錯誤程式碼](#错误代码)
- [Rate Limiting](#rate-limiting)

---

## 認證

### 認證方式

所有 API 端點（除了公開端點）都需要身份認證。

**認證方法**: HttpOnly Cookie

```
Cookie: auth_token=<JWT_TOKEN>
```

**公開端點**（無需認證）:

- `GET /setup` - 首次設定頁面
- `POST /api/setup` - 首次設定
- `GET /` - 主頁面
- `GET /manifest.json` - PWA Manifest
- `GET /sw.js` - Service Worker
- `GET /icon-*.png` - PWA 圖示
- `POST /api/login` - 登入
- `POST /api/logout` - 退出登入
- `GET /api/time` - 客戶端時間校準
- `GET /otp` - OTP 使用說明
- `GET /otp/{secret}` - OTP 生成
- `GET /api/favicon/{domain}` - Favicon 代理
- `GET /api/onedrive/oauth/callback` - OneDrive OAuth 回撥
- `GET /api/gdrive/oauth/callback` - Google Drive OAuth 回撥

**特殊端點**:

- `POST /api/refresh-token` - 不經過全域性認證中介軟體，但仍要求請求中攜帶有效 `auth_token` Cookie

**受保護端點**（需要認證）:

- 其餘所有 `/api/*` 端點

### 取得認證 Token

**端點**: `POST /api/login`

**請求體**:

```json
{
	"credential": "<YOUR_PASSWORD>"
}
```

**說明**:

- `credential`: 通過網頁介面設定的管理員密碼

**成功響應** (200 OK):

```json
{
	"success": true,
	"message": "登录成功",
	"token": "<JWT_TOKEN>",
	"expiresAt": "2026-05-17T10:30:00.000Z",
	"expiresIn": "30天"
}
```

**響應頭**:

```http
Set-Cookie: auth_token=<JWT_TOKEN>; HttpOnly; Secure; SameSite=Strict; Max-Age=604800; Path=/
```

**失敗響應** (401 Unauthorized):

```json
{
	"error": "认证失败",
	"message": "访问令牌无效",
	"timestamp": "2025-10-24T10:30:00.000Z"
}
```

### Token 刷新

**端點**: `POST /api/refresh-token`

**認證**: ✅ 需要

**描述**: 重新整理當前 Token，延長過期時間。請求中需要攜帶有效 `auth_token` Cookie，或通過 `Authorization: Bearer <token>` 頭向後相容。

**成功響應** (200 OK):

```json
{
	"success": true,
	"message": "令牌刷新成功",
	"token": "<NEW_JWT_TOKEN>",
	"expiresAt": "2026-05-17T10:30:00.000Z",
	"expiresIn": "30天"
}
```

**響應頭**:

```http
Set-Cookie: auth_token=<NEW_JWT_TOKEN>; HttpOnly; Secure; SameSite=Strict; Max-Age=604800; Path=/
```

---

## 端點列表

限流列表示當前應用程式碼實際呼叫的限流規則；`-` 表示沒有顯式呼叫應用限流。各類操作分別計數，計數方式見 [Rate Limiting](#rate-limiting)。

| 端點                                               | 方法   | 認證 | 限流   | 描述                         |
| -------------------------------------------------- | ------ | ---- | ------ | ---------------------------- |
| `/api/setup`                                       | POST   | ❌   | 5/min  | 首次設定                     |
| [/api/time](#获取服务端时间)                       | GET    | ❌   | -      | 取得 Worker Unix 毫秒時間    |
| [/api/secrets](#获取所有密钥)                      | GET    | ✅   | -      | 取得所有金鑰                 |
| [/api/secrets](#添加新密钥)                        | POST   | ✅   | -      | 新增新金鑰                   |
| [/api/secrets/{id}](#更新密钥)                     | PUT    | ✅   | -      | 更新指定金鑰                 |
| [/api/secrets/{id}](#删除密钥)                     | DELETE | ✅   | 10/min | 刪除指定金鑰                 |
| [/api/secrets/{id}/counter](#递增-hotp-计数器)     | POST   | ✅   | -      | 遞增 HOTP 計數器             |
| [/api/secrets/counters/compact](#压实-hotp-计数器) | POST   | ✅   | -      | 回滾前壓實 HOTP 計數器       |
| [/api/secrets/batch](#批量添加密钥)                | POST   | ✅   | 20/5m  | 批次新增金鑰                 |
| [/api/secrets/export](#批量导出密钥)               | POST   | ✅   | 10/min | 匯出標準 TXT/JSON/CSV/HTML   |
| [/api/backup](#手动触发备份)                       | POST   | ✅   | 10/min | 手動觸發備份                 |
| [/api/backup](#获取备份列表)                       | GET    | ✅   | -      | 取得備份列表                 |
| [/api/backup/export/{backupKey}](#导出备份)        | GET    | ✅   | -      | 匯出指定備份                 |
| [/api/backup/restore](#恢复备份)                   | POST   | ✅   | -      | 恢復或預覽指定備份           |
| `/api/change-password`                             | POST   | ✅   | 10/min | 修改密碼                     |
| `/api/settings`                                    | GET    | ✅   | -      | 取得系統設定                 |
| `/api/settings`                                    | POST   | ✅   | 10/min | 儲存系統設定                 |
| `/api/webdav/config`                               | GET    | ✅   | -      | 取得 WebDAV 目標             |
| `/api/webdav/config`                               | POST   | ✅   | 10/min | 新增或更新 WebDAV 目標       |
| `/api/webdav/config?id={id}`                       | DELETE | ✅   | 10/min | 刪除 WebDAV 目標             |
| `/api/webdav/test`                                 | POST   | ✅   | 10/min | 測試 WebDAV 連線和寫入       |
| `/api/webdav/toggle`                               | POST   | ✅   | 10/min | 啟用或停用 WebDAV 目標       |
| `/api/s3/config`                                   | GET    | ✅   | -      | 取得 S3 目標                 |
| `/api/s3/config`                                   | POST   | ✅   | 10/min | 新增或更新 S3 目標           |
| `/api/s3/config?id={id}`                           | DELETE | ✅   | 10/min | 刪除 S3 目標                 |
| `/api/s3/test`                                     | POST   | ✅   | 10/min | 測試 S3 連線和寫入           |
| `/api/s3/toggle`                                   | POST   | ✅   | 10/min | 啟用或停用 S3 目標           |
| `/api/onedrive/config`                             | GET    | ✅   | -      | 取得 OneDrive 目標           |
| `/api/onedrive/config`                             | POST   | ✅   | 10/min | 儲存 OneDrive 目標           |
| `/api/onedrive/config?id={id}`                     | DELETE | ✅   | 10/min | 刪除 OneDrive 目標           |
| `/api/onedrive/toggle`                             | POST   | ✅   | 10/min | 啟用或停用 OneDrive 目標     |
| `/api/onedrive/oauth/start`                        | POST   | ✅   | 10/min | 啟動 OneDrive OAuth          |
| `/api/onedrive/oauth/callback`                     | GET    | ❌   | -      | OneDrive OAuth 回撥          |
| `/api/gdrive/config`                               | GET    | ✅   | -      | 取得 Google Drive 目標       |
| `/api/gdrive/config`                               | POST   | ✅   | 10/min | 儲存 Google Drive 目標       |
| `/api/gdrive/config?id={id}`                       | DELETE | ✅   | 10/min | 刪除 Google Drive 目標       |
| `/api/gdrive/toggle`                               | POST   | ✅   | 10/min | 啟用或停用 Google Drive 目標 |
| `/api/gdrive/oauth/start`                          | POST   | ✅   | 10/min | 啟動 Google Drive OAuth      |
| `/api/gdrive/oauth/callback`                       | GET    | ❌   | -      | Google Drive OAuth 回撥      |
| [/api/login](#获取认证-token)                      | POST   | ❌   | 5/min  | 使用者登入                   |
| [/api/logout](#退出登录)                           | POST   | ❌   | 10/min | 退出登入（清除 Cookie）      |
| [/api/refresh-token](#token-刷新)                  | POST   | ✅   | -      | 刷新 Token                   |
| [/otp/{secret}](#生成-otp)                         | GET    | ❌   | -      | 公開 OTP 生成                |

---

## 金鑰管理 API

同時到達的新增、編輯、刪除、批次匯入、HOTP 計數器遞增和恢復備份按到達順序依次執行，每個請求都基於前一個請求儲存後的資料，不會互相覆蓋。

### 取得所有金鑰

**端點**: `GET /api/secrets`

**認證**: ✅ 需要

**描述**: 取得所有儲存的 2FA 金鑰

**請求示例**:

```http
GET /api/secrets HTTP/1.1
Host: 2fa.example.com
Cookie: auth_token=<JWT_TOKEN>
```

**成功響應** (200 OK):

```json
[
	{
		"id": "550e8400-e29b-41d4-a716-446655440000",
		"name": "GitHub",
		"account": "user@example.com",
		"secret": "JBSWY3DPEHPK3PXP"
	},
	{
		"id": "660e8400-e29b-41d4-a716-446655440001",
		"name": "Google",
		"account": "john@gmail.com",
		"secret": "ABCDEFGHIJKLMNOP"
	}
]
```

**欄位說明**:
| 欄位 | 型別 | 說明 |
|------|------|------|
| `id` | String (UUID) | 金鑰唯一識別符號 |
| `name` | String | 服務名稱（如 "GitHub"） |
| `account` | String | 帳戶名稱（可選） |
| `secret` | String | Base32 編碼的金鑰 |
| `type` / `digits` / `period` / `algorithm` | String / Number / Number / String | OTP 引數，見[新增新金鑰](#添加新密钥) |
| `counter` | Number | 僅 HOTP。返回的是疊加 sidecar 後的**有效計數器**，見[遞增 HOTP 計數器](#递增-hotp-计数器) |
| `hotpCounterNamespace` | String (UUID) | 僅 HOTP，可選。編輯時變更了金鑰、位數或演算法後由服務端生成，用於隔離不同生成引數的計數器；客戶端只需原樣透傳 |

---

### 新增新金鑰

**端點**: `POST /api/secrets`

**認證**: ✅ 需要

**描述**: 新增新的 2FA 金鑰

**請求體**:

```json
{
	"name": "GitHub",
	"account": "user@example.com",
	"secret": "JBSWY3DPEHPK3PXP"
}
```

**欄位說明**:
| 欄位 | 型別 | 必填 | 說明 |
|------|------|------|------|
| `name` | String | ✅ | 服務名稱，不能為空 |
| `account` | String | ❌ | 帳戶名稱，可選 |
| `secret` | String | ✅ | Base32 格式的金鑰，至少 8 個字元 |

**成功響應** (201 Created):

```json
{
	"success": true,
	"data": {
		"id": "550e8400-e29b-41d4-a716-446655440000",
		"name": "GitHub",
		"account": "user@example.com",
		"secret": "JBSWY3DPEHPK3PXP"
	},
	"message": "密钥添加成功"
}
```

**錯誤響應**:

**400 Bad Request** - 引數驗證失敗:

```json
{
	"error": "参数错误",
	"message": "服务名称不能为空",
	"timestamp": "2025-10-24T10:30:00.000Z"
}
```

**409 Conflict** - 金鑰已存在。服務名稱、帳戶和金鑰都相同才算重複，金鑰比較時忽略空白和大小寫:

```json
{
	"error": "ConflictError",
	"message": "服务\"GitHub\" (账户: user@example.com) 已存在",
	"statusCode": 409,
	"details": {
		"operation": "addSecret",
		"name": "GitHub",
		"account": "user@example.com",
		"identical": true
	},
	"timestamp": "2025-10-24T10:30:00.000Z"
}
```

- `details.identical` 為 `true`，表示現有記錄與請求的 OTP 引數一致，生成的驗證碼相同。比較型別、位數和演算法；TOTP 另比較週期，HOTP 不比較計數器。客戶端重放一次已成功的新增（例如離線佇列）時，可以把這種 409 視為已完成。
- `details.identical` 為 `false`，表示已有同名、同帳戶、同金鑰的記錄，但引數不同。此時請求沒有生效，客戶端不能視為已完成。
- 請求中的型別和演算法會先轉為大寫，省略的欄位取預設值（TOTP、6 位、30 秒、SHA1）。現有記錄按網頁端的規則讀取：缺失、空串或 0 視為預設值，`sha-256` 等同 `SHA256`，網頁端無法使用的值（例如位數 `"abc"`）視為不一致。

**Base32 驗證規則**:

- 只允許字元: `A-Z` 和 `2-7`
- 可選的 `=` 填充字元
- 最小長度: 8 個字元
- 示例有效金鑰: `JBSWY3DPEHPK3PXP`, `ABCDEFGHIJKLMNOP====`

---

### 更新金鑰

**端點**: `PUT /api/secrets/{id}`

**認證**: ✅ 需要

**描述**: 更新指定 ID 的金鑰資訊

**URL 引數**:

- `id` (String): 金鑰的唯一識別符號，通常是 UUID。客戶端必須用 `encodeURIComponent` 編碼一次後放入路徑，服務端只解碼一次；含 `/`、`%`、`?`、`#` 的舊 ID 因此也能正常定址。編碼不合法時返回 400「無效路徑」。ID 為 `.` 或 `..` 時會被 URL 規範化，無法定址。

**部分更新**: `name` 和 `secret` 必填。其餘欄位省略或為 `null` 時沿用記錄當前儲存的值，合併後的整條記錄再按下面的規則校驗，因此省略一個欄位與原樣提交它的現存值效果相同。

- `account`、`type`、`digits`、`algorithm` 總是沿用現存值。要清空帳戶，請提交空字串 `""`。
- `period` 和 `counter` 只在型別不變時沿用：TOTP 沿用週期，HOTP 沿用週期；HOTP 的計數器只在金鑰、位數、演算法都未變化時沿用當前值，更換其中任一項而省略 `counter` 時從 0 開始（新引數對應新的計數序列）。切換型別時，省略的週期和計數器取新增時的預設值 30 和 0，因為原值屬於另一種型別。
- 現存值按網頁端的規則讀取：型別和演算法不區分大小寫，`sha-256` 等同 `SHA256`；位數、週期缺失、為空串或 0 時視為未設定。記錄未設定的欄位取新增時的預設值（TOTP、6 位、30 秒、SHA1、計數器 0）。HOTP 不使用週期，現存週期不是整數時按 30 處理。
- 現存值不符合校驗規則時（例如從備份恢復的 5 位驗證碼），省略該欄位也會返回 400。客戶端需要提交一個受支援的值。

**週期校驗**: 請求體按「新增新金鑰」的規則校驗，週期只接受 30、60、120 秒。唯一的例外是：記錄儲存著其他週期（例如從備份恢復的 45 秒），請求的型別與記錄相同並原樣提交或省略這個週期時，視為保留原值，允許修改其他欄位。TOTP 記錄的現存週期須為正整數；HOTP 不使用週期，原樣提交時現存週期為任意整數（包括 0）都可以保留。把週期改成另一個非標準值，或在保留非標準週期的同時切換型別，仍會被拒絕。

**請求體**（只修改名稱、帳戶和金鑰，其他引數保持不變）:

```json
{
	"name": "GitHub Enterprise",
	"account": "newuser@example.com",
	"secret": "NEWBASE32SECRETKEY"
}
```

**成功響應** (200 OK):

```json
{
	"success": true,
	"data": {
		"id": "550e8400-e29b-41d4-a716-446655440000",
		"name": "GitHub Enterprise",
		"account": "newuser@example.com",
		"secret": "NEWBASE32SECRETKEY"
	},
	"message": "密钥更新成功"
}
```

**錯誤響應**:

**400 Bad Request** - 路徑中的 ID 編碼不合法（刪除和遞增計數器介面相同）:

```json
{
	"error": "无效路径",
	"message": "路径中的密钥ID编码无效",
	"timestamp": "2025-10-24T10:30:00.000Z"
}
```

**404 Not Found** - 金鑰不存在:

```json
{
	"error": "密钥不存在",
	"message": "找不到指定的密钥",
	"timestamp": "2025-10-24T10:30:00.000Z"
}
```

**409 Conflict** - HOTP 計數器不能通過編輯降低：

當金鑰、位數、演算法都未變化時，請求體中的 `counter` 不能低於服務端當前有效值（計數器只允許通過[遞增介面](#递增-hotp-计数器)前進）。客戶端應重新拉取金鑰列表後再提交編輯。需要把計數器歸零時，請刪除後重新新增，或同時更換金鑰。

```json
{
	"error": "ConflictError",
	"message": "HOTP计数器已推进，不能通过编辑操作降低计数器",
	"statusCode": 409,
	"details": {
		"operation": "updateSecret",
		"secretId": "550e8400-e29b-41d4-a716-446655440000",
		"requestedCounter": 3,
		"currentCounter": 12
	},
	"timestamp": "2025-10-24T10:30:00.000Z"
}
```

---

### 刪除金鑰

**端點**: `DELETE /api/secrets/{id}`

**認證**: ✅ 需要

**描述**: 刪除指定 ID 的金鑰

**URL 引數**:

- `id` (String): 金鑰的唯一識別符號，編碼約定與[更新金鑰](#更新密钥)相同

**成功響應** (200 OK):

```json
{
	"success": true,
	"data": {
		"id": "550e8400-e29b-41d4-a716-446655440000"
	},
	"message": "密钥删除成功"
}
```

**錯誤響應**:

**404 Not Found** - 金鑰不存在:

```json
{
	"error": "密钥不存在",
	"message": "找不到指定的密钥",
	"timestamp": "2025-10-24T10:30:00.000Z"
}
```

---

### 遞增 HOTP 計數器

**端點**: `POST /api/secrets/{id}/counter`

**認證**: ✅ 需要

**描述**: 將指定 HOTP 金鑰的計數器加 1。請求體攜帶客戶端當前看到的生成引數快照，服務端逐項比對通過後才遞增；任何一項不一致都返回 409，客戶端應重新拉取金鑰列表後重試，不要盲目重發。

自 1.8.0 起，遞增結果寫入獨立的 KV 鍵 `hotp-counter:{epoch}:{id}[:{namespace}]`（下稱 sidecar），不再改寫加密主文件 `secrets`。`GET /api/secrets` 返回的 `counter` 已經是疊加 sidecar 後的有效值；編輯、備份、雲盤推送等所有讀路徑同樣使用有效值。回滾到 1.8.0 之前的版本前必須先執行[壓實](#压实-hotp-计数器)。

**URL 引數**:

- `id` (String): 金鑰的唯一識別符號，編碼約定與[更新金鑰](#更新密钥)相同

**請求體**:

```json
{
	"expectedNamespace": null,
	"expectedCounter": 5,
	"expectedSecret": "JBSWY3DPEHPK3PXP",
	"expectedDigits": 6,
	"expectedAlgorithm": "SHA1"
}
```

| 欄位                | 型別           | 必填 | 說明                                                                |
| ------------------- | -------------- | ---- | ------------------------------------------------------------------- |
| `expectedNamespace` | String \| null | 否   | 金鑰物件的 `hotpCounterNamespace`；金鑰沒有該欄位時傳 `null` 或省略 |
| `expectedCounter`   | Number         | 是   | 客戶端當前看到的計數器值（非負安全整數）                            |
| `expectedSecret`    | String         | 是   | Base32 金鑰                                                         |
| `expectedDigits`    | Number         | 是   | `6` 或 `8`                                                          |
| `expectedAlgorithm` | String         | 是   | `SHA1` / `SHA256` / `SHA512`                                        |

**成功響應** (200 OK):

```json
{
	"success": true,
	"message": "HOTP计数器递增成功",
	"data": {
		"secret": {
			"id": "550e8400-e29b-41d4-a716-446655440000",
			"name": "GitHub",
			"account": "user@example.com",
			"secret": "JBSWY3DPEHPK3PXP",
			"type": "HOTP",
			"digits": 6,
			"period": 30,
			"algorithm": "SHA1",
			"counter": 6
		},
		"id": "550e8400-e29b-41d4-a716-446655440000",
		"counter": 6,
		"idempotent": false
	}
}
```

**錯誤響應**:

| 狀態碼 | `message`                                    | 說明                                                                                   |
| ------ | -------------------------------------------- | -------------------------------------------------------------------------------------- |
| 400    | 欄位校驗資訊                                 | 請求體缺欄位或型別錯誤                                                                 |
| 400    | `路径中的密钥ID编码无效`                     | 路徑中的 `id` 不是合法的百分號編碼                                                     |
| 404    | 金鑰不存在                                   | `id` 不存在                                                                            |
| 409    | `只有HOTP密钥可以递增计数器`                 | 目標不是 HOTP 金鑰                                                                     |
| 409    | `HOTP生成参数已变更，请刷新后重试`           | 金鑰、位數、演算法或 namespace 與服務端不一致，`details.currentCounter` 為服務端當前值 |
| 409    | `HOTP计数器已变更，请刷新后重试`             | 計數器已被其他裝置推進，`details` 含 `expectedCounter` 與 `currentCounter`             |
| 409    | `HOTP计数器已达到安全整数上限，无法继续递增` | 計數器已是 `Number.MAX_SAFE_INTEGER`                                                   |
| 500    | `HOTP计数器递增失败`                         | sidecar 無法解密或 KV 異常。此時不會寫入任何資料                                       |

**併發說明**: Workers KV 沒有原子比較寫入。兩臺裝置在同一秒對同一金鑰發起遞增時，可能都通過快照比對並得到同一個新值。這是 HOTP 在 KV 上的固有限制，客戶端應在 409 或對帳發現不一致後重新整理列表。

---

### 壓實 HOTP 計數器

**端點**: `POST /api/secrets/counters/compact`

**認證**: ✅ 需要

**描述**: 維護介面。把所有 HOTP 金鑰的有效計數器寫回加密主文件 `secrets`，然後輪換 sidecar 紀元（KV 鍵 `hotp-counter-epoch`），使舊 sidecar 全部失效。

**什麼時候需要呼叫**: 回滾到 1.8.0 之前的版本之前。舊版本只讀主文件，不認識 sidecar；不壓實就回滾，HOTP 計數器會退回到升級 1.8.0 時的值，之後生成的驗證碼會被服務方判定為已使用。沒有 HOTP 金鑰的部署無需呼叫。正常升級、日常使用都不需要呼叫。

**請求頭**:

```http
X-Confirm-Maintenance: compact-hotp-counters
```

缺少該頭時返回 400，避免誤觸。

**成功響應** (200 OK):

```json
{
	"success": true,
	"message": "HOTP计数器压实成功",
	"data": {
		"compactedCount": 3,
		"secretCount": 12
	}
}
```

`compactedCount` 為 HOTP 金鑰數，`secretCount` 為全部金鑰數。

**注意事項**:

- 主文件寫入與紀元輪換是兩步 KV 操作，不是原子的。若返回 500，直接重試即可：輪換成功前舊 sidecar 仍然有效，不會丟計數器。
- 壓實過程中請勿在其他裝置複製 HOTP 驗證碼，否則該次遞增可能落在即將失效的舊紀元裡。
- 該操作不觸發事件備份，但會記錄資料雜湊，定時備份按正常規則處理。
- 舊紀元的 sidecar 鍵不會被刪除，只是不再被讀取。

---

### 批次新增金鑰

**端點**: `POST /api/secrets/batch`

**認證**: ✅ 需要

**描述**: 批次新增多個金鑰（用於匯入）

**請求體**:

```json
{
	"secrets": [
		{
			"name": "GitHub",
			"account": "user@example.com",
			"secret": "JBSWY3DPEHPK3PXP"
		},
		{
			"name": "Google",
			"account": "john@gmail.com",
			"secret": "ABCDEFGHIJKLMNOP"
		}
	]
}
```

**成功響應** (200 OK):

```json
{
	"success": true,
	"data": {
		"total": 2,
		"success": 2,
		"failed": 0,
		"results": [
			{
				"success": true,
				"name": "GitHub",
				"account": "user@example.com"
			},
			{
				"success": true,
				"name": "Google",
				"account": "john@gmail.com"
			}
		]
	},
	"message": "批量添加完成：成功 2 个，失败 0 个"
}
```

**部分成功響應** (200 OK):

```json
{
	"success": true,
	"data": {
		"total": 3,
		"success": 2,
		"failed": 1,
		"results": [
			{
				"success": true,
				"name": "GitHub",
				"account": "user@example.com"
			},
			{
				"success": false,
				"name": "Invalid",
				"error": "密钥格式无效"
			},
			{
				"success": true,
				"name": "Google",
				"account": "john@gmail.com"
			}
		]
	},
	"message": "批量添加完成：成功 2 个，失败 1 个"
}
```

---

### 批次匯出金鑰

**端點**: `POST /api/secrets/export`

**認證**: ✅ 需要
**描述**: 匯出標準 TXT、JSON、CSV、HTML 格式的金鑰檔案。該介面主要供網頁端批次匯出功能呼叫，也可以在攜帶認證 Cookie 的情況下直接使用。

**請求體**:

```json
{
	"format": "json",
	"filenamePrefix": "2FA-secrets",
	"metadata": {
		"source": "export"
	},
	"secrets": [
		{
			"id": "550e8400-e29b-41d4-a716-446655440000",
			"name": "GitHub",
			"account": "user@example.com",
			"secret": "JBSWY3DPEHPK3PXP",
			"type": "TOTP",
			"digits": 6,
			"period": 30,
			"algorithm": "SHA1",
			"counter": 0,
			"createdAt": "2026-04-16T00:00:00.000Z"
		}
	]
}
```

**欄位說明**:

| 欄位             | 型別   | 必填 | 說明                                        |
| ---------------- | ------ | ---- | ------------------------------------------- |
| `format`         | String | ✅   | 匯出格式，支援 `txt`、`json`、`csv`、`html` |
| `filenamePrefix` | String | ❌   | 下載檔名字首                                |
| `metadata`       | Object | ❌   | 附加後設資料，僅寫入匯出檔案內容            |
| `secrets`        | Array  | ✅   | 待匯出的金鑰陣列                            |

**成功響應** (200 OK):

返回檔案下載流，響應頭示例：

```http
Content-Type: application/json;charset=utf-8
Content-Disposition: attachment; filename="2FA-secrets-data-2026-04-17.json"
```

**錯誤響應**:

**400 Bad Request** - 引數錯誤、無效 profile、空匯出或金鑰資料無效:

```json
{
	"error": "请求验证失败",
	"message": "请提供密钥数组",
	"timestamp": "2026-04-17T10:30:00.000Z"
}
```

**413 Payload Too Large** - 請求體超過 2 MB:

```json
{
	"error": "导出请求过大",
	"message": "单次导出请求体不能超过 2 MB（当前约 2.1 MB）",
	"timestamp": "2026-04-17T10:30:00.000Z"
}
```

**429 Too Many Requests** - 觸發敏感操作限流:

```json
{
	"error": "请求过于频繁",
	"message": "您的请求次数过多，请在 60 秒后重试",
	"retryAfter": 60,
	"limit": 10,
	"remaining": 0,
	"resetAt": "2026-04-17T10:31:00.000Z",
	"algorithm": "sliding-window"
}
```

**限制說明**:

- 該介面使用敏感操作限流：`10 次 / 1 分钟`
- 單次請求體最大 `2 MB`
- HTML 匯出在金鑰數量較大時會降級為僅表格、不嵌入QR 碼的可恢復檔案

---

### 匯入格式參考

批次匯入功能在客戶端自動識別格式並解析為標準結構後呼叫 `POST /api/secrets/batch`。以下是各應用匯出檔案的格式說明。

#### otpauth:// URI（通用）

每行一個 URI，支援 TXT 檔案或直接貼上：

```
otpauth://totp/GitHub:user@example.com?secret=JBSWY3DPEHPK3PXP&issuer=GitHub&digits=6&period=30&algorithm=SHA1
otpauth://hotp/Service:account?secret=ABCDEFGH&counter=5
```

#### Google Authenticator 遷移QR 碼

掃描或貼上 `otpauth-migration://` 連結，內含 Protobuf 編碼的批次金鑰資料：

```
otpauth-migration://offline?data=CjEKCkhlbGxvId...
```

#### Aegis Authenticator（JSON）

```json
{
	"db": {
		"entries": [
			{
				"type": "totp",
				"issuer": "GitHub",
				"name": "user@example.com",
				"info": {
					"secret": "JBSWY3DPEHPK3PXP",
					"digits": 6,
					"period": 30,
					"algo": "SHA1"
				}
			}
		]
	}
}
```

#### 2FAS Authenticator（.2fas）

```json
{
	"services": [
		{
			"name": "GitHub",
			"secret": "JBSWY3DPEHPK3PXP",
			"otp": {
				"account": "user@example.com",
				"digits": 6,
				"period": 30,
				"algorithm": "SHA1",
				"tokenType": "TOTP"
			}
		}
	],
	"schemaVersion": 4
}
```

#### Bitwarden（JSON）

```json
{
	"items": [
		{
			"name": "GitHub",
			"login": {
				"username": "user@example.com",
				"totp": "otpauth://totp/GitHub:user?secret=JBSWY3DPEHPK3PXP&issuer=GitHub"
			}
		}
	]
}
```

`totp` 欄位支援完整 `otpauth://` URI 或純 Base32 金鑰。也支援 Bitwarden Authenticator 的 CSV 格式（含 `login_totp` 列）。

#### LastPass Authenticator（JSON）

```json
{
	"version": 1,
	"accounts": [
		{
			"issuerName": "GitHub",
			"userName": "user@example.com",
			"secret": "JBSWY3DPEHPK3PXP",
			"digits": 6,
			"timeStep": 30,
			"algorithm": "SHA1"
		}
	]
}
```

#### andOTP（JSON）

```json
[
	{
		"secret": "JBSWY3DPEHPK3PXP",
		"issuer": "GitHub",
		"label": "user@example.com",
		"digits": 6,
		"type": "totp",
		"algorithm": "SHA1",
		"period": 30,
		"thumbnail": "Default"
	}
]
```

#### Ente Auth（HTML）

Ente Auth 匯出為 HTML 檔案，包含如下結構的表格：

```html
<table class="otp-entry">
	<tr>
		<td>
			<p><b>GitHub</b></p>
			<p><b>user@example.com</b></p>
			<p>Type: <b>TOTP</b></p>
			<p>Secret: <b>JBSWY3DPEHPK3PXP</b></p>
			<p>Digits: <b>6</b></p>
			<p>Period: <b>30</b></p>
		</td>
	</tr>
</table>
```

#### CSV 格式

支援兩種 CSV 表頭：

```csv
服务名称,账户信息,密钥,类型,位数,周期(秒),算法
GitHub,user@example.com,JBSWY3DPEHPK3PXP,TOTP,6,30,SHA1
```

```csv
service,account,secret,type,digits,period,algorithm
GitHub,user@example.com,JBSWY3DPEHPK3PXP,TOTP,6,30,SHA1
```

#### 其他支持的格式

| 來源                 | 格式                             | 識別方式                               |
| -------------------- | -------------------------------- | -------------------------------------- |
| Proton Authenticator | JSON（含 `version` + `entries`） | `entries[].content.uri` 為 otpauth URL |
| Authenticator Pro    | JSON（含 `Authenticators` 大寫） | 欄位 `Type`: 1=HOTP, 2=TOTP            |
| FreeOTP+             | JSON（含 `tokens`）              | `secret` 可為 Base32 或位元組陣列      |
| FreeOTP              | JSON（含 `tokenOrder`）          | `secret` 為位元組陣列格式              |

---

## 時間校準 API

### 取得服務端時間

**端點**: `GET /api/time`

**認證**: ❌ 不需要

**描述**: 返回 Worker 當前的 Unix 毫秒時間，供客戶端修正 TOTP 計算時鐘。響應禁止快取，不包含金鑰或 OTP 資料。

**成功響應** (200 OK):

```json
{
	"serverTimeMs": 1786248000123
}
```

---

## OTP 生成 API

### 生成 OTP

**端點**: `GET /otp/{secret}`

**認證**: ❌ 不需要

**描述**: 公開 OTP 生成介面。預設返回 HTML 頁面；當 `format=json` 時返回 JSON。

**URL 引數**:

- `secret` (String): Base32 編碼的金鑰

**查詢引數** (可選):

- `type` (String): OTP 型別 (`totp`, `hotp`)，預設 `TOTP`
- `digits` (Number): OTP 位數，支援 `6`、`8`，預設 `6`
- `period` (Number): TOTP 時間步長（秒），支援 `30`、`60`、`120`，預設 `30`
- `algorithm` (String): 哈希算法，支持 `SHA1`、`SHA256`、`SHA512`
- `counter` (Number): HOTP 計數器（僅 `HOTP` 使用）
- `format` (String): `html` 或 `json`，預設 `html`
- `preview` (String): 顯式設為 `1` 時，TOTP JSON 響應包含後續兩個週期的驗證碼和時間資訊；HOTP 忽略此引數

**請求示例**:

```http
GET /otp/JBSWY3DPEHPK3PXP?type=totp&digits=6&period=30&format=json HTTP/1.1
Host: 2fa.example.com
```

**成功響應** (`format=json`, 200 OK):

```json
{
	"token": "123456"
}
```

**成功響應** (`format=html`, 200 OK):

- 返回可直接展示的 OTP HTML 頁面
- TOTP 頁面顯示當前、下一週期驗證碼和剩餘有效時間，並自動更新
- HOTP 頁面只顯示指定計數器的當前驗證碼，不顯示倒計時、不自動遞增計數器

**TOTP 預覽響應** (`format=json&preview=1`, 200 OK):

```json
{
	"token": "123456",
	"nextToken": "654321",
	"followingToken": "789012",
	"period": 30,
	"validUntil": 1800000030000,
	"serverTime": 1800000015000
}
```

`validUntil` 為當前驗證碼所屬週期的結束時間，`serverTime` 為驗證碼生成結束時的伺服器時間，二者均為 Unix 毫秒。三個驗證碼使用同一個時間基準生成；如果生成期間跨過週期邊界，`validUntil` 可能已經過去，客戶端應按時間判斷有效性。`nextToken` 僅在下一週期生效；`followingToken` 在再下一個週期生效，用於週期交接時補上新的下期碼，頁面不單獨顯示第三個驗證碼。

不帶 `preview=1` 的 JSON 請求，以及所有 HOTP JSON 請求，仍只返回 `{ "token": "…" }`。OTP JSON 響應使用 `Cache-Control: no-store`。

**錯誤響應**:

**400 Bad Request** - 金鑰無效:

```json
{
	"error": "OTP生成失败",
	"message": "密钥格式无效，必须是有效的 Base32 格式",
	"timestamp": "2025-10-24T10:30:00.000Z"
}
```

---

## 備份管理 API

### 手動觸發備份

**端點**: `POST /api/backup`

**認證**: ✅ 需要

**描述**: 立即觸發一次備份。生成的備份副檔名會跟隨「預設匯出格式」設定（`txt` / `json` / `csv` / `html`）。

儲存到 KV 和遠端儲存的 CSV 備份始終使用正體中文表頭，不隨介面語言變化，與自動備份、定時備份一致；匯入時仍可辨識舊版的簡體表頭。HTML 備份的頁面文案跟隨請求語言，恢復時讀取其中內嵌的資料。下載匯出介面仍按請求語言生成表頭。

**成功響應** (200 OK):

```json
{
	"success": true,
	"message": "备份完成，共备份 15 个密钥",
	"backupKey": "backup_2026-04-17_06-05-18-599-us85.txt",
	"count": 15,
	"timestamp": "2026-04-17T06:05:18.599Z",
	"encrypted": true,
	"format": "txt"
}
```

---

### 取得備份列表

**端點**: `GET /api/backup`

**認證**: ✅ 需要

**描述**: 取得所有可用備份的列表

**成功響應** (200 OK):

```json
{
	"success": true,
	"backups": [
		{
			"key": "backup_2026-04-17_06-05-18-599-us85.txt",
			"created": "2026-04-17T06:05:18.599Z",
			"count": 15,
			"encrypted": true,
			"format": "txt",
			"partial": false,
			"skippedInvalidCount": 0,
			"size": 2048
		},
		{
			"key": "backup_2026-04-17_06-05-18-552-n8b1.html",
			"created": "2026-04-17T06:05:18.552Z",
			"count": 15,
			"encrypted": true,
			"format": "html",
			"partial": false,
			"skippedInvalidCount": 0,
			"size": 8192
		}
	],
	"count": 2,
	"pagination": {
		"limit": 50,
		"hasMore": false,
		"cursor": null,
		"loadedAll": false
	}
}
```

---

### 匯出備份

**端點**: `GET /api/backup/export/{backupKey}?format={format}`

**認證**: ✅ 需要

**描述**: 將指定備份匯出為目標格式檔案。支援 `txt`、`json`、`csv`、`html` 四種格式。

**URL 引數**:

- `backupKey` (String): 備份檔名（如 `backup_2026-04-17_06-05-18-599-us85.txt`）
- `format` (String，可選): 匯出格式，預設 `txt`

**成功響應** (200 OK): 返回下載檔案，響應頭示例：

```http
Content-Type: text/plain;charset=utf-8
Content-Disposition: attachment; filename="2FA-backup-2026-04-17.txt"
```

**錯誤響應**:

**404 Not Found** - 備份不存在:

```json
{
	"error": "备份不存在",
	"message": "找不到指定的备份",
	"timestamp": "2025-10-24T10:30:00.000Z"
}
```

**400 Bad Request** - 備份已加密但無金鑰:

```json
{
	"error": "无法导出",
	"message": "备份文件已加密，但未配置 ENCRYPTION_KEY。如需访问加密备份，请先配置正确的加密密钥。",
	"timestamp": "2025-10-24T10:30:00.000Z"
}
```

**400 Bad Request** - 備份不完整：建立備份時已跳過條目，或含結構損壞的條目，判定規則見下方「恢復備份」的條目校驗。OTP 引數不受支援的條目會原樣匯出，不會導致 400。`message` 是彙總；`warnings` 只含逐條原因，僅在解析時有條目被跳過才出現，見「恢復備份」的警告欄位:

```json
{
	"error": "备份不完整",
	"message": "该备份在创建或解析时已跳过 1 条无效密钥，无法保证数据完整，已阻止导出",
	"timestamp": "2025-10-24T10:30:00.000Z"
}
```

---

### 恢復備份

**端點**: `POST /api/backup/restore`

**認證**: ✅ 需要

**描述**: 從指定備份恢復資料（會覆蓋當前資料）

**條目校驗**: 解析備份時逐條檢查，規則與網頁端 `isUsableSecretRecord()` 一致。KV 中的備份（包括匯出備份和備份列表）與上傳的檔案（明文或 `v1:` 加密）規則相同。加密檔案只有用本實例的 `ENCRYPTION_KEY` 解密成功才會讀取條目；無法解密時返回 500「解密失敗」，不會恢復任何資料。

- **預設值**: 位數、週期為 0、空串、`null` 或缺失時按 6 和 30 處理；型別預設為 TOTP，演算法預設為 SHA1（不區分大小寫和連字元，`sha-256` 儲存為 `SHA256`）。恢復時寫入這些預設值，各備份格式結果一致。
- **結構檢查**: 金鑰必須是有效的 Base32，且去掉末尾 `=` 後至少 2 個字元；名稱不能為空；`account` 必須是字串。不合格的條目被跳過，計入 `skippedInvalidCount`。
- **OTP 引數檢查**: 型別只能是 TOTP 或 HOTP，位數只能是 6 或 8，演算法只能是 SHA1、SHA256 或 SHA512，TOTP 週期須為正整數，HOTP 計數器須為非負安全整數。名稱長度和非標準週期（例如 45 秒）不受限制；不適用於該型別的欄位（TOTP 的計數器、HOTP 的週期）不檢查。不符合的條目**原樣保留並恢復**，不計入 `skippedInvalidCount`，也不會讓備份變為不完整；網頁端會逐條隱藏這些記錄並提示。預覽用 `data.unsupportedCount` 和 `data.unsupportedWarnings` 列出它們，恢復成功的響應帶 `unsupportedCount`。

只要有條目被跳過（包括建立備份時已跳過的），預覽會返回 `partial: true`，恢復與匯出返回 400「備份不完整」，不會覆蓋當前資料。

**警告字段**:

| 響應                         | 欄位                       | 內容                                                                                       |
| ---------------------------- | -------------------------- | ------------------------------------------------------------------------------------------ |
| 預覽                         | `data.warnings`            | 有條目被跳過時，第 1 項是彙總，其後是解析時被跳過條目的逐條原因；沒有跳過時為 `[]`         |
| 預覽                         | `data.unsupportedCount`    | 引數不受支援但已保留的條目數，沒有時為 `0`                                                 |
| 預覽                         | `data.unsupportedWarnings` | 這些條目的逐條原因，不含彙總；沒有時為 `[]`                                                |
| 恢復成功                     | `unsupportedCount`         | 同預覽的 `data.unsupportedCount`                                                           |
| 恢復、匯出 400「備份不完整」 | `message`                  | 彙總，帶跳過條數                                                                           |
| 恢復、匯出 400「備份不完整」 | `warnings`                 | 只含逐條原因，不含彙總。僅在解析時有條目被跳過才出現；只在建立備份時跳過過條目則省略該欄位 |

- 逐條原因的格式為「第 N 條（服務名）：原因」，同一條目有多個原因時用「；」連線，英文為 `Entry N (name): reason; reason`。服務名為空的條目顯示為「未命名」（英文 `Untitled`）。條目按在備份中出現的順序從 1 編號。
- 每個列表最多 10 行。超過 10 條時列出前 9 條，第 10 行為「另有 N 條」（英文 `N more entries`）。
- 彙總和原因都按請求語言返回。

**ID**: 字串 ID 原樣保留，舊的數字 ID 儲存為對應的字串（例如 `7` 儲存為 `"7"`）。只有缺失、含不安全字元（空白、引號、`<`、`>`、`&`、反斜槓）或重複的 ID 會被替換為新 UUID，重複按字串比較。

**請求體**:

KV 備份恢復:

```json
{
	"backupKey": "backup_2026-04-17_06-05-18-599-us85.txt",
	"preview": false
}
```

- `backupKey`: KV 中的備份檔名
- `preview`: `true` 時僅返回預覽，不執行恢復

上傳備份檔案恢復（適用於從 WebDAV/S3/OneDrive/Google Drive 下載的遠端備份）:

```json
{
	"backupFileName": "backup_2026-04-17_06-05-18-599-us85.txt",
	"backupContent": "v1:base64iv:base64ciphertext",
	"preview": true
}
```

- `backupFileName`: 上傳檔名，必須為 `backup_*.(txt|json|csv|html)`
- `backupContent`: 上傳檔案原始文本內容，可為明文備份或 `v1:` 加密備份
- `preview`: `true` 時僅返回預覽，不執行恢復

**成功響應** (200 OK):

```json
{
	"success": true,
	"message": "恢复备份成功，共恢复 15 个密钥",
	"backupKey": "backup_2026-04-17_06-05-18-599-us85.txt",
	"count": 15,
	"timestamp": "2026-04-17T06:05:18.599Z",
	"sourceEncrypted": true,
	"format": "txt",
	"source": "kv",
	"unsupportedCount": 1
}
```

**預覽響應** (`preview: true`):

```json
{
	"success": true,
	"data": {
		"message": "备份预览获取成功",
		"backupKey": "backup_2026-04-17_06-05-18-599-us85.txt",
		"count": 15,
		"timestamp": "2026-04-17T06:05:18.599Z",
		"encrypted": true,
		"format": "txt",
		"source": "kv",
		"partial": false,
		"skippedInvalidCount": 0,
		"warnings": [],
		"unsupportedCount": 1,
		"unsupportedWarnings": ["第 2 条（GitHub）：验证码位数仅支持6位或8位"],
		"secrets": []
	}
}
```

有條目被跳過時，預覽仍返回 200，`partial` 為 `true`，`data.warnings` 以彙總開頭:

```json
{
	"partial": true,
	"skippedInvalidCount": 1,
	"warnings": ["该备份在创建或解析时已跳过 1 条无效密钥，无法保证数据完整，已阻止恢复或导出", "第 3 条（Short）：缺少有效密钥"]
}
```

**錯誤響應**:

**404 Not Found** - 備份不存在:

```json
{
	"error": "备份不存在",
	"message": "找不到指定的备份",
	"timestamp": "2025-10-24T10:30:00.000Z"
}
```

**400 Bad Request** - 備份已加密但無金鑰:

```json
{
	"error": "无法恢复",
	"message": "备份文件已加密，但未配置 ENCRYPTION_KEY。如需恢复加密备份，请先配置正确的加密密钥。",
	"timestamp": "2025-10-24T10:30:00.000Z"
}
```

**400 Bad Request** - 備份不完整（例如第 3 條的金鑰去掉填充後只剩 1 個字元）。`message` 是彙總，`warnings` 只含逐條原因；預覽時同樣的逐條原因出現在 `data.warnings[0]` 之後:

```json
{
	"error": "备份不完整",
	"message": "该备份在创建或解析时已跳过 1 条无效密钥，无法保证数据完整，已阻止恢复",
	"warnings": ["第 3 条（Short）：缺少有效密钥"],
	"timestamp": "2025-10-24T10:30:00.000Z"
}
```

---

## WebDAV 與 S3 同步 API

兩類服務均支援多個備份目標，所有端點都需要認證。配置儲存在 KV；配置了 `ENCRYPTION_KEY` 時加密儲存，否則儲存響應會返回 `encrypted: false` 和 `warning`。

### 取得 WebDAV 或 S3 目標列表

**端點**: `GET /api/webdav/config` 或 `GET /api/s3/config`

**WebDAV 成功響應** (200 OK):

```json
{
	"destinations": [
		{
			"id": "550e8400-e29b-41d4-a716-446655440000",
			"name": "WebDAV 备份",
			"enabled": true,
			"config": {
				"url": "https://dav.example.com",
				"username": "backup-user",
				"password": "",
				"hasPassword": true,
				"path": "/2FA-Backups"
			},
			"status": { "lastSuccess": null, "lastError": null },
			"createdAt": "2026-09-16T00:00:00.000Z"
		}
	],
	"count": 1,
	"maxAllowed": 5
}
```

S3 返回相同的外層結構，各目標的 `config` 為：

```json
{
	"endpoint": "https://s3.example.com",
	"bucket": "2fa-backups",
	"region": "auto",
	"accessKeyId": "example-access-key",
	"secretAccessKey": "",
	"hasSecretKey": true,
	"prefix": "2fa/"
}
```

密碼和 Secret Access Key 不會返回明文，客戶端通過 `hasPassword` / `hasSecretKey` 判斷是否已儲存。`status` 為最近備份推送結果；`maxAllowed: 5` 用於介面提示，當前 WebDAV/S3 儲存 API 未強制校驗目標數量上限。

### 儲存 WebDAV 目標

**端點**: `POST /api/webdav/config`

**請求體**:

```json
{
	"name": "WebDAV 备份",
	"url": "https://dav.example.com",
	"username": "backup-user",
	"password": "example-app-password",
	"path": "/2FA-Backups"
}
```

- 新增時省略 `id`；更新時附加目標 `id`，仍需提交 `name`、`url`、`username`。
- `name` 最多 30 個字元，`url` 必須使用 HTTPS。
- 首次儲存必須提供 `password`；更新時省略或傳空字串會保留已儲存的密碼。
- `path` 預設 `/`，儲存時規範化為以 `/` 開頭的目錄路徑。

**成功響應** (200 OK，已配置加密金鑰的示例):

```json
{
	"success": true,
	"message": "WebDAV 配置已保存",
	"id": "550e8400-e29b-41d4-a716-446655440000",
	"encrypted": true
}
```

### 儲存 S3 目標

**端點**: `POST /api/s3/config`

**請求體**:

```json
{
	"name": "S3 备份",
	"endpoint": "https://s3.example.com",
	"bucket": "2fa-backups",
	"region": "auto",
	"accessKeyId": "example-access-key",
	"secretAccessKey": "example-secret-key",
	"prefix": "2fa/"
}
```

- 新增時省略 `id`；更新時附加目標 `id`，仍需提交 `name`、`endpoint`、`bucket`、`accessKeyId`。
- `name` 最多 30 個字元，`endpoint` 必須使用 HTTPS。
- 首次儲存必須提供 `secretAccessKey`；更新時省略或傳空字串會保留已儲存的金鑰。
- `region` 預設 `auto`；`prefix` 預設空字串，非空字首會規範化為無前導 `/`、以 `/` 結尾的路徑。
- 成功響應結構與 WebDAV 相同，`message` 為 `S3 配置已保存`。

兩類服務的新增目標預設啟用；更新配置保留原有啟用狀態。儲存介面不執行連線測試。

### 測試 WebDAV 或 S3 連線

**端點**: `POST /api/webdav/test` 或 `POST /api/s3/test`

請求體與對應儲存介面相同，必填配置欄位也相同。可以攜帶 `id` 並將密碼或 Secret Access Key 留空，以使用該目標已儲存的憑證；僅提交 `id` 不足以完成測試。測試不會儲存配置，但會向遠端寫入測試檔案，當前實現不會自動刪除該檔案。

**WebDAV 成功響應** (200 OK):

```json
{
	"success": true,
	"message": "连接成功，已验证写入权限（测试文件：.2fa-webdav-test.txt）",
	"method": "PROPFIND"
}
```

`method` 為實際連線探測成功的方法。S3 成功響應沒有 `method` 欄位，`message` 中的測試檔案為 `<prefix>.2fa-s3-test.txt`。連線或寫入測試失敗返回 400，例如：

```json
{
	"success": false,
	"message": "写入测试失败：没有写入权限，请检查 Access Key 权限"
}
```

### 切換 WebDAV 或 S3 啟用狀態

**端點**: `POST /api/webdav/toggle` 或 `POST /api/s3/toggle`

**請求體**:

```json
{
	"id": "550e8400-e29b-41d4-a716-446655440000",
	"enabled": false
}
```

**成功響應** (200 OK):

```json
{
	"success": true,
	"message": "已禁用"
}
```

`enabled` 必須為布林值；傳 `true` 時成功訊息為 `已启用`。目標不存在時返回 404。

### 刪除 WebDAV 或 S3 目標

**端點**: `DELETE /api/webdav/config?id={id}` 或 `DELETE /api/s3/config?id={id}`

通過查詢引數指定目標，不需要請求體。成功返回 200，例如：

```json
{
	"success": true,
	"message": "WebDAV 配置已删除"
}
```

S3 的成功訊息為 `S3 配置已删除`。缺少 `id` 返回 400，目標不存在返回 404。儲存、刪除、測試、切換介面均使用 `sensitive` 限流（10 次 / 分鐘），四個介面共用一個 S3 計數，見 [Rate Limiting](#rate-limiting)。

---

## 雲盤同步 API

OneDrive 和 Google Drive 使用同一套目標管理模型:

- 目標配置儲存到 KV，可選使用 `ENCRYPTION_KEY` 加密
- OAuth 授權成功後會立即執行一次自動連線測試
- 新目標授權成功後預設保持關閉狀態，需要使用者手動啟用
- 已啟用的目標重新授權後，會保留原有啟用狀態
- 遠端自動備份寫入的副檔名跟隨「預設匯出格式」設定

### 目標配置欄位

```json
{
	"id": "uuid",
	"name": "工作盘",
	"folderPath": "/2FA-Backups"
}
```

欄位說明:

- `id`: 目標 ID；更新或刪除現有目標時使用
- `name`: 目標名稱，最多 30 個字元
- `folderPath`: 遠端備份目錄，預設為 `/2FA-Backups`

### OneDrive API

| 端點                           | 方法   | 認證 | 描述                                                              |
| ------------------------------ | ------ | ---- | ----------------------------------------------------------------- |
| `/api/onedrive/config`         | GET    | ✅   | 取得 OneDrive 目標列表、授權狀態和最近推送結果                    |
| `/api/onedrive/config`         | POST   | ✅   | 新增或更新 OneDrive 目標                                          |
| `/api/onedrive/config?id={id}` | DELETE | ✅   | 刪除指定 OneDrive 目標                                            |
| `/api/onedrive/toggle`         | POST   | ✅   | 啟用或停用指定 OneDrive 目標                                      |
| `/api/onedrive/oauth/start`    | POST   | ✅   | 生成授權連結並啟動 OAuth                                          |
| `/api/onedrive/oauth/callback` | GET    | ❌   | Microsoft 回撥地址，返回彈窗 HTML 並通過 `postMessage` 通知主視窗 |

### Google Drive API

| 端點                         | 方法   | 認證 | 描述                                                           |
| ---------------------------- | ------ | ---- | -------------------------------------------------------------- |
| `/api/gdrive/config`         | GET    | ✅   | 取得 Google Drive 目標列表、授權狀態和最近推送結果             |
| `/api/gdrive/config`         | POST   | ✅   | 新增或更新 Google Drive 目標                                   |
| `/api/gdrive/config?id={id}` | DELETE | ✅   | 刪除指定 Google Drive 目標                                     |
| `/api/gdrive/toggle`         | POST   | ✅   | 啟用或停用指定 Google Drive 目標                               |
| `/api/gdrive/oauth/start`    | POST   | ✅   | 生成授權連結並啟動 OAuth                                       |
| `/api/gdrive/oauth/callback` | GET    | ❌   | Google 回撥地址，返回彈窗 HTML 並通過 `postMessage` 通知主視窗 |

### 儲存目標

**端點**: `POST /api/onedrive/config` 或 `POST /api/gdrive/config`

**請求體**:

```json
{
	"name": "工作盘",
	"folderPath": "/2FA-Backups"
}
```

**成功響應** (200 OK):

```json
{
	"success": true,
	"id": "550e8400-e29b-41d4-a716-446655440000",
	"message": "配置已保存",
	"encrypted": true,
	"warning": null
}
```

### 切換啟用狀態

**端點**: `POST /api/onedrive/toggle` 或 `POST /api/gdrive/toggle`

**請求體**:

```json
{
	"id": "550e8400-e29b-41d4-a716-446655440000",
	"enabled": true
}
```

說明:

- 未授權目標不能直接啟用
- 授權成功但連線測試失敗時，目標會保持停用

### 啟動 OAuth

**端點**: `POST /api/onedrive/oauth/start` 或 `POST /api/gdrive/oauth/start`

**請求體**:

```json
{
	"id": "550e8400-e29b-41d4-a716-446655440000"
}
```

**成功響應** (200 OK):

```json
{
	"success": true,
	"authorizeUrl": "https://provider.example.com/oauth/authorize?...",
	"callbackOrigin": "https://your-app.example.com"
}
```

### OAuth 回撥

**端點**: `GET /api/onedrive/oauth/callback` 或 `GET /api/gdrive/oauth/callback`

**認證**: ❌ 不需要

**描述**:

- 這是 OAuth 平臺回跳用的公開端點
- 它會消費一次性 `state`，儲存授權結果，並返回一個彈窗頁面
- 彈窗頁面會向主視窗傳送 `cloudBackupAuthComplete` 訊息，然後嘗試自動關閉

---

## 首次設定與系統設定 API

### 首次設定

**端點**: `POST /api/setup`

**認證**: ❌ 不需要

**描述**: 初始化管理員密碼，並在成功後自動登入。

**請求體**:

```json
{
	"password": "Str0ng-Pass!",
	"confirmPassword": "Str0ng-Pass!"
}
```

**欄位說明**:

- `password`: 新管理員密碼
- `confirmPassword`: 確認密碼，必須與 `password` 完全一致
- `language`: 可選，初始化時儲存的語言偏好，支援 `auto`、`zh-CN`、`zh-TW`、`en`；`auto` 表示跟隨瀏覽器語言

**密碼規則**:

- 長度至少 8 位
- 至少包含 1 個大寫字母
- 至少包含 1 個小寫字母
- 至少包含 1 個數字
- 至少包含 1 個特殊字元

**成功響應** (200 OK):

```json
{
	"success": true,
	"message": "密码设置成功，已自动登录",
	"expiresAt": "2026-05-17T10:30:00.000Z",
	"expiresIn": "30天"
}
```

**響應頭**:

```http
Set-Cookie: auth_token=<JWT_TOKEN>; HttpOnly; Secure; SameSite=Strict; Max-Age=2592000; Path=/
```

**錯誤響應**:

**400 Bad Request** - 引數缺失、兩次密碼不一致或密碼強度不足:

```json
{
	"error": "ValidationError",
	"message": "两次输入的密码不一致",
	"statusCode": 400,
	"details": {
		"issue": "password_mismatch"
	},
	"timestamp": "2026-04-17T10:30:00.000Z"
}
```

**409 Conflict** - 已完成首次設定:

```json
{
	"error": "ConflictError",
	"message": "密码已设置，无法重复设置。如需修改密码，请联系管理员。",
	"statusCode": 409,
	"details": {
		"operation": "first_time_setup",
		"alreadyCompleted": true
	},
	"timestamp": "2026-04-17T10:30:00.000Z"
}
```

**500 Internal Server Error** - KV 未繫結或服務端配置異常:

```json
{
	"error": "设置失败",
	"message": "KV 存储未绑定，请在 Cloudflare Dashboard 或 wrangler.toml 中配置 SECRETS_KV 命名空间后重试",
	"timestamp": "2026-04-17T10:30:00.000Z"
}
```

---

### 修改密碼

**端點**: `POST /api/change-password`

**認證**: ✅ 需要

**描述**: 校驗當前密碼後更新管理員密碼。修改成功後，舊 JWT 會因簽名金鑰變化而失效，客戶端應重新登入。

**請求體**:

```json
{
	"currentPassword": "Old-Pass1!",
	"newPassword": "New-Pass2!",
	"confirmPassword": "New-Pass2!"
}
```

**成功響應** (200 OK):

```json
{
	"success": true,
	"message": "密码修改成功，请重新登录"
}
```

**錯誤響應**:

**400 Bad Request** - 引數缺失、兩次新密碼不一致或新密碼強度不足:

```json
{
	"error": "ValidationError",
	"message": "请提供当前密码、新密码和确认密码",
	"statusCode": 400,
	"details": {
		"missing": ["confirmPassword"]
	},
	"timestamp": "2026-04-17T10:30:00.000Z"
}
```

**401 Unauthorized** - 當前密碼錯誤:

```json
{
	"error": "AuthenticationError",
	"message": "密码错误",
	"statusCode": 401,
	"details": {
		"operation": "change_password"
	},
	"timestamp": "2026-04-17T10:30:00.000Z"
}
```

**500 Internal Server Error** - 服務端未配置 KV 或尚未完成首次設定:

```json
{
	"error": "ConfigurationError",
	"message": "未设置密码，请先完成首次设置",
	"statusCode": 500,
	"details": {
		"setupRequired": true
	},
	"timestamp": "2026-04-17T10:30:00.000Z"
}
```

---

### 取得系統設定

**端點**: `GET /api/settings`

**認證**: ✅ 需要

**描述**: 取得當前系統設定。若設定不存在或已損壞，服務端會自動回退到預設值；尚未設定的語言偏好不返回 `language` 欄位，以保留客戶端已有的語言選擇。

**成功響應** (200 OK):

```json
{
	"jwtExpiryDays": 30,
	"maxBackups": 100,
	"defaultExportFormat": "json"
}
```

**欄位說明**:

- `jwtExpiryDays`: JWT 登入有效期，範圍 `1~365`
- `maxBackups`: 自動備份保留數量，範圍 `0~1000`；`0` 表示不限制
- `defaultExportFormat`: 預設匯出格式，支援 `txt`、`json`、`csv`、`html`
- `language`: 已儲存的語言偏好，支援 `auto`、`zh-CN`、`zh-TW`、`en`。欄位缺失表示尚未設定，與明確儲存的 `auto` 不同

**錯誤響應**:

**500 Internal Server Error** - 讀取設定失敗:

```json
{
	"error": "获取设置失败",
	"message": "读取设置时发生错误",
	"timestamp": "2026-04-17T10:30:00.000Z"
}
```

---

### 儲存系統設定

**端點**: `POST /api/settings`

**認證**: ✅ 需要

**描述**: 儲存系統設定。請求體支援部分更新，未提供的欄位保持原值不變。

**請求體**:

```json
{
	"jwtExpiryDays": 30,
	"maxBackups": 100,
	"defaultExportFormat": "html"
}
```

**說明**:

- 可只提交任意一個欄位進行區域性更新
- `defaultExportFormat` 不僅影響匯出按鈕預設選項，也會影響新建立備份檔案和遠端自動備份的副檔名
- `language` 支援 `auto`、`zh-CN`、`zh-TW`、`en`；儲存其他欄位不會將尚未設定的語言變為 `auto`

**成功響應** (200 OK):

```json
{
	"success": true,
	"message": "设置已保存",
	"settings": {
		"jwtExpiryDays": 30,
		"maxBackups": 100,
		"defaultExportFormat": "html"
	}
}
```

**錯誤響應**:

**400 Bad Request** - 字段值非法:

```json
{
	"error": "ValidationError",
	"message": "默认导出格式仅支持：txt, json, csv, html",
	"statusCode": 400,
	"details": {
		"field": "defaultExportFormat",
		"value": "xml"
	},
	"timestamp": "2026-04-17T10:30:00.000Z"
}
```

**429 Too Many Requests** - 寫入過於頻繁:

```json
{
	"error": "请求过于频繁",
	"message": "您的请求过于频繁，请稍后再试",
	"retryAfter": 30,
	"timestamp": "2026-04-17T10:30:00.000Z"
}
```

**500 Internal Server Error** - 儲存設定失敗:

```json
{
	"error": "保存设置失败",
	"message": "保存设置时发生错误",
	"timestamp": "2026-04-17T10:30:00.000Z"
}
```

---

## 認證 API

### 登入

見 [取得認證 Token](#获取认证-token)

### Token 刷新

見 [Token 重新整理](#token-刷新)

### 退出登入

清除當前會話的 HttpOnly 認證 Cookie。該端點無需認證（即使 Cookie 已失效仍可呼叫），但內建 CSRF 防護與限流。

**端點**: `POST /api/logout`

**鑑權**: 不需要 `auth_token` Cookie，但要求請求來自同源頁面

**必需請求頭**:

| 頭部                       | 值                                   | 用途                                      |
| -------------------------- | ------------------------------------ | ----------------------------------------- |
| `X-Requested-With`         | `XMLHttpRequest`                     | CSRF 防護：跨站表單無法新增自定義頭       |
| `Origin`（若存在）         | 同當前 Worker 主機                   | 與 `getAllowedOrigin` 計算結果一致        |
| `Sec-Fetch-Site`（若存在） | `same-origin` / `same-site` / `none` | 現代瀏覽器自動附帶；`cross-site` 會被拒絕 |

**請求體**: 無

**成功響應** (200 OK):

```json
{
	"success": true,
	"message": "已退出登录"
}
```

響應同時附帶：

```http
Set-Cookie: auth_token=; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/; HttpOnly; SameSite=Strict; Secure
Cache-Control: no-store
```

**失敗響應**:

| 狀態碼 | 觸發條件                                                                      | 錯誤標題     |
| ------ | ----------------------------------------------------------------------------- | ------------ |
| 403    | 缺少 `X-Requested-With` / `Origin` 與本站不一致 / `Sec-Fetch-Site=cross-site` | 請求被拒絕   |
| 429    | 1 分鐘內對同一 IP 呼叫超過 10 次（`sensitive` 預設）                          | 請求過於頻繁 |

**前端使用要點**: 即使後端返回非 200，前端仍應清理本地狀態（金鑰列表、OTP 定時器、`localStorage` 快取）並跳轉登入頁。HttpOnly Cookie 最終會隨 `SameSite=Strict` 失效或瀏覽器關閉而消失。

---

## 錯誤程式碼

### HTTP 狀態碼

| 狀態碼  | 說明                  | 場景                   |
| ------- | --------------------- | ---------------------- |
| **200** | OK                    | 請求成功               |
| **201** | Created               | 資源建立成功           |
| **400** | Bad Request           | 請求引數錯誤或驗證失敗 |
| **401** | Unauthorized          | 未授權或 Token 無效    |
| **404** | Not Found             | 資源不存在             |
| **409** | Conflict              | 資源衝突（如重複新增） |
| **429** | Too Many Requests     | 超過限流限制           |
| **500** | Internal Server Error | 伺服器內部錯誤         |
| **503** | Service Unavailable   | 儲存服務暫時不可用     |

讀寫金鑰的請求由 Durable Object `SECRETS_STORE` 依次處理（見 [部署指南：儲存繫結](DEPLOYMENT.md#存储绑定)）。修改請求無法送達它時返回 503，`error` 為 `存储服务暂时不可用`，`message` 為 `无法确认本次修改是否已保存，请刷新后重试`：修改可能已經儲存，重試前先重新整理列表確認。讀取請求在這種情況下改為直接讀取 KV，可能暫時看到稍舊的列表。

### 錯誤響應格式

所有錯誤響應都遵循統一格式：

```json
{
	"error": "错误标题",
	"message": "详细错误信息",
	"timestamp": "2025-10-24T10:30:00.000Z"
}
```

### 常見錯誤示例

#### 1. 認證失敗 (401)

```json
{
	"error": "认证失败",
	"message": "访问令牌无效或已过期",
	"timestamp": "2025-10-24T10:30:00.000Z"
}
```

#### 2. 引數驗證失敗 (400)

```json
{
	"error": "参数错误",
	"message": "密钥格式无效，必须是有效的 Base32 格式",
	"timestamp": "2025-10-24T10:30:00.000Z"
}
```

#### 3. 資源不存在 (404)

```json
{
	"error": "密钥不存在",
	"message": "找不到指定的密钥",
	"timestamp": "2025-10-24T10:30:00.000Z"
}
```

#### 4. 資源衝突 (409)

```json
{
	"error": "密钥已存在",
	"message": "相同服务名称和账户的密钥已存在",
	"timestamp": "2025-10-24T10:30:00.000Z"
}
```

#### 5. 超過限流 (429)

```json
{
	"error": "请求过于频繁",
	"message": "您的请求次数过多，请在 30 秒后重试",
	"retryAfter": 30,
	"limit": 10,
	"remaining": 0,
	"resetAt": "2026-01-01T00:00:30.000Z",
	"algorithm": "sliding-window"
}
```

#### 6. 伺服器錯誤 (500)

```json
{
	"error": "服务器错误",
	"message": "请求处理失败，请稍后重试",
	"errorId": "err_1729765800_abc123",
	"timestamp": "2025-10-24T10:30:00.000Z"
}
```

---

## Rate Limiting

### 限流策略

當前由各處理函式顯式呼叫限流，並未在路由入口統一限流。實際呼叫的規則如下：

| 操作                                                       | 限流規則 | 視窗時間 | 預設名稱    |
| ---------------------------------------------------------- | -------- | -------- | ----------- |
| 登入、首次設定                                             | 5 次     | 1 分鐘   | `login`     |
| 退出登入、修改密碼、儲存系統設定                           | 10 次    | 1 分鐘   | `sensitive` |
| 刪除金鑰、手動觸發備份                                     | 10 次    | 1 分鐘   | `sensitive` |
| WebDAV/S3 儲存、刪除、連線測試、切換啟用狀態               | 10 次    | 1 分鐘   | `sensitive` |
| OneDrive/Google Drive 儲存、刪除、切換啟用狀態、啟動 OAuth | 10 次    | 1 分鐘   | `sensitive` |
| 批次新增金鑰 (`POST /api/secrets/batch`)                   | 20 次    | 5 分鐘   | `bulk`      |
| 批次匯出金鑰 (`POST /api/secrets/export`)                  | 10 次    | 1 分鐘   | `sensitive` |

每類操作用 `scopedRateLimitKey(操作名, IP)` 生成自己的鍵（如 `login:<IP>`、`settings:<IP>`、`export:<IP>`），記錄在 `ratelimit:v2:<键>`，因此一類操作不會用掉另一類的配額，例如連續刪除帳戶不會擋住登入。同一類的多個介面共用一個計數：WebDAV 的儲存、刪除、連線測試、切換啟用狀態共用 `webdav:<IP>`，S3、OneDrive、Google Drive 同理。

金鑰讀取/新增/更新、HOTP 計數器操作、備份列表/匯出/恢復、系統設定和雲盤配置讀取、時間校準、Token 重新整理、OAuth 回撥、Favicon 代理以及公開 OTP 生成，當前沒有顯式應用限流。`api`（30 次 / 分鐘）和 `global`（100 次 / 分鐘）雖然定義在預設中，但當前路由未使用這些預設。

### 限流響應頭

登入和首次設定的成功響應包含以下三個響應頭。由限流器生成的 429 響應還包含 `Retry-After` 和 `X-RateLimit-Algorithm`；其他響應不保證攜帶限流頭。

```http
X-RateLimit-Limit: 5
X-RateLimit-Remaining: 4
X-RateLimit-Reset: 1767225630000
```

| Header                  | 說明                                                             |
| ----------------------- | ---------------------------------------------------------------- |
| `X-RateLimit-Limit`     | 視窗時間內的最大請求數                                           |
| `X-RateLimit-Remaining` | 視窗時間內剩餘請求數                                             |
| `X-RateLimit-Reset`     | 最早一條記錄離開當前視窗的時間（Unix 毫秒時間戳）                |
| `X-RateLimit-Algorithm` | 使用的演算法，當前為 `sliding-window`；在限流器的 429 響應中返回 |
| `Retry-After`           | 建議等待的秒數；在限流器的 429 響應中返回                        |

### 超過限流

當超過限流限制時，API 返回 429 狀態碼：

```http
HTTP/1.1 429 Too Many Requests
Content-Type: application/json
Retry-After: 30
X-RateLimit-Limit: 10
X-RateLimit-Remaining: 0
X-RateLimit-Reset: 1767225630000
X-RateLimit-Algorithm: sliding-window
```

```json
{
	"error": "请求过于频繁",
	"message": "您的请求次数过多，请在 30 秒后重试",
	"retryAfter": 30,
	"limit": 10,
	"remaining": 0,
	"resetAt": "2026-01-01T00:00:30.000Z",
	"algorithm": "sliding-window"
}
```

### 限流算法

使用**滑動視窗 (Sliding Window)** 演算法：

```
时间轴: ───────────────────────────→
         [最近 60 秒滑动窗口]
                ↑ 当前请求时间

统计范围: 仅计算当前时刻向前回溯 windowSeconds 内的请求
放行条件: 窗口内请求数 < maxAttempts
窗口移动: 每次请求到来时重新计算，而不是等待整分钟重置
```

**演算法特點**:

- ✅ 相比固定視窗，更平滑地限制突發流量
- ✅ 降低視窗邊界瞬時雙倍突發的問題
- ✅ 當前實現基於 Cloudflare KV 持久化限流狀態
- ✅ 所有預設均統一使用 `sliding-window`

**實現說明**:

- 基於 Cloudflare KV 儲存限流狀態
- 客戶端 IP 優先取 `CF-Connecting-IP`，其次為 `X-Real-IP`、`X-Forwarded-For` 的首項；缺失時使用 `unknown`。限流鍵為 `操作名:IP`，每類操作單獨計數
- KV 自動過期機制確保視窗狀態自動清理
- 限流檢查失敗時採用 "fail open" 策略（允許請求通過，不影響正常使用者）

---

## 示例程式碼

### JavaScript / Fetch API

#### 登入並取得金鑰

```javascript
// 1. 登录
const loginResponse = await fetch('https://2fa.example.com/api/login', {
	method: 'POST',
	headers: {
		'Content-Type': 'application/json',
	},
	body: JSON.stringify({
		credential: 'YOUR_PASSWORD',
	}),
	credentials: 'include', // 重要：携带 Cookie
});

if (loginResponse.ok) {
	console.log('登录成功');

	// 2. 获取密钥列表（Cookie 自动携带）
	const secretsResponse = await fetch('https://2fa.example.com/api/secrets', {
		credentials: 'include', // 重要：携带 Cookie
	});

	const secrets = await secretsResponse.json();
	console.log('密钥列表:', secrets);
}
```

#### 新增新金鑰

```javascript
const response = await fetch('https://2fa.example.com/api/secrets', {
	method: 'POST',
	headers: {
		'Content-Type': 'application/json',
	},
	credentials: 'include',
	body: JSON.stringify({
		name: 'GitHub',
		account: 'user@example.com',
		secret: 'JBSWY3DPEHPK3PXP',
	}),
});

const result = await response.json();
if (response.ok) {
	console.log('密钥添加成功:', result.data);
} else {
	console.error('添加失败:', result.message);
}
```

#### 生成 OTP

```javascript
const response = await fetch('https://2fa.example.com/otp/JBSWY3DPEHPK3PXP?type=totp&period=30&format=json');

const result = await response.json();
console.log('当前 OTP:', result.token);
```

### cURL

#### 登入

```bash
curl -X POST https://2fa.example.com/api/login \
  -H "Content-Type: application/json" \
  -d '{"credential":"YOUR_PASSWORD"}' \
  -c cookies.txt  # 保存 Cookie
```

#### 取得金鑰列表

```bash
curl https://2fa.example.com/api/secrets \
  -b cookies.txt  # 使用保存的 Cookie
```

#### 新增新金鑰

```bash
curl -X POST https://2fa.example.com/api/secrets \
  -H "Content-Type: application/json" \
  -b cookies.txt \
  -d '{
    "name": "GitHub",
    "account": "user@example.com",
    "secret": "JBSWY3DPEHPK3PXP"
  }'
```

#### 生成 OTP（無需認證）

```bash
curl "https://2fa.example.com/otp/JBSWY3DPEHPK3PXP?format=json"
```

#### 回滾到 1.8.0 之前的版本前壓實 HOTP 計數器

```bash
curl -X POST https://2fa.example.com/api/secrets/counters/compact \
  -H "X-Confirm-Maintenance: compact-hotp-counters" \
  -b cookies.txt
```

### Python

```python
import requests

# 1. 登录
session = requests.Session()
login_response = session.post(
    'https://2fa.example.com/api/login',
    json={
        'credential': 'YOUR_PASSWORD'
    }
)

if login_response.ok:
    print('登录成功')

    # 2. 获取密钥列表
    secrets_response = session.get(
        'https://2fa.example.com/api/secrets'
    )
    secrets = secrets_response.json()
    print('密钥列表:', secrets)

    # 3. 添加新密钥
    add_response = session.post(
        'https://2fa.example.com/api/secrets',
        json={
            'name': 'GitHub',
            'account': 'user@example.com',
            'secret': 'JBSWY3DPEHPK3PXP'
        }
    )
    print('添加结果:', add_response.json())
```

---

## 相關文件

- [架構文件](ARCHITECTURE.md) - 瞭解系統設計
- [部署指南](DEPLOYMENT.md) - 部署和配置
- [文件中心](README.md) - 功能與開發文件索引
- [雲盤備份配置](CLOUD_DRIVE_SETUP.md) - OneDrive 和 Google Drive OAuth 配置

---

**基礎 URL**: `https://your-worker.workers.dev` 或自定義域名
