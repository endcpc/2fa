/**
 * WebDAV 設定 API 端點
 * 提供多目標 WebDAV 設定的 CRUD 操作、啟用/停用切換和連線測試
 *
 * 所有寫操作介面使用 checkRateLimit + RATE_LIMIT_PRESETS.sensitive
 */

import {
	getWebDAVConfigs,
	saveWebDAVSingleConfig,
	deleteWebDAVSingleConfig,
	getWebDAVStatus,
	testWebDAVConnection,
} from '../utils/webdav.js';
import { getLogger } from '../utils/logger.js';
import { checkRateLimit, getClientIdentifier, createRateLimitResponse, RATE_LIMIT_PRESETS } from '../utils/rateLimit.js';
import { createJsonResponse, createErrorResponse } from '../utils/response.js';
import { validateRequest, webdavConfigSchema, toggleDestinationSchema } from '../utils/validation.js';

const MAX_ALLOWED = 5;

/**
 * 取得所有 WebDAV 設定
 * 密碼欄位返回空字串，附加 hasPassword 標記
 * 同時返回各目標的推送狀態
 */
export async function handleGetWebDAVConfigs(request, env) {
	const logger = getLogger(env);

	try {
		const configs = await getWebDAVConfigs(env);

		const destinations = await Promise.all(
			configs.map(async (c) => {
				const status = await getWebDAVStatus(env, c.id);
				return {
					id: c.id,
					name: c.name,
					enabled: c.enabled,
					config: {
						url: c.url,
						username: c.username,
						password: '',
						hasPassword: !!(c.password && c.password.length > 0),
						path: c.path || '/',
					},
					status: {
						lastSuccess: status.lastSuccess || null,
						lastError: status.lastError || null,
					},
					createdAt: c.createdAt,
				};
			}),
		);

		return createJsonResponse(
			{
				destinations,
				count: destinations.length,
				maxAllowed: MAX_ALLOWED,
			},
			200,
			request,
		);
	} catch (error) {
		logger.error('取得 WebDAV 設定失敗', { error: error.message }, error);
		return createErrorResponse('取得設定失敗', error.message, 500, request);
	}
}

/**
 * 儲存 WebDAV 設定（新增或更新）
 * body 含 id 時更新，不含 id 時新增
 * password 為空時保留已儲存的密碼
 */
export async function handleSaveWebDAVConfig(request, env) {
	const logger = getLogger(env);

	try {
		const clientIP = getClientIdentifier(request, 'ip');
		const rateLimitInfo = await checkRateLimit(clientIP, env, RATE_LIMIT_PRESETS.sensitive);

		if (!rateLimitInfo.allowed) {
			return createRateLimitResponse(rateLimitInfo, request);
		}

		const body = await validateRequest(webdavConfigSchema)(request);
		if (body instanceof Response) {
			return body;
		}

		// password 為空時保留舊密碼
		if (!body.password) {
			if (body.id) {
				// 更新已有設定：從已儲存的目標中找密碼
				const configs = await getWebDAVConfigs(env);
				const existing = configs.find((c) => c.id === body.id);
				if (existing && existing.password) {
					body.password = existing.password;
				} else {
					return createErrorResponse('請求驗證失敗', '密碼不能為空（無已儲存的設定）', 400, request);
				}
			} else {
				// 新增設定：首次必須提供密碼
				return createErrorResponse('請求驗證失敗', '首次設定時密碼不能為空', 400, request);
			}
		}

		const result = await saveWebDAVSingleConfig(env, body);

		if (!result.success) {
			return createErrorResponse('儲存設定失敗', result.error, 400, request);
		}

		logger.info('WebDAV 設定已儲存', {
			id: result.id,
			name: body.name,
			url: body.url,
			encrypted: result.encrypted,
		});

		const response = {
			success: true,
			message: 'WebDAV 設定已儲存',
			id: result.id,
			encrypted: result.encrypted,
		};

		if (result.warning) {
			response.warning = result.warning;
		}

		return createJsonResponse(response, 200, request);
	} catch (error) {
		logger.error('儲存 WebDAV 設定失敗', { error: error.message }, error);
		return createErrorResponse('儲存設定失敗', error.message, 500, request);
	}
}

