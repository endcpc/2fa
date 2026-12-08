/**
 * S3 設定 API 端點
 * 提供多目標 S3 相容儲存設定的 CRUD 操作、啟用/停用切換和連線測試
 *
 * 所有寫操作介面使用 checkRateLimit + RATE_LIMIT_PRESETS.sensitive
 */

import { getS3Configs, saveS3SingleConfig, deleteS3SingleConfig, getS3Status, testS3Connection } from '../utils/s3.js';
import { getLogger } from '../utils/logger.js';
import { checkRateLimit, getClientIdentifier, createRateLimitResponse, RATE_LIMIT_PRESETS } from '../utils/rateLimit.js';
import { createJsonResponse, createErrorResponse } from '../utils/response.js';
import { validateRequest, s3ConfigSchema, toggleDestinationSchema } from '../utils/validation.js';

const MAX_ALLOWED = 5;

/**
 * 取得所有 S3 設定
 * secretAccessKey 欄位返回空字串，附加 hasSecretKey 標記
 * 同時返回各目標的推送狀態
 */
export async function handleGetS3Configs(request, env) {
	const logger = getLogger(env);

	try {
		const configs = await getS3Configs(env);

		const destinations = await Promise.all(
			configs.map(async (c) => {
				const status = await getS3Status(env, c.id);
				return {
					id: c.id,
					name: c.name,
					enabled: c.enabled,
					config: {
						endpoint: c.endpoint,
						bucket: c.bucket,
						region: c.region || 'auto',
						accessKeyId: c.accessKeyId,
						secretAccessKey: '',
						hasSecretKey: !!(c.secretAccessKey && c.secretAccessKey.length > 0),
						prefix: c.prefix || '',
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
		logger.error('取得 S3 設定失敗', { error: error.message }, error);
		return createErrorResponse('取得設定失敗', error.message, 500, request);
	}
}

/**
 * 儲存 S3 設定（新增或更新）
 * body 含 id 時更新，不含 id 時新增
 * secretAccessKey 為空時保留已儲存的金鑰
 */
export async function handleSaveS3Config(request, env) {
	const logger = getLogger(env);

	try {
		const clientIP = getClientIdentifier(request, 'ip');
		const rateLimitInfo = await checkRateLimit(clientIP, env, RATE_LIMIT_PRESETS.sensitive);

		if (!rateLimitInfo.allowed) {
			return createRateLimitResponse(rateLimitInfo, request);
		}

		const body = await validateRequest(s3ConfigSchema)(request);
		if (body instanceof Response) {
			return body;
		}

		// secretAccessKey 為空時保留舊金鑰
		if (!body.secretAccessKey) {
			if (body.id) {
				const configs = await getS3Configs(env);
				const existing = configs.find((c) => c.id === body.id);
				if (existing && existing.secretAccessKey) {
					body.secretAccessKey = existing.secretAccessKey;
				} else {
					return createErrorResponse('請求驗證失敗', 'Secret Access Key 不能為空（無已儲存的設定）', 400, request);
				}
			} else {
				return createErrorResponse('請求驗證失敗', '首次設定時 Secret Access Key 不能為空', 400, request);
			}
		}

		const result = await saveS3SingleConfig(env, body);

		if (!result.success) {
			return createErrorResponse('儲存設定失敗', result.error, 400, request);
		}

		logger.info('S3 設定已儲存', {
			id: result.id,
			name: body.name,
			endpoint: body.endpoint,
			bucket: body.bucket,
			encrypted: result.encrypted,
		});

		const response = {
			success: true,
			message: 'S3 設定已儲存',
			id: result.id,
			encrypted: result.encrypted,
		};

		if (result.warning) {
			response.warning = result.warning;
		}

		return createJsonResponse(response, 200, request);
	} catch (error) {
		logger.error('儲存 S3 設定失敗', { error: error.message }, error);
		return createErrorResponse('儲存設定失敗', error.message, 500, request);
	}
}

/**
 * 刪除 S3 設定
 * 通過 query param id 指定要刪除的目標
 */
export async function handleDeleteS3Config(request, env) {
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

		const result = await deleteS3SingleConfig(env, id);

		if (!result.success) {
			return createErrorResponse('刪除設定失敗', result.error, 404, request);
		}

		logger.info('S3 設定已刪除', { id });

		return createJsonResponse(
			{
				success: true,
				message: 'S3 設定已刪除',
			},
			200,
			request,
		);
	} catch (error) {
		logger.error('刪除 S3 設定失敗', { error: error.message }, error);
		return createErrorResponse('刪除設定失敗', error.message, 500, request);
	}
}

/**
 * 測試 S3 連線
 * secretAccessKey 為空時從已儲存的設定中讀取（需提供 id）
 */
export async function handleTestS3(request, env) {
	const logger = getLogger(env);

	try {
		const clientIP = getClientIdentifier(request, 'ip');
		const rateLimitInfo = await checkRateLimit(clientIP, env, RATE_LIMIT_PRESETS.sensitive);

		if (!rateLimitInfo.allowed) {
			return createRateLimitResponse(rateLimitInfo, request);
		}

		const body = await validateRequest(s3ConfigSchema)(request);
		if (body instanceof Response) {
			return body;
		}

		// secretAccessKey 為空時從 KV 讀取已儲存的金鑰
		if (!body.secretAccessKey) {
			if (body.id) {
				const configs = await getS3Configs(env);
				const existing = configs.find((c) => c.id === body.id);
				if (existing && existing.secretAccessKey) {
					body.secretAccessKey = existing.secretAccessKey;
				} else {
					return createErrorResponse('請求驗證失敗', 'Secret Access Key 不能為空（無已儲存的設定）', 400, request);
				}
			} else {
				return createErrorResponse('請求驗證失敗', 'Secret Access Key 不能為空', 400, request);
			}
		}

		logger.info('開始測試 S3 連線', { endpoint: body.endpoint, bucket: body.bucket });
		const result = await testS3Connection(body);

		if (result.success) {
			logger.info('S3 連線測試成功');
		} else {
			logger.warn('S3 連線測試失敗', { message: result.message });
		}

		return createJsonResponse(result, result.success ? 200 : 400, request);
	} catch (error) {
		logger.error('測試 S3 連線失敗', { error: error.message }, error);
		return createErrorResponse('測試連線失敗', error.message, 500, request);
	}
}

/**
 * 啟用/停用 S3 目標
 */
export async function handleToggleS3(request, env) {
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

		const result = await saveS3SingleConfig(env, { id: body.id, enabled: body.enabled });

		if (!result.success) {
			return createErrorResponse('操作失敗', result.error, 404, request);
		}

		logger.info('S3 目標狀態已更新', { id: body.id, enabled: body.enabled });

		return createJsonResponse(
			{
				success: true,
				message: body.enabled ? '已啟用' : '已停用',
			},
			200,
			request,
		);
	} catch (error) {
		logger.error('切換 S3 目標狀態失敗', { error: error.message }, error);
		return createErrorResponse('操作失敗', error.message, 500, request);
	}
}
