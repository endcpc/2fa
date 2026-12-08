# 🏗️ 專案架構文件

## 📋 目錄

- [總體架構](#总体架构)
- [技術棧](#技术栈)
- [程式碼結構](#代码结构)
- [核心模組詳解](#核心模块详解)
- [資料流](#数据流)
- [前端架構](#前端架构)
- [設計模式](#设计模式)

---

## 總體架構

### 三層架構

```
┌─────────────────────────────────────────────────────┐
│                   用户层                             │
│   浏览器 / PWA / 移动设备                            │
└──────────────────┬──────────────────────────────────┘
                   │ HTTPS
                   ▼
┌─────────────────────────────────────────────────────┐
│              Cloudflare Edge                        │
│   CDN + DDoS 保护 + SSL + 全球分布                  │
└──────────────────┬──────────────────────────────────┘
                   │
                   ▼
┌─────────────────────────────────────────────────────┐
│          Cloudflare Workers（应用层）                │
│  ┌─────────────┐  ┌─────────────┐  ┌────────────┐ │
│  │  路由处理   │  │  API服务    │  │  UI渲染    │ │
│  └─────────────┘  └─────────────┘  └────────────┘ │
│  ┌─────────────┐  ┌─────────────┐  ┌────────────┐ │
│  │  认证系统   │  │  加密系统   │  │  监控系统  │ │
│  └─────────────┘  └─────────────┘  └────────────┘ │
└──────────────────┬──────────────────────────────────┘
                   │
                   ▼
┌─────────────────────────────────────────────────────┐
│   Durable Object SecretsStore（依次处理密钥读写）    │
└──────────────────┬──────────────────────────────────┘
                   │
                   ▼
┌─────────────────────────────────────────────────────┐
│        Cloudflare KV（数据存储层）                   │
│   全球分布式键值存储 + 自动加密 + 低延迟             │
└─────────────────────────────────────────────────────┘
```

### 核心特性

- **無伺服器架構**: 基於 Cloudflare Workers，無需維護伺服器
- **全球分佈**: 在全球 300+ 個城市的邊緣節點上執行
- **高可用性**: 自動故障轉移和負載均衡
- **低延遲**: 就近服務，平均響應時間 < 50ms
- **自動擴充功能**: 根據流量自動擴縮容
- **零冷啟動**: V8 隔離技術，無冷啟動延遲

---

## 技術棧

### 後端

| 技術                   | 用途       | 版本      |
| ---------------------- | ---------- | --------- |
| **Cloudflare Workers** | 執行時環境 | V8 Engine |
| **ES Modules**         | 模組系統   | ES2022    |
| **Web Crypto API**     | 加密操作   | 標準 API  |
| **Cloudflare KV**      | 資料儲存   | -         |

### 前端

| 技術                    | 用途      | 說明                      |
| ----------------------- | --------- | ------------------------- |
| **HTML5**               | 頁面結構  | 語義化標籤                |
| **CSS3**                | 樣式系統  | 模組化 CSS                |
| **JavaScript (ES2022)** | 互動邏輯  | 原生 JS，無框架           |
| **PWA**                 | 應用增強  | Service Worker + Manifest |
| **jsQR**                | QR 碼識別 | CDN 引入                  |
| **qrcode-generator**    | QR 碼生成 | CDN 引入                  |

### 開發工具

| 工具             | 用途             |
| ---------------- | ---------------- |
| **Wrangler CLI** | 開發和部署工具   |
| **Git**          | 版本控制         |
| **Node.js**      | 構建工具執行環境 |

---

## 程式碼結構

### 主要目錄結構

下圖展示主要模組，完整檔案清單以 `src/` 目錄為準。OTP 的 HMAC 與 Base32 實現在 `otp/generator.js`，資料加密使用 `utils/encryption.js`，密碼雜湊和 JWT 使用 `utils/auth.js`；加密運算呼叫 Web Crypto API。

```
src/
├── worker.js                      # 🎯 Worker 主入口
│                                  # - Fetch 事件处理
│                                  # - CORS 处理
│                                  # - 全局错误捕获
│                                  # - 监控系统初始化
│
├── router/
│   └── handler.js                 # 🛣️ 路由处理器
│                                  # - 路径解析和分发
│                                  # - 认证检查
│                                  # - API 路由映射
│
├── api/
│   ├── secrets/                   # 🔌 密钥管理 API（模块化）
│   │   ├── index.js              # 统一导出（Barrel Export）
│   │   ├── shared.js             # 共享工具（saveSecretsToKV, getAllSecrets）
│   │   ├── crud.js               # CRUD 操作
│   │   ├── batch.js              # 批量导入
│   │   ├── backup.js             # 备份创建和列表
│   │   ├── restore.js            # 备份恢复和导出
│   │   └── otp.js                # OTP 生成
│   └── favicon.js                 # 🌐 Favicon 代理 API
│
├── otp/
│   └── generator.js               # 🔐 OTP 算法实现
│                                  # - TOTP (RFC 6238)
│                                  # - HOTP (RFC 4226)
│                                  # - Base32 编解码
│
├── ui/
│   ├── page.js                    # 🎨 主页面生成
│   │                              # - HTML 结构
│   │                              # - 样式集成
│   │                              # - 脚本集成
│   │
│   ├── quickOtp.js                # 🔢 公开 OTP 输入与验证码页面
│   ├── standalone.js              # 🖥️ 独立页面共享 Fluent 主题
│   ├── offlinePage.js             # 📴 离线兜底页面
│   ├── setupPage.js               # 🔧 首次设置页面
│   ├── dialogIcons.js             # 🧩 对话框 SVG 图标
│   │
│   ├── manifest.js                # 📱 PWA Manifest
│   │                              # - 应用信息
│   │                              # - 图标定义
│   │                              # - 快捷方式
│   │
│   ├── serviceworker.js           # ⚙️ Service Worker
│   │                              # - 缓存策略
│   │                              # - 离线支持
│   │                              # - CDN 资源缓存
│   │
│   ├── scripts/                   # 📜 前端 JavaScript 模块
│   │   ├── index.js              # 模块集成入口
│   │   ├── state.js              # 全局状态管理
│   │   ├── time.js               # 时间校准
│   │   ├── auth.js               # 认证逻辑
│   │   ├── otp.js                # OTP 计算与动效
│   │   ├── ui.js                 # 主题与弹窗交互
│   │   ├── search.js             # 搜索与显示控制
│   │   ├── settings.js           # 设置面板
│   │   ├── core.js               # 核心业务逻辑
│   │   ├── serviceAggregation.js # 服务分组
│   │   ├── utils.js              # 工具函数
│   │   ├── pwa.js                # PWA 功能
│   │   └── moduleLoader.js       # 懒加载模块入口
│   │
│   └── styles/                    # 🎨 前端 CSS 模块
│       ├── index.js              # 样式集成入口
│       ├── variables.js          # 主题变量和过渡
│       ├── base.js               # 基础样式
│       ├── components.js         # 组件样式
│       ├── modals.js             # 模态框样式
│       ├── responsive.js         # 响应式样式
│       ├── progress.js           # 共享进度条常量
│       ├── workspace.js          # Fluent 2 工作区
│       ├── dialogs.js            # Fluent 2 对话框
│       ├── setup.js              # 首次设置页
│       └── backupDocument.js     # HTML 备份文档
│
└── utils/                         # 🛠️ 工具模块
    ├── auth.js                    # 🔑 认证系统
    │                              # - Token 验证
    │                              # - HttpOnly Cookie
    │                              # - 自动刷新
    │
    ├── backup.js                  # 💾 智能备份系统
    │                              # - 事件驱动备份
    │                              # - 并发合并 / 后台执行
    │                              # - 自动清理
    │
    ├── constants.js               # 📋 常量定义
    │                              # - KV 键名
    │                              # - 配置常量
    │
    ├── encryption.js              # 🔒 数据加密
    │                              # - AES-GCM 256
    │                              # - 密钥派生
    │                              # - 自动加解密
    │
    ├── errors.js                  # ❌ 统一错误分类
    │                              # - 自定义错误类
    │                              # - 错误处理和响应格式
    │
    ├── logger.js                  # 📝 日志系统
    │                              # - 结构化日志
    │                              # - 性能计时
    │                              # - 日志级别
    │
    ├── monitoring.js              # 📊 监控系统
    │                              # - 错误追踪
    │                              # - 性能监控
    │
    ├── rateLimit.js               # 🛡️ 请求限流
    │                              # - 滑动窗口算法
    │                              # - 可配置策略
    │                              # - 基于 KV 存储
    │
    ├── response.js                # 📡 响应工具
    │                              # - 标准化响应格式
    │                              # - CORS 头处理
    │
    ├── security.js                # 🔒 安全工具
    │                              # - CORS 配置
    │                              # - CSP 头
    │                              # - 预检请求
    │
    └── validation.js              # ✅ 数据验证
                                   # - Base32 验证
                                   # - 输入校验
                                   # - 业务规则检查
```

---

## 核心模組詳解

### 1. Worker 主入口 (`worker.js`)

**職責**: Cloudflare Worker 的入口點，處理所有傳入請求

**核心功能**:

```javascript
export default {
	async fetch(request, env, ctx) {
		// 1. 初始化日志和监控
		// 2. 处理 CORS 预检请求
		// 3. 开始请求追踪
		// 4. 调用路由处理器
		// 5. 记录响应和性能指标
		// 6. 全局错误处理
	},

	async scheduled(event, env, ctx) {
		// 定时任务：自动备份（每天）
	},
};
```

**整合的系統**:

- 日誌系統 (`logger.js`)
- 監控系統 (`monitoring.js`)
- 路由處理 (`router/handler.js`)
- CORS 處理 (`utils/security.js`)

---

### 2. 路由處理器 (`router/handler.js`)

**職責**: 解析 URL 路徑並分發到對應的處理函式

**路由表**:

| 路由                       | 方法   | 處理器                    | 認證 |
| -------------------------- | ------ | ------------------------- | ---- |
| `/`                        | GET    | `createMainPage()`        | ❌   |
| `/setup`                   | GET    | `createSetupPage()`       | ❌   |
| `/manifest.json`           | GET    | `createManifest()`        | ❌   |
| `/sw.js`                   | GET    | `createServiceWorker()`   | ❌   |
| `/icon-*.png`              | GET    | `createDefaultIcon()`     | ❌   |
| `/modules/{name}`          | GET    | `getModuleCode()`         | ✅   |
| `/api/setup`               | POST   | `handleFirstTimeSetup()`  | ❌   |
| `/api/login`               | POST   | `handleLogin()`           | ❌   |
| `/api/refresh-token`       | POST   | `handleRefreshToken()`    | ✅   |
| `/api/secrets`             | GET    | `handleGetSecrets()`      | ✅   |
| `/api/secrets`             | POST   | `handleAddSecret()`       | ✅   |
| `/api/secrets/{id}`        | PUT    | `handleUpdateSecret()`    | ✅   |
| `/api/secrets/{id}`        | DELETE | `handleDeleteSecret()`    | ✅   |
| `/api/secrets/batch`       | POST   | `handleBatchAddSecrets()` | ✅   |
| `/api/secrets/export`      | POST   | `handleExportSecrets()`   | ✅   |
| `/api/backup`              | GET    | `handleGetBackups()`      | ✅   |
| `/api/backup`              | POST   | `handleBackupSecrets()`   | ✅   |
| `/api/backup/restore`      | POST   | `handleRestoreBackup()`   | ✅   |
| `/api/backup/export/{key}` | GET    | `handleExportBackup()`    | ✅   |
| `/api/favicon/{domain}`    | GET    | `handleFaviconProxy()`    | ✅   |
| `/otp/{secret}`            | GET    | `handleGenerateOTP()`     | ❌   |

---

### 3. 金鑰管理 API (`api/secrets/`)

**職責**: 處理 2FA 金鑰的 CRUD 操作和備份管理

**模組化組織**:

- `shared.js` - 共享工具函式（saveSecretsToKV, getAllSecrets）
- `crud.js` - CRUD 操作（GET/POST/PUT/DELETE）
- `batch.js` - 批次匯入
- `backup.js` - 備份建立和列表
- `restore.js` - 備份恢復和匯出
- `otp.js` - OTP 生成
- `index.js` - 統一匯出（Barrel Export）

**核心功能**:

#### 資料自動加密

```javascript
async function saveSecretsToKV(env, secrets, reason) {
	// 1. 排序密钥
	sortSecretsByName(secrets);

	// 2. 加密数据（如果配置了 ENCRYPTION_KEY）
	const encryptedData = await encryptSecrets(secrets, env);

	// 3. 保存到 KV
	await env.SECRETS_KV.put('secrets', encryptedData);

	// 4. 触发事件驱动备份
	await triggerBackup(secrets, env, { reason });
}
```

#### 依次處理金鑰讀寫（`storage/secrets-store.js`）

所有金鑰存在一份加密的 KV 文件裡，每次修改都是「讀取整份 → 修改 → 整份寫回」。Workers KV 不支援原子更新，兩個同時進行的修改會讀到同一份舊文件，後寫入的一次會覆蓋另一次；寫入後的一段時間內，KV 還可能返回舊文件。

因此路由不直接呼叫讀寫金鑰的處理函式，而是呼叫 `runSecretsOperation(操作名, request, env, ctx)`：

- 綁定了 `SECRETS_STORE` 時，請求轉給唯一的 Durable Object `SecretsStore`，按到達順序逐個執行原來的處理函式。涉及的操作是金鑰列表、新增、編輯、刪除、批次匯入、HOTP 計數器遞增與壓實、手動備份、恢復備份；定時備份通過 `readSecretsSnapshot()` 讀取。
- `SecretsStore` 執行處理函式時，`env.SECRETS_KV` 換成 `createConsistentKV()`（`storage/consistent-kv.js`）。對 `secrets`、`hotp-counter-epoch` 和 `hotp-counter:*` 這些鍵，它在 Durable Object 儲存裡保留最近一次寫入的副本，並把每次寫入同步到 KV，KV 後設資料中記錄 Durable Object 的 id 和該鍵的修訂號。讀取時同時比較兩邊：KV 返回的是較舊的修訂號時用副本；KV 中的值沒有本儲存的修訂號（例如回滾後舊版本寫入的資料）時，採用 KV 中的新值，但已經見過的舊值（按指紋識別）和「鍵不存在」的快取結果不會覆蓋副本。其他鍵原樣讀寫 KV。
- 沒有繫結時（例如直接貼上 `dist/worker.js`），處理函式在收到請求的實例裡執行，修改只在該實例內依次處理。
- 修改請求無法送達 Durable Object 時返回 503「無法確認本次修改是否已儲存，請重新整理後重試」；讀取請求改為直接讀取 KV。

帳戶資料始終完整儲存在 `SECRETS_KV` 中，舊版本和沒有繫結的部署讀取的都是同一份資料。

#### 請求限流整合

限流由具體處理函式呼叫。例如刪除金鑰使用 `getClientIdentifier(request, 'ip')` 得到客戶端 IP，再呼叫 `checkRateLimit(scopedRateLimitKey('delete-secret', clientIP), env, RATE_LIMIT_PRESETS.sensitive)`，每類操作單獨計數；新增和讀取金鑰當前沒有顯式限流。路由入口沒有統一套用 `api` 或 `global` 預設。各端點實際限制及共享計數規則見 [API 參考](API_REFERENCE.md#rate-limiting)。

---

### 4. OTP 生成器 (`otp/generator.js`)

**職責**: 實現 TOTP/HOTP 演算法，生成一次性密碼

**支持的算法**:

#### TOTP (Time-based OTP) - RFC 6238

```javascript
/**
 * 算法流程:
 * 1. 计算时间计数器 (counter = floor(currentTime / 30))
 * 2. 将 Base32 密钥解码为字节数组
 * 3. 使用 HMAC-SHA1 计算哈希值
 * 4. 动态截断生成 6 位数字 OTP
 */
export async function generateOTP(secret, loadTime, options = {}) {
	const {
		period = 30, // 时间步长（秒）
		digits = 6, // OTP 长度
		algorithm = 'SHA1', // 哈希算法
		type = 'TOTP',
	} = options;

	const timeForCalculation = loadTime || Math.floor(Date.now() / 1000);
	const counter = type === 'HOTP' ? options.counter || 0 : Math.floor(timeForCalculation / period);
	return await generateHOTP(secret, counter, { digits, algorithm });
}
```

#### HOTP (HMAC-based OTP) - RFC 4226

```javascript
export async function generateHOTP(secret, counter, options = {}) {
	// 1. Base32 解码
	const key = base32Decode(secret);

	// 2. 计数器转字节数组
	const counterBytes = new ArrayBuffer(8);
	const view = new DataView(counterBytes);
	view.setUint32(4, counter, false); // 大端序

	// 3. HMAC-SHA1
	const hmac = await crypto.subtle.sign('HMAC', key, counterBytes);

	// 4. 动态截断
	const offset = hmac[hmac.length - 1] & 0x0f;
	const binary =
		((hmac[offset] & 0x7f) << 24) | ((hmac[offset + 1] & 0xff) << 16) | ((hmac[offset + 2] & 0xff) << 8) | (hmac[offset + 3] & 0xff);

	// 5. 生成 OTP
	const otp = binary % Math.pow(10, digits);
	return otp.toString().padStart(digits, '0');
}
```

---

### 5. 認證系統 (`utils/auth.js`)

**職責**: 管理使用者身份認證和授權

**架構設計**:

```
┌───────────┐     登录请求      ┌───────────┐
│  浏览器   │ ──────────────→  │  Worker   │
└───────────┘                  └─────┬─────┘
      ↑                              │
      │                              ▼
      │                    验证密码（KV存储）
      │                              │
      │                              ▼
      │  Set-Cookie:             生成 JWT
      │  auth_token=...             │
      │  HttpOnly; Secure           │
      │  ←───────────────────────────┘
      │
      │     后续请求（自动携带 Cookie）
      │  ──────────────────────────────→
      │
      │     验证 JWT + 自动刷新
      │  ←──────────────────────────────
```

**核心功能**:

#### HttpOnly Cookie 認證

```javascript
// 生成认证 Cookie
function createAuthCookie(token, expiresAt) {
	const maxAge = Math.floor((expiresAt - Date.now()) / 1000);

	return [
		`auth_token=${token}`,
		'HttpOnly', // 防止 XSS
		'Secure', // 仅 HTTPS
		'SameSite=Strict', // 防止 CSRF
		`Max-Age=${maxAge}`,
		'Path=/',
	].join('; ');
}
```

#### Token 自動重新整理

```javascript
export async function handleRefreshToken(request, env) {
	// 1. 验证当前 Token
	const currentToken = extractTokenFromCookie(request);
	if (!isValidToken(currentToken)) {
		return createUnauthorizedResponse();
	}

	// 2. 生成新 Token
	const newToken = await generateJWT({
		iat: Math.floor(Date.now() / 1000),
		exp: Math.floor(Date.now() / 1000) + 7 * 24 * 60 * 60, // 7天
	});

	// 3. 设置新 Cookie
	return new Response(JSON.stringify({ success: true }), {
		headers: {
			'Set-Cookie': createAuthCookie(newToken, Date.now() + 7 * 24 * 60 * 60 * 1000),
			'Content-Type': 'application/json',
		},
	});
}
```

---

### 6. 加密系統 (`utils/encryption.js`)

**職責**: 使用 AES-GCM 256 位加密保護敏感資料

**加密流程**:

```
明文数据 → JSON.stringify → UTF-8 编码
    ↓
生成随机 IV (96 bits)
    ↓
AES-GCM 256 加密
    ↓
认证标签 (128 bits)
    ↓
{encrypted: base64(密文), iv: base64(IV)}
    ↓
JSON.stringify → Base64 编码
    ↓
存储到 KV
```

**核心實現**:

```javascript
export async function encryptData(data, env) {
	// 1. 检查是否配置了加密密钥
	if (!env.ENCRYPTION_KEY) {
		// 未配置密钥，返回明文
		return typeof data === 'string' ? data : JSON.stringify(data);
	}

	// 2. 导入加密密钥
	const keyBuffer = base64ToArrayBuffer(env.ENCRYPTION_KEY);
	const key = await crypto.subtle.importKey('raw', keyBuffer, { name: 'AES-GCM' }, false, ['encrypt']);

	// 3. 生成随机 IV
	const iv = crypto.getRandomValues(new Uint8Array(12));

	// 4. 加密数据
	const plaintext = new TextEncoder().encode(typeof data === 'string' ? data : JSON.stringify(data));

	const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext);

	// 5. 打包加密结果
	const encrypted = {
		encrypted: arrayBufferToBase64(ciphertext),
		iv: arrayBufferToBase64(iv.buffer),
	};

	// 6. 添加加密标记并返回
	return `__ENCRYPTED__${btoa(JSON.stringify(encrypted))}`;
}
```

**自動檢測和解密**:

```javascript
export async function decryptSecrets(data, env) {
	if (!data) return [];

	// 检查是否已加密
	if (isEncrypted(data)) {
		// 数据已加密，需要解密
		if (!env.ENCRYPTION_KEY) {
			console.error('数据已加密但未配置 ENCRYPTION_KEY');
			return [];
		}
		return await decryptData(data, env);
	} else {
		// 数据未加密（明文或旧数据）
		try {
			return JSON.parse(data);
		} catch (error) {
			console.error('解析数据失败:', error);
			return [];
		}
	}
}
```

---

### 7. 備份系統 (`utils/backup.js`)

**職責**: 實現智慧備份策略，防止資料丟失

**備份策略**:

#### 1. 事件驅動備份

```
用户操作 → 数据变更 → 触发备份
    ↓
如有请求上下文则转入 waitUntil 后台执行
    ↓
执行备份 → 加密 → 存储到 KV
    ↓
自动清理 (保留最新100个)
```

#### 2. 定時備份（兜底）

```
Cron 触发 (每天)
    ↓
检查数据是否变化
    ↓
如果变化 → 执行备份
```

**核心實現**:

```javascript
class BackupManager {
	constructor(env) {
		this.env = env;
		this.logger = getLogger(env);
		this.backupInProgress = false;
		this.pendingBackups = [];
	}

	/**
	 * 触发备份（支持并发合并）
	 */
	async triggerBackup(secrets, options = {}) {
		const { immediate = false, reason = 'event-driven', ctx } = options;

		if (this.backupInProgress) {
			this.pendingBackups.push({ secrets, reason, ctx, immediate });
			return { queued: true };
		}

		return this.executeBackup(secrets, reason, ctx, { immediate });
	}

	/**
	 * 执行备份
	 */
	async executeBackup(secrets, reason, ctx) {
		this.backupInProgress = true;

		try {
			const backupEntry = await createBackupEntry(secrets, this.env, {
				format: await resolveConfiguredBackupFormat(this.env, this.logger),
				reason,
			});

			await putBackupRecord(this.env, backupEntry.backupKey, backupEntry.backupContent, backupEntry.metadata);
			ctx?.waitUntil?.(pushToAllWebDAV(backupEntry.backupKey, backupEntry.backupContent, this.env));
			ctx?.waitUntil?.(pushToAllS3(backupEntry.backupKey, backupEntry.backupContent, this.env));
			ctx?.waitUntil?.(pushToAllOneDrive(backupEntry.backupKey, backupEntry.backupContent, this.env));
			ctx?.waitUntil?.(pushToAllGoogleDrive(backupEntry.backupKey, backupEntry.backupContent, this.env));
			await this._cleanupOldBackupsAsync();
			return { success: true, backupKey: backupEntry.backupKey, format: backupEntry.format };
		} catch (error) {
			this.logger.error('❌ 备份失败', { reason }, error);
			throw error;
		} finally {
			this.backupInProgress = false;
		}
	}

	/**
	 * 清理旧备份
	 */
	async _cleanupOldBackupsAsync() {
		const list = await this.env.SECRETS_KV.list({ prefix: 'backup_' });
		const backups = list.keys;

		if (backups.length > MAX_BACKUPS) {
			// 按时间排序，删除最旧的备份
			const toDelete = backups.sort((a, b) => a.name.localeCompare(b.name)).slice(0, backups.length - MAX_BACKUPS);

			for (const backup of toDelete) {
				await this.env.SECRETS_KV.delete(backup.name);
			}

			this.logger.info(`🗑️ 已清理 ${toDelete.length} 个旧备份`);
		}
	}
}
```

---

### 8. 監控系統 (`utils/logger.js` + `utils/monitoring.js`)

**職責**: 提供結構化日誌和錯誤追蹤

**日誌系統架構**:

```
┌───────────────┐
│  Logger API   │
│  (logger.js)  │
└───────┬───────┘
        │
        ├─→ Console (开发环境)
        └─→ Cloudflare Analytics
```

**核心功能**:

#### 結構化日誌

```javascript
class Logger {
	constructor(env, context = {}) {
		this.env = env;
		this.context = context;
		this.level = env.LOG_LEVEL || 'INFO';
	}

	info(message, meta = {}) {
		this._log('INFO', message, meta);
	}

	error(message, meta = {}, error = null) {
		this._log('ERROR', message, { ...meta, error: error?.stack });

		// 同时发送到错误监控
		if (error) {
			monitoring.captureError(error, meta, ErrorSeverity.ERROR);
		}
	}

	_log(level, message, meta) {
		if (!this._shouldLog(level)) return;

		const logEntry = {
			level,
			message,
			timestamp: new Date().toISOString(),
			context: this.context,
			meta,
		};

		console.log(JSON.stringify(logEntry));
	}
}
```

#### 效能計時

```javascript
class PerformanceTimer {
	constructor(name, logger) {
		this.name = name;
		this.logger = logger;
		this.startTime = Date.now();
		this.checkpoints = [];
	}

	checkpoint(label) {
		const elapsed = Date.now() - this.startTime;
		this.checkpoints.push({ label, elapsed });
	}

	end(meta = {}) {
		const duration = Date.now() - this.startTime;

		this.logger.info(`⏱️ ${this.name} completed`, {
			duration: `${duration}ms`,
			checkpoints: this.checkpoints,
			...meta,
		});

		// 记录到性能监控
		monitoring.recordMetric(this.name, duration, 'ms', meta);
	}
}
```

---

### 9. 限流系統 (`utils/rateLimit.js`)

**職責**: 為顯式呼叫它的處理函式提供基於 Cloudflare KV 的請求頻率限制。

`checkRateLimit` 預設使用滑動視窗，也保留 `algorithm: 'fixed-window'` 的相容路徑。預設路徑使用 `ratelimit:v2:<key>` 儲存請求時間戳：

1. 從 KV 讀取時間戳，過濾掉視窗外的記錄。
2. 記錄數達到限額時拒絕請求，並以最早記錄的過期時刻計算 `resetAt`。
3. 未達到限額時追加當前時間戳並寫回 KV，設定過期時間。

允許請求通常需要一次 KV 讀取和一次寫入。KV 讀寫不構成原子計數，因此該實現不保證高併發下嚴格的全域性配額；KV 異常時採取 Fail Open，允許請求繼續。

**預設策略**:

| 預設          | 配置           |
| ------------- | -------------- |
| `login`       | 5 次 / 60 秒   |
| `loginStrict` | 3 次 / 60 秒   |
| `api`         | 30 次 / 60 秒  |
| `sensitive`   | 10 次 / 60 秒  |
| `bulk`        | 20 次 / 300 秒 |
| `global`      | 100 次 / 60 秒 |

以上是可複用配置，並非所有端點自動繼承的規則。實際啟用情況由處理函式的呼叫決定；共享相同 key 的操作也會共享計數記錄。詳見 [API 限流說明](API_REFERENCE.md#rate-limiting)。

---

## 資料流

### 完整請求處理流程

```mermaid
graph TD
    A[用户请求] --> B{CORS 预检?}
    B -->|是| C[返回 CORS 响应]
    B -->|否| D[初始化日志和监控]
    D --> E[开始性能追踪]
    E --> F{需要认证?}
    F -->|是| G{Token 有效?}
    G -->|否| H[返回 401 未授权]
    G -->|是| I[路由解析]
    F -->|否| I
    I --> J{路由类型}
    J -->|静态页面| K[生成 HTML]
    J -->|API 请求| L{处理函数是否启用限流?}
    J -->|PWA 资源| M[返回 Manifest/SW/Icon]
    L -->|是| L1{检查限流}
    L1 -->|超过限流| N[返回 429]
    L1 -->|通过| O[处理 API 请求]
    L -->|否| O
    O --> P{操作类型}
    P -->|读取| Q[从 KV 读取]
    P -->|写入| R[验证数据]
    Q --> S[解密数据]
    R --> T[加密数据]
    S --> U[返回响应]
    T --> V[保存到 KV]
    V --> W[触发备份]
    W --> U
    K --> U
    M --> U
    U --> X[记录性能指标]
    X --> Y[结束]
```

### 資料加密流程

```mermaid
graph LR
    A[用户提交密钥] --> B[客户端验证]
    B --> C[发送到 API]
    C --> D{ENCRYPTION_KEY<br/>已配置?}
    D -->|是| E[生成随机 IV]
    E --> F[AES-GCM 加密]
    F --> G[生成认证标签]
    G --> H[打包: encrypted+iv]
    H --> I[Base64 编码]
    I --> J[添加加密标记]
    J --> K[存储到 KV]
    D -->|否| L[JSON.stringify]
    L --> K

    K2[从 KV 读取] --> M{检测加密标记}
    M -->|已加密| N[Base64 解码]
    N --> O[提取 encrypted+iv]
    O --> P[AES-GCM 解密]
    P --> Q[验证认证标签]
    Q --> R[返回明文数据]
    M -->|未加密| S[JSON.parse]
    S --> R
```

### 備份觸發流程

```mermaid
graph TD
    A[数据变更操作] --> B[保存到 KV]
    B --> C[触发备份]
    C --> D{正在备份?}
    D -->|是| E[合并到待处理备份队列]
    D -->|否| I[立即执行备份]
    I --> J[加密备份数据]
    J --> K[生成备份ID]
    K --> L[保存到 KV]
    L --> M[更新备份列表]
    M --> N{备份数量 > 100?}
    N -->|是| O[删除最旧备份]
    N -->|否| P[完成]
    O --> P

    Q[定时任务<br/>每天] --> R{数据有变化?}
    R -->|是| C
    R -->|否| S[跳过]
```

---

## 前端架構

### 模組化 JavaScript

```
scripts/
├── utils.js / state.js / time.js        # 通用函数、状态与校准时间
├── auth.js / otp.js                     # 认证、OTP 计算与刷新
├── ui.js / search.js / settings.js      # 页面交互、显示控制与设置
├── core.js / serviceAggregation.js      # 密钥业务与服务分组
├── pwa.js / moduleLoader.js             # PWA 与按需模块加载
├── versionCheck.js                      # 版本检查
└── import/ export.js backup.js 等       # 按需加载的功能模块
```

**模組載入流程**:

```
page.js → scripts/index.js
    ├─ utils.js / state.js / time.js
    ├─ auth.js / otp.js
    ├─ ui.js / search.js / settings.js
    ├─ core.js / serviceAggregation.js
    └─ pwa.js / moduleLoader.js / versionCheck.js
         ↓
    inline <script>
         ↓
    页面加载完成执行
```

匯入、匯出、備份、QR 碼、Google 遷移和工具模組在預設模式下通過 `/modules/*.js` 按需載入；完整模式由 `scripts/index.js` 按依賴順序直接拼接。

### 模組化 CSS

```
styles/
├── variables.js      # 主题变量、浅深色配置和切换过渡
│
├── base.js           # 基础样式
│   ├── * { box-sizing, margin, padding }
│   ├── body { font, background }
│   ├── .container
│   ├── .header
│   └── 基础表单与菜单
│
├── components.js     # 组件样式
│   ├── .secret-card
│   ├── .otp-preview
│   ├── .progress-bar
│   ├── .action-menu
│   └── .search-bar
│
├── modals.js         # 模态框样式
│   ├── .modal
│   ├── .modal-content
│   ├── .modal-header
│   ├── .form-group
│   └── .btn-*
│
├── responsive.js     # 响应式样式
│   ├── @media (max-width: 480px)
│   ├── @media (min-width: 481px)
│   └── @media (min-width: 1200px)
│
├── progress.js       # 共享进度条尺寸与渐变常量
├── workspace.js      # Fluent 2 主工作区和卡片
├── dialogs.js        # Fluent 2 对话框与设置页
├── setup.js          # 首次设置页
└── backupDocument.js # HTML 备份/导出文档
```

**樣式載入流程**:

```
page.js → styles/index.js
    ├─ import variables.js
    ├─ import base.js
    ├─ import components.js
    ├─ import modals.js
    ├─ import responsive.js
    ├─ import workspace.js
    └─ import dialogs.js
         ↓
    合并为单个 <style> 标签
         ↓
    inline 到 HTML
```

### PWA 架構

#### Service Worker 快取策略

```
Service Worker (sw.js)
├── Versioned Cache: 2fa-cache-${SW_VERSION}
│   ├── / (主页面离线回退)
│   ├── /manifest.json
│   ├── /icon-192.png / icon-512.png
│   └── 白名单 CDN（首次请求后缓存）
├── IndexedDB: pending-operations
│   └── 支持的离线写操作队列
└── 激活新版本时清理旧缓存
```

**快取策略**:

- **主頁**: 重新開啟時先顯示已儲存的頁面，同時在後臺向伺服器核對版本與外觀（`X-2FA-Build`、`X-2FA-Shell-Config`），不同時頁面自動重新整理一次；重新整理和帶查詢引數的地址仍是 Network First，失敗時返回快取或完整離線頁
- **Favicon 代理**: Cache First
- **CDN 資源**: 快取命中後後臺更新；首次請求通過 CORS 取得並快取
- **API 請求**（Favicon 代理除外）: 請求網路，不快取響應；支援的金鑰寫操作遇到網路錯誤時進入離線佇列
- **其他同源資源**: Network Only；網路錯誤時返回 503，無 Service Worker 快取回退
- **其他外部資源**: Network Only；網路錯誤時返回空 404，無 Service Worker 快取回退

**更新機制**:

```text
install  → 预缓存主页、manifest 和图标 → skipWaiting
activate → 删除旧版本缓存 → clients.claim
fetch /  → 请求网络 → 成功则更新缓存 → 失败则缓存/离线页
fetch API → 请求网络 → 支持的写操作失败则保存到 IndexedDB
fetch CDN → 命中缓存立即返回并后台更新；未命中则通过 CORS 获取
```

---

## 設計模式

### 1. 模組化設計 (Modular Design)

**原則**: 每個模組負責單一職責

```
✅ 好的模块设计:
- auth.js: 只处理认证相关逻辑
- encryption.js: 只处理加密解密
- backup.js: 只处理备份逻辑

❌ 不好的设计:
- utils.js: 混杂了认证、加密、备份等所有功能
```

### 2. 依賴注入 (Dependency Injection)

**應用**: 環境變數 (`env`) 通過引數傳遞

```javascript
// ✅ 好的设计
export async function handleGetSecrets(env) {
	const logger = getLogger(env); // 注入依赖
	const data = await env.SECRETS_KV.get('secrets');
}

// ❌ 不好的设计
let globalEnv;
export function initEnv(env) {
	globalEnv = env;
}
export async function handleGetSecrets() {
	const data = await globalEnv.SECRETS_KV.get('secrets');
}
```

### 3. 工廠模式 (Factory Pattern)

**應用**: 建立響應物件

```javascript
// 工厂函数
export function createJsonResponse(data, status = 200) {
	return new Response(JSON.stringify(data), {
		status,
		headers: {
			'Content-Type': 'application/json',
			...getCORSHeaders(),
		},
	});
}

// 使用
return createJsonResponse({ success: true, data: secrets });
```

### 4. 策略模式 (Strategy Pattern)

**應用**: OTP 演算法選擇

```javascript
// 策略接口
const OTP_STRATEGIES = {
	totp: generateTOTP,
	hotp: generateHOTP,
};

// 使用策略
export async function generateOTP(secret, type = 'totp', options = {}) {
	const strategy = OTP_STRATEGIES[type];
	if (!strategy) {
		throw new Error(`Unsupported OTP type: ${type}`);
	}
	return await strategy(secret, options);
}
```

### 5. 裝飾器模式 (Decorator Pattern)

**應用**: 效能監控包裝

```javascript
// 装饰器
function withPerformanceLogging(fn, name) {
	return async function (...args) {
		const timer = new PerformanceTimer(name, logger);
		try {
			const result = await fn(...args);
			timer.end({ success: true });
			return result;
		} catch (error) {
			timer.cancel();
			throw error;
		}
	};
}

// 使用
const handleGetSecrets = withPerformanceLogging(async (env) => {
	// 原始逻辑
}, 'GetSecrets');
```

### 6. 中介軟體模式 (Middleware Pattern)

**應用**: CORS、認證和日誌等橫切邏輯與具體業務處理分離。

```text
请求 → CORS / 日志 → 路由与认证 → 具体处理函数 → 响应
                                  └─ 按需检查限流
```

當前路由沒有統一的全侷限流步驟。限流在具體處理函式中顯式執行；`withRateLimit` 提供可選包裝器，但不能據此認定所有路由都已接入。

### 7. 觀察者模式 (Observer Pattern)

**應用**: 資料變更 → 備份觸發

```javascript
// 主题 (Subject)
async function saveSecretsToKV(env, secrets, reason) {
	// 保存数据
	await env.SECRETS_KV.put('secrets', encrypted);

	// 通知观察者
	await triggerBackup(secrets, env, { reason }); // 观察者
}

// 观察者 (Observer)
export async function triggerBackup(secrets, env, options) {
	// 响应数据变更事件
	await backupManager.executeBackup(secrets, options.reason);
}
```

### 8. 單例模式 (Singleton Pattern)

**應用**: 備份管理器、監控系統

```javascript
// 单例模式
let backupManagerInstance = null;

export function getBackupManager(env) {
	if (!backupManagerInstance) {
		backupManagerInstance = new BackupManager(env);
	}
	return backupManagerInstance;
}
```

---

## 效能最佳化

### 1. 程式碼最佳化

- **模組化**: 拆分為小模組，便於維護和快取
- **懶載入**: Service Worker 按需快取資源
- **最小化**: 減少不必要的計算和記憶體使用

### 2. 快取策略

- **靜態資源**: 長期快取（PWA）
- **CDN 資源**: 快取優先策略
- **API 響應**: 不快取（即時資料）

### 3. 資料庫最佳化

- **批次操作**: 一次性讀取和寫入
- **資料壓縮**: 使用加密同時壓縮資料
- **索引最佳化**: 使用有意義的 KV key

### 4. 網路最佳化

- **全球 CDN**: Cloudflare Edge Network
- **HTTP/2**: 多路複用
- **壓縮**: Gzip/Brotli 自動壓縮

---

## 安全架構

### 多層安全防護

```
┌────────────────────────────────────────┐
│  1. Cloudflare Edge 层                 │
│     - DDoS 防护                        │
│     - WAF (Web Application Firewall)   │
│     - Bot 管理                         │
└────────────┬───────────────────────────┘
             │
┌────────────▼───────────────────────────┐
│  2. 应用层安全                         │
│     - HttpOnly Cookie 认证             │
│     - CORS 白名单                      │
│     - CSP Header                       │
│     - Rate Limiting                    │
└────────────┬───────────────────────────┘
             │
┌────────────▼───────────────────────────┐
│  3. 数据层安全                         │
│     - AES-GCM 256 位加密               │
│     - Cloudflare Secrets 存储密钥      │
│     - 加密备份                         │
└────────────┬───────────────────────────┘
             │
┌────────────▼───────────────────────────┐
│  4. 监控和审计                         │
│     - 结构化日志                       │
│     - 错误追踪                         │
│     - 性能监控                         │
└────────────────────────────────────────┘
```

---

## 擴充功能性設計

### 水平擴充功能

- ✅ 無狀態設計：每個請求獨立處理；讀寫金鑰的請求由 Durable Object `SecretsStore` 依次處理
- ✅ 全球分佈：自動在邊緣節點執行
- ✅ 自動擴縮容：根據流量自動調整

### 功能擴充功能

- ✅ 外掛式架構：新功能作為獨立模組新增
- ✅ 策略模式：易於新增新的 OTP 演算法
- ✅ 中介軟體模式：易於新增新的請求處理邏輯

---

## 總結

2FA 採用現代化的無伺服器架構，具有以下特點：

| 特性           | 說明                                 |
| -------------- | ------------------------------------ |
| **高效能**     | 全球 CDN + 邊緣計算，平均響應 < 50ms |
| **高可用**     | 99.99% SLA，自動故障轉移             |
| **高安全**     | 多層安全防護 + AES-256 加密          |
| **易維護**     | 模組化設計 + 完整監控                |
| **易擴充功能** | 無狀態 + 外掛式架構                  |
| **低成本**     | 按需計費 + 免費額度                  |

---

**相關文件**:

- [部署指南](DEPLOYMENT.md) - 如何部署應用
- [API 參考](API_REFERENCE.md) - API 端點文件
- [專案說明](../README.md) - 功能概覽與使用指南

---