/**
 * 刪除 WebDAV 設定
 * 通過 query param id 指定要刪除的目標
 */
export async function handleDeleteWebDAVConfig(request, env) {
	const logger = getLogger(env);

	try {
		const clientIP = getClientIdentifier(request, 'ip');
		const rateLimitInfo = await checkRateLimit(clientIP, env, RATE_LIMIT_PRESETS.sensitive);

		if (!rateLimitInfo.allowed) {
			return createRateLimitResponse(rateLimitInfo, request);
		}

		const url = new URL(request.url);
		const id = url.searchParams.get('id');

		if (!id) {
			return createErrorResponse('請求驗證失敗', '缺少目標 ID', 400, request);
		}

		const result = await deleteWebDAVSingleConfig(env, id);

		if (!result.success) {
			return createErrorResponse('刪除設定失敗', result.error, 404, request);
		}

		logger.info('WebDAV 設定已刪除', { id });

		return createJsonResponse(
			{
				success: true,
				message: 'WebDAV 設定已刪除',
			},
			200,
			request,
		);
	} catch (error) {
		logger.error('刪除 WebDAV 設定失敗', { error: error.message }, error);
		return createErrorResponse('刪除設定失敗', error.message, 500, request);
	}
}

/**
 * 測試 WebDAV 連線
 * password 為空時從已儲存的設定中讀取（需提供 id）
 */
export async function handleTestWebDAV(request, env) {
	const logger = getLogger(env);

	try {
		const clientIP = getClientIdentifier(request, 'ip');
		const rateLimitInfo = await checkRateLimit(clientIP, env, RATE_LIMIT_PRESETS.sensitive);

		if (!rateLimitInfo.allowed) {
			return createRateLimitResponse(rateLimitInfo, request);
		}

		const body = await validateRequest(webdavConfigSchema)(request);
		if (body instanceof Response) {
			return body;
		}

		// password 為空時從 KV 讀取已儲存的密碼
		if (!body.password) {
			if (body.id) {
				const configs = await getWebDAVConfigs(env);
				const existing = configs.find((c) => c.id === body.id);
				if (existing && existing.password) {
					body.password = existing.password;
				} else {
					return createErrorResponse('請求驗證失敗', '密碼不能為空（無已儲存的設定）', 400, request);
				}
			} else {
				return createErrorResponse('請求驗證失敗', '密碼不能為空', 400, request);
			}
		}

		logger.info('開始測試 WebDAV 連線', { url: body.url, path: body.path });
		const result = await testWebDAVConnection(body);

		if (result.success) {
			logger.info('WebDAV 連線測試成功', { method: result.method });
		} else {
			logger.warn('WebDAV 連線測試失敗', { message: result.message });
		}

		return createJsonResponse(result, result.success ? 200 : 400, request);
	} catch (error) {
		logger.error('測試 WebDAV 連線失敗', { error: error.message }, error);
		return createErrorResponse('測試連線失敗', error.message, 500, request);
	}
}

/**
 * 啟用/停用 WebDAV 目標
 */
export async function handleToggleWebDAV(request, env) {
	const logger = getLogger(env);

	try {
		const clientIP = getClientIdentifier(request, 'ip');
		const rateLimitInfo = await checkRateLimit(clientIP, env, RATE_LIMIT_PRESETS.sensitive);

		if (!rateLimitInfo.allowed) {
			return createRateLimitResponse(rateLimitInfo, request);
		}

		const body = await validateRequest(toggleDestinationSchema)(request);
		if (body instanceof Response) {
			return body;
		}

		const result = await saveWebDAVSingleConfig(env, { id: body.id, enabled: body.enabled });

		if (!result.success) {
			return createErrorResponse('操作失敗', result.error, 404, request);
		}

		logger.info('WebDAV 目標狀態已更新', { id: body.id, enabled: body.enabled });

		return createJsonResponse(
			{
				success: true,
				message: body.enabled ? '已啟用' : '已停用',
			},
			200,
			request,
		);
	} catch (error) {
		logger.error('切換 WebDAV 目標狀態失敗', { error: error.message }, error);
		return createErrorResponse('操作失敗', error.message, 500, request);
	}
}
