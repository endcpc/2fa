/**
 * 路由處理器模組
 * 負責解析請求並分發到對應的處理函式
 */

// API 處理器
import { handleGenerateOTP, handleGetBackups, handleExportBackup, handleExportSecrets } from '../api/secrets/index.js';
import { readSettingsSnapshot, runSecretsOperation } from '../storage/secrets-store.js';
import { handleFaviconProxy } from '../api/favicon.js';
import { isAppearanceSafeMode } from '../ui/publicAppearance.js';
import {
	handleGetWebDAVConfigs,
	handleSaveWebDAVConfig,
	handleTestWebDAV,
	handleDeleteWebDAVConfig,
	handleToggleWebDAV,
} from '../api/webdav.js';
import { handleGetS3Configs, handleSaveS3Config, handleTestS3, handleDeleteS3Config, handleToggleS3 } from '../api/s3.js';
import {
	handleDeleteOneDriveConfig,
	handleGetOneDriveConfigs,
	handleOneDriveOAuthCallback,
	handleSaveOneDriveConfig,
	handleStartOneDriveOAuth,
	handleToggleOneDrive,
} from '../api/onedrive.js';
import {
	handleDeleteGoogleDriveConfig,
	handleGetGoogleDriveConfigs,
	handleGoogleDriveOAuthCallback,
	handleSaveGoogleDriveConfig,
	handleStartGoogleDriveOAuth,
	handleToggleGoogleDrive,
} from '../api/gdrive.js';
import { handleChangePassword } from '../api/password.js';
import { handleGetTime } from '../api/time.js';

// UI 頁面生成器
import { createMainPage } from '../ui/page.js';
import { createSetupPage } from '../ui/setupPage.js';
import { createManifest, createDefaultIcon } from '../ui/manifest.js';
import { createServiceWorker } from '../ui/serviceworker.js';
import { getModuleCode } from '../ui/scripts/index.js';
import { createRuntimeManifest } from '../ui/runtimeManifest.js';
import { createQrVendorResponse } from '../ui/qrVendors.js';

// 工具函式
import { createErrorResponse } from '../utils/response.js';
import {
	verifyAuthWithDetails,
	requiresAuth,
	createUnauthorizedResponse,
	handleLogin,
	handleLogout,
	handleRefreshToken,
	checkIfSetupRequired,
	handleFirstTimeSetup,
} from '../utils/auth.js';
import { createPreflightResponse } from '../utils/security.js';
import { getLogger } from '../utils/logger.js';
import {
	handleThemeRequest,
	handleThemeAssetRequest,
	handleThemePreviewRequest,
	revokeThemePreviewOwner,
	getPublicAppearance,
	createDefaultAppearance,
} from '../api/themes.js';
import { getBuildId } from '../utils/build.js';

/**
 * 處理HTTP請求的主要函式
 * @param {Request} request - HTTP請求物件
 * @param {Object} env - 環境變數物件，包含KV儲存
 * @param {Object} [ctx] - Cloudflare Workers 執行上下文
 * @returns {Response} HTTP響應
 */
