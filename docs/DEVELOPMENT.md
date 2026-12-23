# 2FA 開發文件

## 📋 目錄

- [專案架構](#️-项目架构)
- [模組說明](#-模块说明)
- [開發環境](#️-开发环境)
- [程式碼規範](#-代码规范)
- [API設計](#-api设计)
- [資料庫設計](#️-数据库设计)
- [部署](#-部署)
- [測試指南](#-测试指南)
- [瀏覽器擴充功能開發與測試](#浏览器扩展开发与测试)
- [效能最佳化](#-性能优化)
- [故障排查](#-故障排查)

## 🏗️ 專案架構

### 整體架構

```
2FA (Cloudflare Workers)
├── 前端 (HTML/CSS/JS)
│   ├── 响应式UI界面
│   ├── 实时OTP显示
│   ├── PWA 离线支持
│   └── 二维码扫描
├── 后端 (Worker模块)
│   ├── 路由处理
│   ├── API服务
│   ├── OTP算法（TOTP/HOTP）
│   ├── JWT 认证
│   ├── AES-GCM 加密
│   └── 数据验证
└── 存储 (Cloudflare KV)
    ├── 密钥数据持久化（加密）
    └── 自动备份管理
```

### 模組化設計

以下列出主要模組，完整檔案清單以 `src/` 目錄為準。OTP 的 HMAC 和 Base32 實現在 `otp/generator.js`，資料加密使用 `utils/encryption.js`，密碼雜湊及 JWT 使用 `utils/auth.js`；加密運算呼叫 Web Crypto API。

```
src/
├── worker.js              # 🎯 Worker入口点（fetch + scheduled 处理）
├── router/
│   └── handler.js         # 🛣️ 请求路由分发
├── api/
│   ├── secrets/           # 🔌 密钥管理API（模块化）
│   │   ├── index.js      # 统一导出
│   │   ├── shared.js     # 共享工具（saveSecretsToKV, getAllSecrets）
│   │   ├── crud.js       # CRUD 操作（GET/POST/PUT/DELETE）
│   │   ├── batch.js      # 批量导入
│   │   ├── backup.js     # 备份创建和列表
│   │   ├── restore.js    # 备份恢复和导出
│   │   └── otp.js        # OTP 生成
│   └── favicon.js         # Favicon 代理
├── otp/
│   └── generator.js       # 🔐 TOTP/HOTP 算法
├── ui/
│   ├── page.js           # 🎨 主页面 HTML 生成
│   ├── quickOtp.js       # 🔢 公开 OTP 输入与验证码页面
│   ├── setupPage.js      # 🔧 首次设置页面
│   ├── standalone.js     # 🖥️ 独立页面共享 Fluent 主题
│   ├── offlinePage.js    # 📴 离线兜底页面
│   ├── dialogIcons.js    # 🧩 对话框图标
│   ├── manifest.js       # 📱 PWA Manifest
│   ├── serviceworker.js  # ⚙️ Service Worker
│   ├── scripts/          # 📜 前端 JavaScript 模块
│   │   ├── index.js     # 模块集成入口
│   │   ├── state.js     # 全局状态管理
│   │   ├── time.js      # 时间校准
│   │   ├── auth.js      # 认证逻辑
│   │   ├── otp.js       # OTP 计算、倒计时与交接动效
│   │   ├── ui.js        # 主题与弹窗交互
│   │   ├── search.js    # 搜索和显示控制
│   │   ├── settings.js  # 设置面板
│   │   ├── core.js      # 核心业务逻辑
│   │   ├── serviceAggregation.js # 服务分组
│   │   ├── utils.js     # 工具函数
│   │   ├── pwa.js       # PWA 功能
│   │   └── moduleLoader.js # 懒加载模块入口
│   └── styles/           # 🎨 前端 CSS 模块
│       ├── index.js     # 样式集成入口
│       ├── variables.js # 主题变量与切换过渡
│       ├── base.js      # 基础样式
│       ├── components.js # 组件样式
│       ├── modals.js    # 模态框样式
│       ├── responsive.js # 响应式样式
│       ├── progress.js   # 共享进度条常量
│       ├── workspace.js # Fluent 2 主工作区
│       ├── dialogs.js   # Fluent 2 对话框
│       ├── setup.js     # 首次设置页
│       └── backupDocument.js # HTML 备份文档
└── utils/                # 🛠️ 工具函数
    ├── auth.js           # 🔑 JWT 认证（PBKDF2, HttpOnly Cookie）
    ├── backup.js         # 💾 智能备份（事件驱动 + 并发合并 + 自动清理）
    ├── constants.js      # 📋 常量定义
    ├── encryption.js     # 🔒 AES-GCM 256 位加密
    ├── logger.js         # 📝 结构化日志
    ├── monitoring.js     # 📊 错误追踪与性能监控
    ├── rateLimit.js      # 🛡️ 请求限流
    ├── response.js       # 📡 标准化 HTTP 响应
    ├── security.js       # 🔒 CORS/CSP 安全头
    └── validation.js     # ✅ 输入验证
```

### 資料流架構

```mermaid
graph TD
    A[用户请求] --> B[worker.js]
    B --> C[router/handler.js]
    C --> D{路由类型}
    D -->|静态页面| E[ui/page.js]
    D -->|API请求| F[api/secrets/]
    D -->|OTP生成| G[otp/generator.js]
    F --> H[utils/validation.js]
    F --> I[Cloudflare KV]
    F --> J[utils/response.js]
    E --> K[用户界面]
    G --> K
    J --> K
```

## 📦 模組說明

### 1. 主入口模組 (`worker.js`)

**職責**: Cloudflare Worker的入口點，處理CORS和請求分發

**核心功能**:

- CORS預檢請求處理
- 請求路由分發
- 錯誤邊界處理
- 定時任務處理（scheduled handler）
- 資料雜湊校驗（SHA-256）

**關鍵程式碼**:

```javascript
export default {
	async fetch(request, env, ctx) {
		// 处理CORS预检请求
		const corsResponse = handleCORS(request);
		if (corsResponse) return corsResponse;

		// 分发到路由处理器
		return handleRequest(request, env);
	},

	async scheduled(event, env, ctx) {
		// 定时备份任务
	},
};
```

### 2. 路由處理模組 (`router/handler.js`)

**職責**: HTTP請求路由解析和分發

**路由規則**:

- `/` → 主頁面 (UI模組)
- `/setup` → 首次設定頁面
- `/api/setup`、`/api/login`、`/api/refresh-token` → 首次設定與認證
- `/api/secrets`、`/api/secrets/{id}`、`/api/secrets/batch`、`/api/secrets/export` → 金鑰管理
- `/api/backup`、`/api/backup/restore`、`/api/backup/export/{backupKey}` → 備份管理
- `/api/change-password`、`/api/settings` → 密碼與系統設定
- `/api/webdav/*`、`/api/s3/*`、`/api/onedrive/*`、`/api/gdrive/*` → 遠端備份目標
- `/api/favicon/{domain}` → Favicon 代理
- `/otp`、`/otp/{secret}` → 公開 OTP 介面

**核心功能**:

- URL路徑解析
- HTTP方法處理
- JWT認證驗證
- 404錯誤處理
- API路由分發

### 3. API模組 (`api/secrets/`)

**職責**: 金鑰資料的CRUD操作

**模組化組織**:

- `shared.js` - 共享工具（saveSecretsToKV, getAllSecrets）
- `crud.js` - CRUD操作（GET/POST/PUT/DELETE）
- `batch.js` - 批次匯入
- `backup.js` - 備份建立和列表
- `restore.js` - 備份恢復和匯出
- `otp.js` - OTP生成
- `index.js` - 統一匯出

**支持的操作**:

- `GET /api/secrets` - 取得所有金鑰
- `POST /api/secrets` - 新增新金鑰
- `PUT /api/secrets/{id}` - 更新金鑰
- `DELETE /api/secrets/{id}` - 刪除金鑰

**資料驗證**:

- Base32格式驗證
- 必填欄位檢查
- 重複性檢查

**錯誤處理**:

- 統一錯誤格式
- 詳細錯誤資訊
- HTTP狀態碼標準化

### 4. OTP生成模組 (`otp/generator.js`)

**職責**: TOTP/HOTP 演算法實現

**技術規範**:

- **TOTP (RFC 6238)**: 時間步長30秒，HMAC-SHA1/SHA256/SHA512
- **HOTP (RFC 4226)**: 基於計數器，HMAC-SHA1

支援 6 位或 8 位數字驗證碼，不支援 Steam Guard 的 5 位字元驗證碼。

**核心功能**:

- Base32金鑰解碼
- TOTP/HOTP演算法實現
- 時間同步處理
- OTPAuth URL生成

**演算法實現**:

```javascript
// TOTP核心算法
const counter = Math.floor(Date.now() / 1000 / 30);
const hmac = await crypto.subtle.sign('HMAC', key, counterBytes);
const offset = hmac[hmac.length - 1] & 0x0f;
const binary = ((hmac[offset] & 0x7f) << 24) | ...;
const otp = binary % 1000000;
```

### 5. UI模組 (`ui/`)

**職責**: 前端頁面生成和互動邏輯

**模組組成**:

- `page.js` - 主頁面HTML生成
- `setupPage.js` - 首次設定頁面
- `manifest.js` - PWA Manifest
- `serviceworker.js` - Service Worker（快取策略）
- `scripts/` - 核心互動指令碼和按需載入的匯入、匯出、備份、QR 碼及工具模組
- `styles/` - 主題變數、基礎元件、響應式佈局及 Fluent 2 頁面樣式

**前端 JavaScript 模組載入順序**:

1. `utils.js`、`state.js`、`time.js` - 通用函式、全域性狀態和校準時間
2. `auth.js`、`otp.js` - 認證和驗證碼計算/重新整理
3. `ui.js`、`search.js`、`settings.js` - 頁面互動、顯示控制和設定
4. `core.js`、`serviceAggregation.js` - 金鑰業務流程和服務分組
5. `pwa.js`、`moduleLoader.js`、`versionCheck.js` - PWA、按需模組和版本檢查

匯入、匯出、備份、QR 碼、Google 遷移和工具程式碼由 `moduleLoader.js` 按需載入；傳統完整模式則由 `scripts/index.js` 按依賴順序一次性拼接。

**Service Worker 快取策略**:

- **主頁** (`/`): 聯網優先；新頁面、恢復殼及必需主題素材全部準備好之後才推廣完整離線快照，網路成功不直接覆蓋上一套完整快照
- **懶載入模組** (`/modules/*.js?build=...`): 請求和響應使用同一 `buildId`；舊標籤頁只能使用對應構建的模組快取，缺失時提示先儲存編輯再重新整理
- **主題資源**: 私有素材需鑑權且不進入公共快取；已釋出不可變資源用於完整主題快照
- **Favicon 代理**: Cache First
- **CDN 庫** (jsQR, qrcode): 快取命中後後臺更新，首次請求使用 CORS 取得並快取
- **API 請求**（Favicon 代理除外）: 請求網路，不快取響應；支援的金鑰寫操作遇到網路錯誤時進入離線同步佇列，其他 API 返回錯誤
- **其他同源資源**: Network Only；網路錯誤時返回 503，無 Service Worker 快取回退
- **其他外部資源**: Network Only；網路錯誤時返回空 404，無 Service Worker 快取回退
- 構建身份由實際 Worker 產物的 SHA-256 生成，與展示版本和 `SW_VERSION` 分離。Service Worker 不在啟用時直接刪除舊快取；候選快照在 IndexedDB 中比較目標構建、外觀修訂號和候選代次後才能切換當前指標

**頁面結構**:

```
页面组件
├── 头部区域 (Logo)
├── 搜索区域 (实时搜索)
├── 显示控制 (智能聚合/平铺/排序)
├── 密钥列表 (卡片与服务分组)
├── 悬浮操作入口 (添加/扫描/导入/导出/设置)
└── 模态框 (密钥、工具、同步、还原和偏好设置)
```

#### 彈窗關閉約定

主頁面彈窗通過 `ui/scripts/modalDismissal.js` 統一處理使用者發起的關閉操作：

- 根節點必須宣告 `data-dialog-kind="form"`（包含輸入、待匯入內容）或 `data-dialog-kind="passive"`（展示、格式選擇等），用於判斷是否存在未儲存內容。所有彈窗都支援點選背景關閉，並複用關閉按鈕的處理；從彈窗內開始拖動到背景鬆開不會觸發關閉。
- 關閉按鈕使用 `.close-btn`，取消、完成及會離開當前表單的入口標記 `data-dialog-dismiss`。Esc 只處理最上層彈窗，並複用該彈窗的關閉按鈕；巢狀確認框的 Esc 表示取消確認。
- 有未儲存內容時，點選背景、關閉按鈕、取消和 Esc 均先確認；沒有未儲存內容時直接關閉。取消確認保留輸入，確認放棄後仍執行原來的關閉函式，負責攝像頭、計時器及匯入狀態等清理。儲存成功後的程式主動關閉不彈出放棄確認。
- 常規彈窗通過 `showModal()` / `hideModal()` 管理生命週期。自行建立或顯示的彈窗須配對呼叫 `trackModalOpen()` / `trackModalClosed()`；載入已有表單資料、儲存完成或清空表單後用 `markModalSaved()` 更新比較基準。不能在使用者仍有未儲存編輯時重置基準。
- 設定偏好自動儲存與密碼錶單分別判斷。關閉設定時等待最新一輪編輯的自動儲存；儲存失敗或密碼尚未提交時才詢問是否放棄。關閉等待上限為 5 秒，超時後允許確認關閉或繼續編輯，並明確說明關閉不會撤銷已提交的儲存。舊關閉流程停止等待後不能再為新編輯發起儲存。
- 動態遷移預覽切換語言時原位更新文本，保留節點、選擇和關閉會話，避免重建後蓋住正在等待的確認框。

行為迴歸測試位於 `tests/ui/modal-dismissal.test.js`。

#### 主題與外觀邊界

主題協議和素材規範化位於 `src/themes/`，權威儲存由 `src/storage/theme-store.js` 協調，使用現有 `SECRETS_STORE` 中的獨立 `appearance:v1` 物件。不要把外觀寫入金鑰的離線佇列，也不要將 KV 素材映象當作主題權威配置。

主程式擁有展示渲染器和動作回撥，主題僅宣告佈局、CSS 和靜態素材，不接收原始金鑰。預覽在無同源許可權的 sandbox iframe 中使用示例資料，不啟動實際認證、帳戶請求或驗證碼業務排程。頁面公開 `data-part` 與 `--2fa-*` 介面，內建主題和第三方主題使用同一協議。示例、繫結格式和預算見 [主題作者指南](THEMES.md)。

外觀編輯器只在記憶體中儲存當前草稿，不參與偏好設定自動儲存；編輯器開啟期間和在途請求必須阻止自動重新整理。站點名稱和 manifest 固定為 2FA，隨介面語言翻譯。

狀態變更先檢查 `operationId` 回執及請求摘要，再檢查 `expectedRevision`。重試成功請求返回原結果，跨裝置衝突返回 `409`，編輯器保留當前修改並提示重新載入。資源清理、配額預留、KV 映象補寫由主題物件和 DO alarm 處理，與金鑰物件隔離。

### 6. 工具模組 (`utils/`)

#### 認證模組 (`utils/auth.js`)

**職責**: JWT認證，PBKDF2密碼雜湊

**關鍵特性**:

- JWT tokens 儲存在 HttpOnly, Secure, SameSite=Strict cookies
- Token 預設有效期 30 天（可在設定中自定義），剩餘不足 7 天時自動續期
- 首次使用通過 `/setup` 設定密碼

#### 加密模組 (`utils/encryption.js`)

**職責**: AES-GCM 256位加密/解密

**關鍵特性**:

- 使用 Web Crypto API (`crypto.subtle`)
- 96位 IV + 128位認證標籤
- 金鑰為 256位（32位元組）base64編碼
- 加密資料格式: `__ENCRYPTED__<base64-encoded-json>`
- 自動檢測加密/明文資料

#### 備份模組 (`utils/backup.js`)

**職責**: 智慧備份管理

**策略**:

- **事件驅動**: 資料變更後自動觸發；有請求上下文時通過 `ctx.waitUntil()` 轉入後臺執行
- **定時任務**: 每天一次 cron 兜底檢查（僅在資料變化時通過 SHA-256 雜湊比較）
- **自動清理**: 保留最新100個備份

#### 限流模組 (`utils/rateLimit.js`)

**職責**: 滑動視窗限流

**預設**:

`RATE_LIMIT_PRESETS` 提供可複用配置，只有呼叫限流邏輯的處理器才應用相應限制，不能把預設視為所有端點的預設限額。各端點實際配置見 [API 參考的速率限制說明](API_REFERENCE.md#rate-limiting)。

#### 驗證模組 (`utils/validation.js`)

**職責**: 資料格式驗證和業務邏輯驗證

**驗證規則**:

- Base32格式: `[A-Z2-7]+=*$`
- 最小長度: 8字元
- 服務名稱: 非空字串
- 資料完整性檢查

#### 響應模組 (`utils/response.js`)

**職責**: 標準化HTTP響應格式

**響應型別**:

- JSON響應 (API資料)
- 錯誤響應 (統一錯誤格式)
- HTML響應 (頁面內容)
- 成功響應 (操作確認)

**標準格式**:

```javascript
// 成功响应
{
  "success": true,
  "data": {...},
  "message": "操作成功"
}

// 错误响应
{
  "error": "错误标题",
  "message": "详细错误信息",
  "timestamp": "2023-12-07T10:30:00.000Z"
}
```

## 🛠️ 開發環境

### 環境要求

- **Node.js**: >= 20.19.0，推薦使用當前 LTS
- **npm**: >= 8.0.0
- **Wrangler CLI**: >= 3.0.0
- **Cloudflare帳戶**: 用於部署和KV儲存

### 本地開發設定

1. **克隆專案**:

```bash
git clone <repository-url>
cd 2fa
```

2. **安裝依賴**:

```bash
npm install
```

3. **配置環境**:

```bash
# 登录Cloudflare
npx wrangler login

# 创建KV存储
npx wrangler kv namespace create SECRETS_KV
npx wrangler kv namespace create SECRETS_KV --preview
```

4. **啟動開發伺服器**:

```bash
npm run dev
# 指定本地端口
npm run dev -- --port 8787
```

開發、部署和單檔案釋出共用 `scripts/build-runtime.js`：esbuild 在記憶體中生成帶固定佔位符的完整 Worker，計算 SHA-256 後內嵌為 `buildId`。同一產物得到同一身份；程式碼改變時即使應用版本未變，構建身份也會改變。

`npm run dev` 監聽原始碼變更，更新 `.wrangler/runtime-dev-<进程号>.js`，使用每程序獨立的臨時 Wrangler 配置，原 `wrangler.toml` 保持只讀。`npm run deploy` 使用相同構建器並保留既有 KV／環境選擇規則；`npm run build` 在 `dist/worker.js` 和後設資料中寫入構建身份。

不要用直接 `wrangler dev` 的未打包原始碼模式驗證主題釋出或新版離線功能。缺少有效構建身份時只提供內建介面和全量指令碼，不偽造版本；使用專案入口或已打包單檔案驗證完整功能。

伺服器只提供當前構建的懶載入模組，並通過 `X-2FA-Build` 返回身份；不匹配的請求返回明確錯誤。構建迴歸需覆蓋“舊標籤頁在部署後首次載入模組”，以及兩個候選離線快照逆序完成的情況，確保不會執行錯配程式碼或將當前快照倒退。

### 開發工具配置

**VS Code推薦擴充功能**:

- ES6 String HTML
- Prettier
- ESLint
- Thunder Client (API測試)

**配置文件** (`.vscode/settings.json`):

```json
{
	"editor.formatOnSave": true,
	"editor.defaultFormatter": "esbenp.prettier-vscode",
	"files.associations": {
		"*.js": "javascript"
	}
}
```

## 📝 程式碼規範

### JavaScript規範

**模組匯入/匯出**:

```javascript
// ✅ 推荐 - 命名导出
export function functionName() {}
export const CONSTANT_NAME = 'value';

// ✅ 推荐 - 命名导入
import { specificFunction } from './module.js';

// ❌ 避免 - 默认导出 (除了Worker入口)
export default something;
```

**函式命名**:

```javascript
// ✅ 动词开头，驼峰命名
function handleRequest() {}
function validateData() {}
function createResponse() {}

// ✅ 布尔值返回用is/has开头
function isValidSecret() {}
function hasPermission() {}
```

**錯誤處理**:

```javascript
// ✅ 推荐 - 具体的错误信息
try {
	await operation();
} catch (error) {
	console.error('Operation failed:', error);
	return createErrorResponse('操作失败', error.message);
}

// ❌ 避免 - 忽略错误
try {
	await operation();
} catch (error) {
	// 不处理错误
}
```

**註釋規範**:

```javascript
/**
 * 函数描述
 * @param {Type} paramName - 参数描述
 * @returns {Type} 返回值描述
 */
function exampleFunction(paramName) {
	// 行内注释说明业务逻辑
	return result;
}
```

### CSS規範

**命名約定**:

```css
/* ✅ BEM命名方式 */
.secret-card {
}
.secret-card__header {
}
.secret-card__header--active {
}

/* ✅ 功能性类名 */
.btn-primary {
}
.text-center {
}
.hidden {
}
```

**響應式設計**:

```css
/* 移动优先设计 */
.component {
	/* 基础样式 */
}

@media (min-width: 481px) {
	.component {
		/* 平板样式 */
	}
}

@media (min-width: 1200px) {
	.component {
		/* 桌面样式 */
	}
}
```

### HTML規範

**語義化標籤**:

```html
<!-- ✅ 推荐 -->
<main class="content">
	<section class="secrets-list">
		<article class="secret-card">
			<header class="card-header">
				<h3>服务名称</h3>
			</header>
		</article>
	</section>
</main>
```

**無障礙設計**:

```html
<!-- ✅ 推荐 -->
<button aria-label="复制验证码" title="点击复制">
	<span aria-hidden="true">📋</span>
</button>

<input type="text" aria-describedby="help-text" />
<div id="help-text">输入帮助信息</div>
```

## 🔌 API設計

### RESTful API規範

**端點設計**:

```
GET    /api/secrets          # 获取所有密钥
POST   /api/secrets          # 创建新密钥
PUT    /api/secrets/{id}     # 更新密钥
DELETE /api/secrets/{id}     # 删除密钥
POST   /api/secrets/batch    # 批量导入
POST   /api/secrets/export   # 批量导出标准 TXT/JSON/CSV/HTML
GET    /api/backup           # 获取备份列表
POST   /api/backup           # 创建备份
POST   /api/backup/restore   # 预览/恢复备份
GET    /api/backup/export/{backupKey} # 导出备份
POST   /api/change-password  # 修改密码
GET    /api/settings         # 读取设置
POST   /api/settings         # 保存设置
GET    /otp/{secret}         # 公开 OTP（可加 ?format=json）
```

**請求格式**:

```javascript
// POST/PUT 请求体
{
  "name": "GitHub",           // 必填 - 服务名称
  "service": "user@email.com", // 可选 - 账户名称
  "secret": "JBSWY3DPEHPK3PXP" // 必填 - Base32密钥
}
```

**響應格式**:

```javascript
// 成功响应
{
  "id": "uuid-string",
  "name": "GitHub",
  "account": "user@email.com",
  "secret": "JBSWY3DPEHPK3PXP",
  "createdAt": "2023-12-07T10:30:00.000Z",
  "updatedAt": "2023-12-07T10:30:00.000Z"
}

// 错误响应
{
  "error": "验证失败",
  "message": "密钥格式无效，必须是有效的Base32格式",
  "timestamp": "2023-12-07T10:30:00.000Z"
}
```

### HTTP狀態碼規範

| 狀態碼 | 場景           | 說明                 |
| ------ | -------------- | -------------------- |
| 200    | GET成功        | 資料取得成功         |
| 201    | POST成功       | 資源建立成功         |
| 204    | PUT/DELETE成功 | 操作成功，無返回內容 |
| 400    | 請求錯誤       | 引數驗證失敗         |
| 401    | 未認證         | JWT token 缺失或過期 |
| 404    | 資源不存在     | 金鑰ID不存在         |
| 409    | 衝突           | 重複的服務和帳戶組合 |
| 429    | 請求過多       | 觸發限流             |
| 500    | 伺服器錯誤     | 內部處理錯誤         |

## 🗄️ 資料庫設計

### KV儲存結構

**主鍵設計**:

```
secrets → 存储所有密钥的数组（加密存储）
backup:<timestamp> → 备份数据
data_hash → 数据变更检测哈希
```

**資料模型**:

```javascript
// 密钥对象结构
{
  "id": "uuid-v4",              // 唯一标识符
  "name": "服务名称",            // 显示名称
  "account": "账户名称",         // 可选的账户信息
  "secret": "BASE32SECRET",     // Base32编码的密钥
  "type": "totp",               // 类型: totp/hotp
  "algorithm": "SHA1",          // 哈希算法
  "digits": 6,                  // OTP位数
  "period": 30,                 // 时间步长（秒）
  "createdAt": "ISO8601时间戳",  // 创建时间
  "updatedAt": "ISO8601时间戳"   // 更新时间
}

// 存储在KV中的数据结构（加密后）
// __ENCRYPTED__<base64-encoded-json>
// 解密后为数组:
[
  {密钥对象1},
  {密钥对象2},
  ...
]
```

### 資料操作模式

**讀取操作**:

```javascript
// 获取所有密钥（自动解密）
const secrets = await getAllSecrets(env);
```

**寫入操作**:

```javascript
// 保存所有密钥（自动加密 + 触发备份）
await saveSecretsToKV(env, secrets);
```

**資料遷移**:

```javascript
// 版本兼容性处理
function migrateSecrets(secrets) {
	return secrets.map((secret) => ({
		...secret,
		id: secret.id || generateUUID(),
		createdAt: secret.createdAt || new Date().toISOString(),
		updatedAt: secret.updatedAt || new Date().toISOString(),
	}));
}
```

## 🚀 部署

詳細的部署指南請參考 [部署文件](DEPLOYMENT.md)，包括：

- 一鍵部署（GitHub 按鈕）
- 命令行部署
- 自定義域名和環境變數配置

## 🧪 測試指南

### 測試框架

本專案使用 [Vitest](https://vitest.dev/) 作為測試框架。測試數量會隨功能增長，以 `npm test` 的當次輸出為準，避免在文件中維護易過期的固定數字。

### 執行測試

```bash
npm test              # 运行所有测试
npm run test:watch    # 监听模式（开发时使用）
npm run test:coverage # 生成覆盖率报告（V8 provider）
npm run test:ui       # Vitest UI 界面
```

### 測試目錄結構

測試檔案位於 `tests/` 目錄，按模組組織。覆蓋率排除了 `src/ui/**` 和 `src/worker.js`。

### 編寫測試

```javascript
import { describe, it, expect } from 'vitest';
import { yourFunction } from '../src/utils/yourModule.js';

describe('yourFunction', () => {
	it('should work correctly', () => {
		expect(yourFunction('input')).toBe('expected');
	});
});
```

### API測試

**使用curl測試**:

```bash
# 获取所有密钥（需要认证）
curl -b cookies.txt https://your-worker.workers.dev/api/secrets

# 添加新密钥
curl -b cookies.txt -X POST https://your-worker.workers.dev/api/secrets \
  -H "Content-Type: application/json" \
  -d '{"name":"Test","secret":"JBSWY3DPEHPK3PXP"}'
```

### 瀏覽器擴充功能開發與測試

Chrome、Edge 與 Firefox 的 Manifest V3 擴充功能原始碼位於 `extension/`，擴充功能版本、瀏覽器構建與 Worker 部署相互獨立。Firefox 使用 `extension/firefox/` 中的適配層和獨立構建，桌面版與 Android 版最低均為 153；僅支援普通標籤頁，桌面端還要求預設容器，不支援隱私標籤頁或桌面容器標籤頁。連線模式有 `session`（網頁登入）和 `offline`（網頁登入＋離線快取），預設使用 `session`。兩種模式都支援點選擴充功能、手動複製與填充、按頁面授權後的自動填充；快捷鍵填充僅用於桌面端。

網頁登入模式授予實例許可權後，後臺使用 `credentials: include`、`cache: no-store`、`redirect: error` 直接請求 `/api/secrets` 與 `/api/time`，在單次任務記憶體中計算 TOTP。此模式需要聯網；Cookie 過期後由使用者點選“開啟 2FA”重新登入，擴充功能不自動開頁或續期。

離線模式明確啟用後，使用同一網頁登入 API 同步帳戶與時間，也允許使用者點選“從 2FA 網頁恢復”，從已開啟、與當前實例完整 origin 相同的頂層網頁讀取 `2fa-secrets-cache` 和 `2fa-clock-sync-v1`。擴充功能在 `chrome.storage.local.offlineCache` 儲存當前實例的原始金鑰、時間戳與校時資訊，後臺本地計算 TOTP；關閉網頁、後臺重啟或瀏覽器重啟後仍可使用。快取解析與校時校驗複用 `src/shared/` 中的模組。

有快取時的滾動取碼、到期換碼和填充不請求網路，離線模式圖示使用已儲存的本地影像，缺失時顯示文字佔位。讀取帳戶列表遇到超過 5 分鐘的快取會嘗試同步，傳輸或伺服器暫時故障時保留舊快取並退避 30 秒；401/403 或無效帳戶響應清除快取。帳戶響應有效但校時失敗時仍更新帳戶列表；已有校準不可用或檢測到本機時間跳變時暫停取碼，直至重新同步。此前從未獲得校準資訊時，可使用本機時間並提示。

僅離線模式持久儲存種子，且沒有額外的密碼加密，採用與主網頁瀏覽器快取相同的信任模型。Chrome / Edge 的本地和會話儲存限制為 `TRUSTED_CONTEXTS`。Firefox 使用原生擴充功能儲存，`storage.local` 不提供這項訪問限制，`storage.session` 預設不向內容指令碼開放，詳見[Firefox 隱私說明](../extension/PRIVACY_FIREFOX.md)。網頁登入模式的完整金鑰列表只在後臺單次任務內處理，完成後釋放引用；傳給 Popup、服務分組和目標站點的資料均不包含種子。常規線上取碼不向實例網頁注入來源指令碼；離線模式的網頁快取讀取僅由使用者明確觸發。原管理登入和 Cookie 配置不變，也不增加 `cookies` 許可權。

擴充功能與主網頁快取是獨立副本，網頁退出登入或清除站點資料不自動清除擴充功能快取，斷網時無法立即執行服務端撤銷或接收帳戶修改。在已儲存的連線上關閉“允許離線使用”會立即刪除快取並切回 `session`；切換實例、切到 `session` 或撤銷實例主機許可權也清除快取。僅快取當前實例，不跨實例回退。使用方法與許可權說明見[擴充功能指南](BROWSER_EXTENSION.md)。

維護介面控制器時，請保持以下邊界：

- 彈窗入口組合帳戶展示、來源重新整理和授權流程；卡片預覽、重新整理計時器和授權狀態由各自模組管理，不通過共享可寫狀態物件相互修改。
- 設定頁的網站授權、帳戶繫結、搜尋和列表請求版本由網站設定控制器管理；連線表單與離線開關的儲存仍由連線入口編排。地址輸入始終可見，編輯狀態只表示未儲存的草稿；無草稿時主按鈕只檢查連線，有草稿時才儲存。輸入規範化由設定頁區域性介面卡補全協議，後臺仍要求規範的 origin。
- 目標頁面的 `automatic.js` 負責訪問、授權和帳戶流程；`automatic-panel.js` 只管理提示面板與使用者操作，`automatic-observation.js` 管理 DOM 觀察和頁面生命週期。面板不讀寫帳戶流程狀態，觀察模組暫停後可恢復，永久銷燬後不再啟動任務。
- 後臺的 `registration-controller.js` 共用指令碼註冊、頁面呼叫超時和失敗清理；自動填充與來源監視分別提供自己的授權作用域。常規配置未變化時不觸達頁面，實例、連線模式或路徑變化時更新相關來源。後臺首次恢復會保守停止地址不可見的舊指令碼；頁面呼叫失敗保留有界的記憶體重試記錄，不能把失敗當成永久完成。
- `START_FLOW` 與填充共用一次性請求的操作佇列；帳戶和圖示的網路維護不佔用該佇列。帳戶修訂與校時修訂分別檢查，時間變化時立即停用舊驗證碼。
- `chrome.permissions.request` 必須在原始點選呼叫棧中、首次 `await` 之前發起；後臺儲存授權意圖，以應對許可權提示關閉彈窗的情況。
- 模組負責釋放自己的監聽器、觀察器與計時器，非同步返回後再次檢查實例和操作是否仍有效。銷燬與頁面暫時隱藏分開處理，避免破壞瀏覽器前進／後退快取恢復。
- 填充期間的目標校驗只在同一次同步呼叫、沒有頁面回撥介入的相鄰檢查之間複用。發出 `beforeinput`、`input`、`change` 或原生寫值前使結果失效，每次事件後仍完整檢查目標；驗證碼時間檢查始終即時執行。不能依賴 MutationObserver 來跨事件快取判定，因為 CSSOM 和已有元素的 `attachShadow()` 也會改變可填充目標。

後臺工作流按以下職責組織，`workflow.js` 保留現有操作匯出，供訊息路由和自動填充呼叫；實現模組不得反向依賴這個入口：

| 模組                    | 職責                                                       |
| ----------------------- | ---------------------------------------------------------- |
| `workflow.js`           | 帳戶選擇、填充、複製的流程編排                             |
| `target-session.js`     | 捕獲目標文件與登入帳號，領取和消費一次性請求，準備輸入框   |
| `source-service.js`     | 線上／離線來源分發、取碼、有效期及來源版本校驗             |
| `offline-management.js` | 顯式同步、網頁快取匯入、停用快取、讀取快取狀態與圖示       |
| `configuration.js`      | 當前實例、來源許可權、連線模式和配置版本校驗               |
| `browser-access.js`     | 有超時的瀏覽器呼叫、文件訊息、來源標籤頁查詢和顯式開啟實例 |
| `errors.js`             | 統一錯誤型別與公開錯誤文案                                 |

配置寫入佇列仍由後臺入口管理，目標請求的記憶體領取記錄由 `target-session.js` 管理，快取寫入及來源版本仍由 `offline-source.js` 管理。移動流程時不要合併這些不同生命週期的狀態，也不要刪掉非同步邊界前後的複查。

帳戶搜尋、服務聚合及離線快取解析的共享邏輯位於 `src/shared/`，擴充功能直接匯入普通 ES 模組。主網頁繼續通過 `src/ui/scripts/` 介面卡生成內聯指令碼；介面卡只序列化自包含的函式或工廠，並顯式傳入配置，不單獨序列化依賴模組變數的函式。可序列化函式內部的具名函式採用物件方法語法，避免 Wrangler 預設保留函式名時注入外部輔助函式。`shared-browser-code.test.js` 驗證壓縮與保留函式名開關的四種組合，確保輸出網頁和直接匯入的行為一致。

```bash
# 构建 Chrome / Edge 的可侧载目录
npm run build:extension

# 独立构建 Firefox
node scripts/build-firefox-extension.js

# 扩展单元、协议、后台 API 与 DOM 测试
npm run test:extension

# 扩展专项覆盖率（只运行扩展测试，统计 extension/src 和 src/shared）
npm run test:extension:coverage

# 首次安装 E2E 所需的浏览器运行时
npx playwright install chromium

# 重新构建 Chrome / Edge 并运行 Chromium E2E
npm run test:extension:e2e

# 构建三个浏览器并打包发布用的安装包：dist/2fa-extension-{chrome,edge,firefox}-<扩展版本>.zip
npm run package:extension

# 项目回归和静态检查
npm test -- --run
npm run lint
```

擴充功能專項覆蓋率由 `vitest.extension.config.js` 執行，共用專案的測試初始化，只收集 `tests/extension/**/*.test.js`，統計 `extension/src/**/*.js` 和 `src/shared/**/*.js`。終端輸出覆蓋率摘要，報告儲存在 `coverage/extension/`：`index.html` 用於瀏覽，`coverage-summary.json` 和 `lcov.info` 用於工具整合。專案預設的 `npm run test:coverage` 也包含擴充功能及共享原始碼。

GitHub Actions 在 `main` 分支推送、PR 和手動觸發時執行 lint、擴充功能覆蓋率、Chrome／Edge 構建及瀏覽器 E2E，並上傳測試報告。CI 使用 Playwright Chromium，通過 `EXTENSION_E2E_SKIP_BRANDED=1` 跳過依賴本機 Chrome／Edge 安裝的冒煙測試；本地 E2E 預設包含這些測試，未安裝對應瀏覽器時會跳過。

Chrome / Edge 構建輸出為 `dist/extension/chrome` 與 `dist/extension/edge`，桌面端可從擴充功能管理頁選擇“載入已解壓的擴充功能程式”。Firefox 獨立構建輸出為 `dist/extension/firefox`，桌面端可在 `about:debugging#/runtime/this-firefox` 臨時載入其中的 `manifest.json`，瀏覽器重啟後需重新載入。Chrome / Edge 構建會重建 `dist/extension`，之後如需載入 Firefox 包，應重新執行 Firefox 構建命令。安裝、設定和快捷鍵操作見[擴充功能指南](BROWSER_EXTENSION.md)。程式碼變更後重新構建、在擴充功能管理頁重新載入，並重新整理目標標籤頁；無需為擴充功能保留或重新整理實例標籤頁。

測試覆蓋 TOTP 標準向量、API 與訊息校驗、快取和許可權邊界、帳戶匹配、輸入識別及導航競態。瀏覽器 E2E 使用本地測試頁面驗證線上取碼、離線快取、自動填充和會話恢復；`tests/extension/e2e/branded.spec.js` 使用原始構建檢查工具欄彈窗與 `activeTab` 填充。

當前瀏覽器 E2E 執行在桌面 Chromium / Chrome / Edge；將視口縮小到手機尺寸只驗證佈局，不代表 Android 實機通過。Firefox Android 適配已加入原始碼，尚未完成 Android 實機驗收，相容的商店新版待發布。Edge Android 已有使用者實測可用，但尚未加入 Android 自動化測試。

Firefox Android 的全屏擴充功能彈窗會遮住目標文件。手動填充由後臺核驗 Android 平臺、當前活動標籤頁，以及精確匹配的 `moz-extension://` 彈窗仍可見、擁有焦點和本次請求 nonce 後，才允許操作被彈窗遮住的文件；準備輸入框與傳送驗證碼前均重新核驗。此許可不適用於自動填充，也不能在傳送驗證碼時臨時升級，原有文件 ID、頁面路徑、登入帳戶與一次性 nonce 檢查繼續生效。安卓缺少 `cookieStoreId` 時必須先通過原生平臺檢測，桌面容器和隱私隔離不放寬；缺少快捷鍵與視窗 API 時分別跳過註冊、只啟用標籤頁。

Firefox Android 開發驗證需要安裝 Android Platform Tools，並在手機啟用 USB 除錯及 Firefox 的 USB 遠端除錯；連線手機、批准除錯後，用 `adb devices` 確認裝置。構建 Firefox 擴充功能後，可按實際裝置 ID 和 Firefox 應用包名執行：

```bash
npx web-ext run --target=firefox-android --source-dir=dist/extension/firefox --android-device=<设备ID> --firefox-apk=<Firefox应用包名>
```

瀏覽器版本須滿足 153；此流程供開發時臨時載入驗證，普通使用者應等待相容 Android 的商店簽名版本。實機驗收請記錄手機系統、瀏覽器版本和擴充功能版本，並使用專用測試帳戶完成：

1. 在普通標籤頁登入 HTTPS 測試實例，從瀏覽器擴充功能選單開啟設定並授權連線；關閉實例頁後仍可檢視和複製驗證碼。
2. 分別檢查“開啟 2FA”在實例頁已開啟和未開啟時的行為；在目標驗證碼頁面開啟全屏擴充功能彈窗，手動填充單框及分格驗證碼，並檢查無法定位時的提示與確認重試。填充進行中關閉彈窗、切換標籤頁或退到後臺，應停止向原目標傳送驗證碼。
3. 允許一次頁面自動填充，批准許可權後返回目標頁並重新訪問；確認只有已授權路徑自動填充，撤銷許可權後停止。Android 不驗收桌面快捷鍵。
4. 檢查窄屏、橫屏、軟鍵盤展開時的搜尋和底部操作；開啟離線使用並同步後斷網取碼，關閉離線使用後確認快取清除。
5. 確認隱私標籤頁不可使用擴充功能；桌面 Firefox 迴歸預設標籤頁、容器隔離及快捷鍵，避免 Android 適配放寬桌面限制。

自動化中的本地測試許可權和預授權不改變正式構建，也不能覆蓋原生許可權提示、鍵盤快捷鍵及所有真實網站的行為。瀏覽器或許可權邏輯變更後，應在目標瀏覽器檢查這些互動及真實 HTTPS 實例的連線。

所有測試使用專用測試種子，不應包含真實金鑰或帳戶列表。後端的 `GET /api/secrets` 使用同源 CORS、安全響應頭和 `no-store`，相關回歸測試位於 `tests/api/secrets-extension-headers.test.js`。

### 前端測試

**手動測試清單**:

- [ ] 頁面載入和渲染
- [ ] 金鑰增刪改查
- [ ] OTP即時更新
- [ ] QR 碼掃描功能
- [ ] 搜尋和過濾
- [ ] 批次匯入/匯出
- [ ] 主題切換
- [ ] 移動端適配
- [ ] PWA 安裝和離線功能

**瀏覽器相容性測試**:

- Chrome (最新版本)
- Firefox (最新版本)
- Safari (iOS/macOS)
- Edge (最新版本)

## ⚡ 效能最佳化

### 前端最佳化

**資源最佳化**:

- 內聯CSS和JavaScript (減少請求數，零外部依賴)
- 圖片使用Data URL或SVG
- 啟用Gzip壓縮

**渲染最佳化**:

```javascript
// 虚拟滚动 (大量密钥时)
function renderVisibleSecrets() {
	const visibleStart = Math.floor(scrollTop / itemHeight);
	const visibleEnd = Math.min(visibleStart + visibleCount, secrets.length);
	// 只渲染可见范围内的密钥卡片
}

// 防抖搜索
const searchDebounced = debounce(filterSecrets, 300);
```

**記憶體管理**:

```javascript
// 清理定时器
window.addEventListener('beforeunload', () => {
	Object.values(otpIntervals).forEach(clearInterval);
});

// 事件委托
document.addEventListener('click', (e) => {
	if (e.target.matches('.copy-btn')) {
		handleCopy(e.target.dataset.secretId);
	}
});
```

### 後端最佳化

**KV儲存最佳化**:

```javascript
// 批量操作
async function batchUpdateSecrets(operations) {
	// 一次性读取，批量处理，一次性写入
	const secrets = await getAllSecrets(env);
	operations.forEach((op) => applyOperation(secrets, op));
	await saveSecretsToKV(env, secrets);
}
```

**備份最佳化**:

```javascript
// SHA-256 哈希比较避免不必要的备份
// 哈希计算排除 createdAt/updatedAt 字段以避免误报
const currentHash = await generateDataHash(secrets);
const lastHash = await env.SECRETS_KV.get('data_hash');
if (currentHash !== lastHash) {
	await createBackup(env, secrets);
}
```

### 監控和分析

**效能指標**:

- 頁面載入時間 (< 2秒)
- API響應時間 (< 500ms)
- OTP生成時間 (< 100ms)
- 記憶體使用量 (< 50MB)

**日誌記錄**:

```javascript
// 结构化日志（使用 utils/logger.js）
const logger = getLogger(env);
logger.info('Operation completed', { duration: elapsed, operation: 'backup' });

// 错误追踪（使用 utils/monitoring.js）
monitoring.captureError(error, { operation: 'backup' });
```

## 🔧 故障排查

### 常見問題

**1. KV儲存問題**:

```javascript
// 问题: KV存储未正确配置
// 解决: 检查wrangler.toml配置
if (!env.SECRETS_KV) {
	throw new Error('SECRETS_KV binding not configured');
}
```

**2. CORS問題**:

```javascript
// 问题: 跨域请求被阻止
// 解决: 确保CORS头正确设置（见 utils/security.js）
headers: {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type'
}
```

**3. OTP時間同步問題**:

```javascript
// 问题: OTP与手机应用不匹配
// 解决: 检查服务器时间同步
const serverTime = Math.floor(Date.now() / 1000);
const expectedTime = Math.floor(serverTime / 30) * 30;
console.log('Server time alignment:', serverTime - expectedTime);
```

**4. 加密相關問題**:

```javascript
// 问题: 无法解密已有数据
// 解决: 确保 ENCRYPTION_KEY 未被更改
// 系统自动检测加密/明文数据，无需手动干预

// 问题: 修改数据后未触发备份
// 解决: 确保使用 saveSecretsToKV() 而非直接写入 KV
```

**5. 認證問題**:

```javascript
// 问题: JWT token 过期
// 解决: 前端使用 authenticatedFetch() 自动处理刷新

// 问题: 首次设置密码失败
// 解决: 检查密码复杂度要求（8位+大小写+数字+特殊字符）
```

### 除錯工具

**開發環境除錯**:

```bash
# 启动开发服务器（自动热重载）
npm run dev

# 实时查看 Worker 日志
npx wrangler tail
npx wrangler tail --format=pretty

# 过滤错误日志
npx wrangler tail --grep "ERROR"
```

**KV儲存檢查**:

```bash
# 查看KV数据
npx wrangler kv key list --namespace-id=your-namespace-id

# 获取特定键值
npx wrangler kv key get "secrets" --namespace-id=your-namespace-id
```

**生產環境監控**:

```bash
# 查看 Worker 实时日志（不带 --env 即生产环境，也就是 wrangler.toml 的顶层配置；开发环境加 --env development）
npx wrangler tail

# 检查密钥配置
npx wrangler secret list
```

## 📈 專案維護

### 版本管理

主程式版本由根目錄 `package.json` 管理；瀏覽器擴充功能使用 `extension/manifest.base.json` 的獨立版本，Chrome、Edge、Firefox 共用該版本。主程式的 `release:*` 命令不更新擴充功能版本。擴充功能釋出時需單獨遞增版本號，Chrome / Edge 執行 `npm run build:extension`，Firefox 執行 `node scripts/build-firefox-extension.js`；構建全部目標時按此順序執行。介面相容與執行依賴見[擴充功能指南](BROWSER_EXTENSION.md#版本与运行依赖)。

**語義化版本控制**:

- 主版本號: 不相容的API修改
- 次版本號: 向下相容的功能性新增
- 修訂號: 向下相容的問題修正

**釋出流程**:

根目錄 [README.md](../README.md) 是正體中文首頁，[English README](en/README.md) 位於 `docs/en/`。發版指令碼同步這兩份檔案的版本徽章。新版本的釋出說明建議同時提供英文和正體中文摘要，方便兩種語言的讀者查看更新與升級注意事項。

1. 在 `docs/releases/v<版本号>.md` 編寫本次釋出說明，包括功能、修復、升級方法和完整變更連結。GitHub Release 標題統一使用標籤名（如 `v1.9.0`），功能摘要放在說明正文；手動補發也遵循此規則。
2. 確認功能修改已提交，再執行 `npm run release:patch`、`npm run release:minor`、`npm run release:major` 或 `node scripts/release.js <版本号>`。除本次釋出說明與未暫存的本地 `wrangler.toml` 配置外，工作區須保持乾淨。指令碼先依次執行 `npm run lint`、全量測試、Worker 構建和擴充功能打包（`npm run package:extension`），與 **Publish release** 工作流的檢查相同，任一失敗即中止且不改動版本號；隨後同步版本檔案，把釋出說明一併提交併建立對應標籤；此時僅完成本地準備。`--skip-tests` 只跳過測試，lint 與構建照常執行。
3. 確認正式釋出後，按指令碼輸出執行 `git push --atomic origin HEAD v<版本号>`，只推送本次標籤。已單獨完成版本提交時，可先在該提交上建立對應標籤，再執行同樣的推送步驟。
4. 標籤推送觸發 **Publish release** 工作流，從該標籤原始碼執行檢查和測試、構建 `worker.js`、`worker.metadata.json` 與 `DEPLOY.md`，打包 Chrome、Edge、Firefox 擴充功能安裝包 `2fa-extension-<浏览器>-<扩展版本>.zip`，再使用對應版本說明建立 GitHub Release。六個附件上傳完成後才公開發布；推送標籤本身不代表 Release 已完成。
5. 檢查工作流結果及 [Releases](https://github.com/wuzf/2fa/releases) 頁面，確認版本說明、六個附件及最新版本標記正確。失敗時排查後重跑工作流；草稿可繼續上傳，已完整發布的版本不會被重複覆蓋，補發較舊版本也不會替換更高版本的最新標記。同時推送多個標籤時，各標籤的工作流並行執行、互不取消。釋出後，如果最新版本標記停在同批（前後兩分鐘內釋出）較低的版本上，工作流會把它移到同批最高的穩定版本；標記在其他版本上時視為手動設定，保持不變。重跑已釋出版本的工作流時，如果標記仍停在該版本上，也會補做這項檢查。

GitHub Release 與 Cloudflare 部署是獨立步驟，部署仍使用 `npm run deploy`。Release 工作流不修改 KV 或 Secrets，也不向 Chrome、Edge、Firefox 商店上傳擴充功能；Release 附帶的擴充功能安裝包供使用者手動安裝，商店版本仍需單獨提交。

### 依賴管理

**定期更新**:

```bash
# 检查过时的依赖
npm outdated

# 更新依赖
npm update

# 安全审计
npm audit
```

### 文件維護

**文件更新原則**:

- 程式碼變更同步更新文件
- API變更必須更新介面文件
- 新功能必須新增使用說明
- 定期審查文件的準確性

---

## 📞 技術支援

如有開發相關問題，請：

1. 查閱本文件和相關文件
2. 檢查專案的Issue列表
3. 提交詳細的Bug報告或功能請求

**相關文件**:

- **[架構詳解](ARCHITECTURE.md)** - 深入的架構設計和模式說明
- **[API 參考](API_REFERENCE.md)** - 完整的 API 端點文件
- **[部署指南](DEPLOYMENT.md)** - 部署和運維指南
- **[PWA 指南](PWA_GUIDE.md)** - PWA 安裝和離線功能

**貢獻指南**: 歡迎提交Pull Request來改進專案！

---