export async function handleRequest(request, env, ctx) {
	const url = new URL(request.url);
	const method = request.method;
	const pathname = url.pathname;
	const logger = getLogger(env);

	try {
		if (pathname.startsWith('/vendor/')) {
			return createQrVendorResponse(request);
		}
		if (pathname.startsWith('/theme-preview/')) {
			return handleThemePreviewRequest(request, env);
		}
		if (pathname.startsWith('/theme-assets/') || pathname.startsWith('/theme-packages/')) {
			return handleThemeAssetRequest(request, env);
		}
		if (pathname === '/api/runtime-manifest' && url.searchParams.get('mode') === 'safe') {
			const buildId = getBuildId();
			if (method !== 'GET') {
				return new Response('Not found', { status: 404 });
			}
			if (!buildId || url.searchParams.get('build') !== buildId || url.searchParams.get('appearance') !== '0') {
				return createErrorResponse('应用版本已更新', '请刷新页面后重试', 409, request);
			}
			return createRuntimeManifest(request, { appearance: null, buildId, customCodes: [] });
		}
		// 時間校準介面必須在設定和認證檢查前處理，確保無需訪問 KV。
		if (pathname === '/api/time') {
			if (method === 'GET') {
				return handleGetTime(request);
			}
			const response = createErrorResponse('方法不允许', `不支持的HTTP方法: ${method}`, 405, request);
			response.headers.set('Allow', 'GET');
			return response;
		}

		// 🔧 首次設定路由（不需要認證）
		if (pathname === '/setup') {
			const safeMode = isAppearanceSafeMode(request);
			// 檢查是否需要首次設定
			const setupRequired = await checkIfSetupRequired(env);
			if (!setupRequired) {
				// 已完成設定，重定向到首頁
				return Response.redirect(new URL(safeMode ? '/?safeMode=1' : '/', request.url).toString(), 302);
			}
			return await createSetupPage(request, getBuildId() && !safeMode ? await getPublicAppearance(env) : null);
		}

		// 🔧 首次設定 API（不需要認證）
		if (pathname === '/api/setup' && method === 'POST') {
			return await handleFirstTimeSetup(request, env);
		}

		// 檢查是否需要首次設定
		const setupRequired = await checkIfSetupRequired(env);
		if (setupRequired && pathname === '/') {
			// 需要首次設定，重定向到設定頁面
			return Response.redirect(new URL(isAppearanceSafeMode(request) ? '/setup?safeMode=1' : '/setup', request.url).toString(), 302);
		}

		// 🔐 檢查是否需要身份驗證（使用詳細驗證以支援自動續期）
		let authDetails = null;
		if (requiresAuth(pathname)) {
			authDetails = await verifyAuthWithDetails(request, env);

			if (!authDetails || !authDetails.valid) {
				// 檢查是否未配置 KV 儲存
				if (!env.SECRETS_KV) {
					return createErrorResponse('服务未配置', '服务器未配置 KV 存储。请联系管理员配置 SECRETS_KV。', 503, request);
				}

				// 檢查是否未設定密碼
				const storedPasswordHash = await env.SECRETS_KV.get('user_password');
				if (!storedPasswordHash) {
					return createErrorResponse('未设置密码', '请访问 /setup 进行首次设置。', 503, request);
				}

				const response = createUnauthorizedResponse(null, request);
				if (pathname === '/api/secrets' && method === 'GET') {
					response.headers.set('Cache-Control', 'no-store');
				}
				return response;
			}

			// 📊 記錄認證詳情（用於自動續期）
			request.authDetails = authDetails;
		}

		if (
			pathname === '/api/themes' ||
			pathname.startsWith('/api/themes/') ||
			pathname === '/api/appearance' ||
			pathname.startsWith('/api/appearance/')
		) {
			if (!getBuildId() && !['GET', 'HEAD'].includes(method)) {
				return createErrorResponse('需要构建应用', '请通过 npm run dev 或 npm run deploy 启用主题发布。', 503, request);
			}
			return handleThemeRequest(request, env, ctx);
		}
		if (pathname === '/api/runtime-manifest' && method === 'GET') {
			const buildId = getBuildId();
			if (!buildId || url.searchParams.get('build') !== buildId) {
				return createErrorResponse('应用版本已更新', '请刷新页面后重试', 409, request);
			}
			const saved = await handleThemeRequest(new Request(new URL('/api/appearance', request.url)), env);
			if (!saved.ok) {
				return saved;
			}
			const { active: appearance } = await saved.json();
			const mode = appearance?.kind === 'app' ? 'app' : 'official';
			if (url.searchParams.get('appearance') !== String(appearance.revision) || url.searchParams.get('mode') !== mode) {
				return createErrorResponse('外观已更新', '请重新加载已保存外观后重试', 409, request);
			}
			let customCodes = [];
			try {
				customCodes = (await readSettingsSnapshot(env)).customCodes;
			} catch (error) {
				logger.warn('读取自定义代码失败，使用默认页面', { errorMessage: error.message });
			}
			return createRuntimeManifest(request, { appearance, buildId, customCodes });
		}

		// 靜態路由處理
		if (pathname === '/' || pathname === '') {
			const buildId = getBuildId();
			const safeMode = url.searchParams.get('safeMode') === '1' || url.searchParams.get('disableCustomCode') === '1';
			const readCustomCodes = async () => {
				try {
					return (await readSettingsSnapshot(env)).customCodes;
				} catch (error) {
					logger.warn('读取自定义代码失败，使用默认页面', { errorMessage: error.message });
					return [];
				}
			};
			// These independent inputs keep their own fallbacks. Recovery must not
			// start either read, even if saved code or appearance storage is broken.
			const [customCodes, appearance] = safeMode
				? [[], null]
				: await Promise.all([readCustomCodes(), buildId ? getPublicAppearance(env) : null]);
			return await createMainPage({ customCodes, appearance, buildId, safeMode, lazyLoad: Boolean(buildId) });
		}

		// PWA Manifest
		if (pathname === '/manifest.json') {
			const safeMode = url.searchParams.get('safeMode') === '1' || url.searchParams.get('disableCustomCode') === '1';
			const appearance = getBuildId() && !safeMode ? await getPublicAppearance(env) : createDefaultAppearance();
			return createManifest(request, appearance);
		}

		// Service Worker
		if (pathname === '/sw.js') {
			return createServiceWorker(env);
		}

		// PWA 圖示（使用預設SVG圖示）
		if (pathname === '/icon-192.png' || pathname === '/icon-512.png') {
			const size = pathname.includes('512') ? 512 : 192;
			return createDefaultIcon(size);
		}

		// 瀏覽器自動請求 /favicon.ico —— 複用 192 預設圖示避免 404
		if (pathname === '/favicon.ico') {
			return createDefaultIcon(32);
		}

		// 懶載入模組路由（需要認證）
		if (pathname.startsWith('/modules/')) {
			const moduleName = pathname.substring(9).replace('.js', ''); // 去掉 '/modules/' 和 '.js'
			const allowedModules = ['import', 'export', 'backup', 'qrcode', 'tools', 'googleMigration', 'appearance'];

			if (!allowedModules.includes(moduleName)) {
				return createErrorResponse('模块未找到', `不存在的模块: ${moduleName}`, 404, request);
			}
			const buildId = getBuildId();
			if (!buildId || url.searchParams.get('build') !== buildId) {
				const response = createErrorResponse('应用版本已更新', '请保留未保存内容，刷新页面后再使用此功能。', 409, request);
				response.headers.set('Cache-Control', 'no-store');
				response.headers.set('X-2FA-Build', buildId);
				return response;
			}

			try {
				const moduleCode = getModuleCode(moduleName);
				// 生產啟用長快取（wrangler.toml 頂層 [vars] 預設 ENVIRONMENT=production）。
				// 本地 hostname 兜底：即便使用者跳過 `--env development` 直接跑 `wrangler dev`，
				// localhost 場景也不應拿到長快取，防止改程式碼時模組仍命中舊版本
				const isLocalHost = url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '0.0.0.0';
				const isProd = !isLocalHost && env?.ENVIRONMENT === 'production';
				return new Response(moduleCode, {
					headers: {
						'Content-Type': 'application/javascript; charset=utf-8',
						'X-2FA-Build': buildId,
						'Cache-Control': isProd ? 'public, max-age=3600' : 'no-cache, no-store, must-revalidate',
						'Access-Control-Allow-Origin': '*',
					},
				});
			} catch (error) {
				logger.error(`加载模块 ${moduleName} 失败`, { errorMessage: error.message }, error);
				return createErrorResponse('模块加载失败', error.message, 500, request);
			}
		}

		// 登入路由
		if (pathname === '/api/login' && method === 'POST') {
			return await handleLogin(request, env);
		}

		// 退出登入路由
		if (pathname === '/api/logout' && method === 'POST') {
			const response = await handleLogout(request, env);
			if (response.ok) {
				try {
					request.authDetails = await verifyAuthWithDetails(request, env);
					await revokeThemePreviewOwner(request, env);
				} catch {
					logger.warn('退出登录后主题预览撤销暂时不可用，将在固定期限内过期');
				}
			}
			return response;
		}

		// Token 刷新路由
		if (pathname === '/api/refresh-token' && method === 'POST') {
			return await handleRefreshToken(request, env);
		}

		// API路由處理
		if (pathname.startsWith('/api/')) {
			const response = await handleApiRequest(pathname, method, request, env, ctx);

			// 🔄 自動續期：如果 Token 剩餘時間 < 7天，在響應頭中新增標記
			if (request.authDetails && request.authDetails.needsRefresh) {
				const newResponse = new Response(response.body, response);
				newResponse.headers.set('X-Token-Refresh-Needed', 'true');
				newResponse.headers.set('X-Token-Remaining-Days', request.authDetails.remainingDays.toFixed(2));

				logger.info('Token 即将过期，建议客户端刷新', {
					remainingDays: request.authDetails.remainingDays.toFixed(2),
				});

				return newResponse;
			}

			return response;
		}

		// OTP生成路由（支援高階引數）
		// 處理 /otp（顯示使用說明）
		if (pathname === '/otp') {
			return await handleGenerateOTP('', request, env);
		}

		// 處理 /otp/{secret}（生成OTP）
		if (pathname.startsWith('/otp/')) {
			// 解碼以正確處理 URL 編碼的字元（如 Base32 padding '=' → '%3D'）
			let secret;
			try {
				secret = decodeURIComponent(pathname.substring(5));
			} catch {
				secret = pathname.substring(5); // 解碼失敗則用原值，由後續 validateBase32 報錯
			}
			return await handleGenerateOTP(secret, request, env);
		}

		// 404處理
		return createErrorResponse('页面未找到', '请求的页面不存在', 404, request);
	} catch (error) {
		logger.error(
			'请求处理失败',
			{
				method,
				pathname,
				errorMessage: error.message,
			},
			error,
		);
		return createErrorResponse('服务器错误', '请求处理失败，请稍后重试', 500, request);
	}
}

/**
 * 處理API請求
 * @param {string} pathname - 請求路徑
 * @param {string} method - HTTP方法
 * @param {Request} request - HTTP請求物件
 * @param {Object} env - 環境變數物件
 * @param {Object} [ctx] - Cloudflare Workers 執行上下文
 * @returns {Response} HTTP響應
 */
async function handleApiRequest(pathname, method, request, env, ctx) {
	// 金鑰管理API
	if (pathname === '/api/secrets') {
		switch (method) {
			case 'GET':
				return runSecretsOperation('secrets.list', request, env, ctx);
			case 'POST':
				return runSecretsOperation('secrets.add', request, env, ctx);
			default:
				return createErrorResponse('方法不允许', `不支持的HTTP方法: ${method}`, 405, request);
		}
	}

	// 批次匯入API（必須在 /api/secrets/{id} 之前匹配）
	if (pathname === '/api/secrets/batch') {
		if (method === 'POST') {
			return runSecretsOperation('secrets.batch', request, env, ctx);
		}
		return createErrorResponse('方法不允许', `不支持的HTTP方法: ${method}`, 405, request);
	}

	// 單個金鑰操作API
	if (pathname === '/api/secrets/export') {
		if (method === 'POST') {
			return handleExportSecrets(request, env);
		}
		return createErrorResponse('方法不允许', `不支持的HTTP方法: ${method}`, 405, request);
	}

	// 回滾舊版本前顯式壓實HOTP sidecar（受統一API認證保護）
	if (pathname === '/api/secrets/counters/compact') {
		if (method === 'POST') {
			return runSecretsOperation('secrets.compact', request, env, ctx);
		}
		return createErrorResponse('方法不允许', `不支持的HTTP方法: ${method}`, 405, request);
	}

	// HOTP 計數器遞增API（必須在 /api/secrets/{id} 之前匹配）
	if (/^\/api\/secrets\/[^/]+\/counter$/.test(pathname)) {
		if (method === 'POST') {
			return runSecretsOperation('secrets.counter', request, env, ctx);
		}
		return createErrorResponse('方法不允许', `不支持的HTTP方法: ${method}`, 405, request);
	}

	if (pathname.startsWith('/api/secrets/')) {
		const secretId = pathname.substring('/api/secrets/'.length);
		if (!secretId) {
			return createErrorResponse('无效路径', '缺少密钥ID', 400, request);
		}
		if (secretId.includes('/')) {
			return createErrorResponse('API未找到', '请求的API端点不存在', 404, request);
		}

		switch (method) {
			case 'PUT':
				return runSecretsOperation('secrets.update', request, env, ctx);
			case 'DELETE':
				return runSecretsOperation('secrets.delete', request, env, ctx);
			default:
				return createErrorResponse('方法不允许', `不支持的HTTP方法: ${method}`, 405, request);
		}
	}

	// 備份管理API
	if (pathname === '/api/backup') {
		switch (method) {
			case 'POST':
				return runSecretsOperation('backup.create', request, env, ctx);
			case 'GET':
				return handleGetBackups(request, env, ctx);
			default:
				return createErrorResponse('方法不允许', `不支持的HTTP方法: ${method}`, 405, request);
		}
	}

	// 恢復備份API
	if (pathname === '/api/backup/restore') {
		if (method === 'POST') {
			return runSecretsOperation('backup.restore', request, env, ctx);
		}
		return createErrorResponse('方法不允许', `不支持的HTTP方法: ${method}`, 405, request);
	}

	// 匯出備份API
	if (pathname.startsWith('/api/backup/export/')) {
		if (method === 'GET') {
			const backupKey = pathname.replace('/api/backup/export/', '');
			return handleExportBackup(request, env, backupKey);
		}
		return createErrorResponse('方法不允许', `不支持的HTTP方法: ${method}`, 405, request);
	}

	// 修改密碼 API
	if (pathname === '/api/change-password') {
		if (method === 'POST') {
			return handleChangePassword(request, env);
		}
		return createErrorResponse('方法不允许', `不支持的HTTP方法: ${method}`, 405, request);
	}

	// 系統設定 API
	if (pathname === '/api/settings') {
		switch (method) {
			case 'GET':
				return runSecretsOperation('settings.get', request, env, ctx);
			case 'POST':
				return runSecretsOperation('settings.save', request, env, ctx);
			default:
				return createErrorResponse('方法不允许', `不支持的HTTP方法: ${method}`, 405, request);
		}
	}

	// WebDAV 配置 API
	if (pathname === '/api/webdav/config') {
		switch (method) {
			case 'GET':
				return handleGetWebDAVConfigs(request, env);
			case 'POST':
				return handleSaveWebDAVConfig(request, env);
			case 'DELETE':
				return handleDeleteWebDAVConfig(request, env);
			default:
				return createErrorResponse('方法不允许', `不支持的HTTP方法: ${method}`, 405, request);
		}
	}
	if (pathname === '/api/webdav/test') {
		if (method === 'POST') {
			return handleTestWebDAV(request, env);
		}
		return createErrorResponse('方法不允许', `不支持的HTTP方法: ${method}`, 405, request);
	}
	if (pathname === '/api/webdav/toggle') {
		if (method === 'POST') {
			return handleToggleWebDAV(request, env);
		}
		return createErrorResponse('方法不允许', `不支持的HTTP方法: ${method}`, 405, request);
	}

	// S3 配置 API
	if (pathname === '/api/s3/config') {
		switch (method) {
			case 'GET':
				return handleGetS3Configs(request, env);
			case 'POST':
				return handleSaveS3Config(request, env);
			case 'DELETE':
				return handleDeleteS3Config(request, env);
			default:
				return createErrorResponse('方法不允许', `不支持的HTTP方法: ${method}`, 405, request);
		}
	}
	if (pathname === '/api/s3/test') {
		if (method === 'POST') {
			return handleTestS3(request, env);
		}
		return createErrorResponse('方法不允许', `不支持的HTTP方法: ${method}`, 405, request);
	}
	if (pathname === '/api/s3/toggle') {
		if (method === 'POST') {
			return handleToggleS3(request, env);
		}
		return createErrorResponse('方法不允许', `不支持的HTTP方法: ${method}`, 405, request);
	}

	// OneDrive 配置 API
	if (pathname === '/api/onedrive/config') {
		switch (method) {
			case 'GET':
				return handleGetOneDriveConfigs(request, env);
			case 'POST':
				return handleSaveOneDriveConfig(request, env);
			case 'DELETE':
				return handleDeleteOneDriveConfig(request, env);
			default:
				return createErrorResponse('方法不允许', `不支持的HTTP方法: ${method}`, 405, request);
		}
	}
	if (pathname === '/api/onedrive/toggle') {
		if (method === 'POST') {
			return handleToggleOneDrive(request, env);
		}
		return createErrorResponse('方法不允许', `不支持的HTTP方法: ${method}`, 405, request);
	}
	if (pathname === '/api/onedrive/oauth/start') {
		if (method === 'POST') {
			return handleStartOneDriveOAuth(request, env);
		}
		return createErrorResponse('方法不允许', `不支持的HTTP方法: ${method}`, 405, request);
	}
	if (pathname === '/api/onedrive/oauth/callback') {
		if (method === 'GET') {
			return handleOneDriveOAuthCallback(request, env);
		}
		return createErrorResponse('方法不允许', `不支持的HTTP方法: ${method}`, 405, request);
	}

	// Google Drive 配置 API
	if (pathname === '/api/gdrive/config') {
		switch (method) {
			case 'GET':
				return handleGetGoogleDriveConfigs(request, env);
			case 'POST':
				return handleSaveGoogleDriveConfig(request, env);
			case 'DELETE':
				return handleDeleteGoogleDriveConfig(request, env);
			default:
				return createErrorResponse('方法不允许', `不支持的HTTP方法: ${method}`, 405, request);
		}
	}
	if (pathname === '/api/gdrive/toggle') {
		if (method === 'POST') {
			return handleToggleGoogleDrive(request, env);
		}
		return createErrorResponse('方法不允许', `不支持的HTTP方法: ${method}`, 405, request);
	}
	if (pathname === '/api/gdrive/oauth/start') {
		if (method === 'POST') {
			return handleStartGoogleDriveOAuth(request, env);
		}
		return createErrorResponse('方法不允许', `不支持的HTTP方法: ${method}`, 405, request);
	}
	if (pathname === '/api/gdrive/oauth/callback') {
		if (method === 'GET') {
			return handleGoogleDriveOAuthCallback(request, env);
		}
		return createErrorResponse('方法不允许', `不支持的HTTP方法: ${method}`, 405, request);
	}

	// Favicon 代理 API（不需要認證，公開訪問）
	if (pathname.startsWith('/api/favicon/')) {
		if (method === 'GET') {
			const domain = pathname.replace('/api/favicon/', '');
			return handleFaviconProxy(request, env, domain);
		}
		return createErrorResponse('方法不允许', `不支持的HTTP方法: ${method}`, 405, request);
	}

	// 未知API路徑
	return createErrorResponse('API未找到', '请求的API端点不存在', 404, request);
}

/**
 * 處理CORS預檢請求
 * @param {Request} request - HTTP請求物件
 * @returns {Response|null} CORS響應或 null
 */
export function handleCORS(request) {
	return createPreflightResponse(request);
}
