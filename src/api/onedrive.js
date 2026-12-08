/**
 * OneDrive configuration and OAuth API endpoints.
 */

import {
	buildOneDriveAuthorizeUrl,
	completeOneDriveAuthorization,
	exchangeOneDriveCode,
	fetchOneDriveProfile,
	getOneDriveConfigs,
	getOneDriveStatus,
	isOneDriveOAuthConfigured,
	saveOneDriveSingleConfig,
	testOneDriveConnectionById,
	deleteOneDriveSingleConfig,
} from '../utils/onedrive.js';
import {
	createOAuthPopupResponse,
	createOAuthState,
	consumeOAuthState,
	extractOAuthStatePreview,
	getOAuthRedirectBase,
} from '../utils/oauth.js';
import { getLogger } from '../utils/logger.js';
import { checkRateLimit, getClientIdentifier, createRateLimitResponse, RATE_LIMIT_PRESETS } from '../utils/rateLimit.js';
import { createJsonResponse, createErrorResponse } from '../utils/response.js';
import { validateRequest, cloudDriveConfigSchema, destinationIdSchema, toggleDestinationSchema } from '../utils/validation.js';

const MAX_ALLOWED = 5;

export async function handleGetOneDriveConfigs(request, env) {
	const logger = getLogger(env);

	try {
		const configs = await getOneDriveConfigs(env);
		const destinations = await Promise.all(
			configs.map(async (config) => {
				const status = await getOneDriveStatus(env, config.id);
				return {
					id: config.id,
					name: config.name,
					enabled: config.enabled,
					authorized: !!config.authorized,
					config: {
						folderPath: config.folderPath || '/2FA-Backups',
					},
					account: {
						displayName: config.accountDisplayName || '',
						email: config.accountEmail || '',
					},
					status: {
						lastSuccess: status.lastSuccess || null,
						lastError: status.lastError || null,
					},
					createdAt: config.createdAt,
				};
			}),
		);

		return createJsonResponse(
			{
				destinations,
				count: destinations.length,
				maxAllowed: MAX_ALLOWED,
				oauthConfigured: isOneDriveOAuthConfigured(env),
			},
			200,
			request,
		);
	} catch (error) {
		logger.error('取得 OneDrive 設定失敗', { error: error.message }, error);
		return createErrorResponse('取得設定失敗', error.message, 500, request);
	}
}

export async function handleSaveOneDriveConfig(request, env) {
	const logger = getLogger(env);

	try {
		const rateLimitResponse = await checkSensitiveRateLimit(request, env);
		if (rateLimitResponse) {
			return rateLimitResponse;
		}

		const body = await validateRequest(cloudDriveConfigSchema)(request);
		if (body instanceof Response) {
			return body;
		}

		if (!body.id) {
			const existing = await getOneDriveConfigs(env);
			if (existing.length >= MAX_ALLOWED) {
				return createErrorResponse('儲存設定失敗', `最多隻允許設定 ${MAX_ALLOWED} 個 OneDrive 目標`, 400, request);
			}
		}

		const result = await saveOneDriveSingleConfig(env, body);
		if (!result.success) {
			return createErrorResponse('儲存設定失敗', result.error, 400, request);
		}

		return createJsonResponse(
			{
				success: true,
				message: 'OneDrive 設定已儲存',
				id: result.id,
				encrypted: result.encrypted,
				warning: result.warning,
			},
			200,
			request,
		);
	} catch (error) {
		logger.error('儲存 OneDrive 設定失敗', { error: error.message }, error);
		return createErrorResponse('儲存設定失敗', error.message, 500, request);
	}
}

export async function handleDeleteOneDriveConfig(request, env) {
	const logger = getLogger(env);

	try {
		const rateLimitResponse = await checkSensitiveRateLimit(request, env);
		if (rateLimitResponse) {
			return rateLimitResponse;
		}

		const url = new URL(request.url);
		const id = url.searchParams.get('id');
		if (!id) {
			return createErrorResponse('請求驗證失敗', '缺少目標 ID', 400, request);
		}

		const result = await deleteOneDriveSingleConfig(env, id);
		if (!result.success) {
			return createErrorResponse('刪除設定失敗', result.error, 404, request);
		}

		return createJsonResponse(
			{
				success: true,
				message: 'OneDrive 設定已刪除',
			},
			200,
			request,
		);
	} catch (error) {
		logger.error('刪除 OneDrive 設定失敗', { error: error.message }, error);
		return createErrorResponse('刪除設定失敗', error.message, 500, request);
	}
}

export async function handleToggleOneDrive(request, env) {
	const logger = getLogger(env);

	try {
		const rateLimitResponse = await checkSensitiveRateLimit(request, env);
		if (rateLimitResponse) {
			return rateLimitResponse;
		}

		const body = await validateRequest(toggleDestinationSchema)(request);
		if (body instanceof Response) {
			return body;
		}

		const configs = await getOneDriveConfigs(env);
		const existing = configs.find((config) => config.id === body.id);
		if (!existing) {
			return createErrorResponse('操作失敗', '未找到指定的 OneDrive 目標', 404, request);
		}

		if (body.enabled && !existing.authorized) {
			return createErrorResponse('操作失敗', '請先完成 OneDrive 授權再啟用同步', 400, request);
		}

		const result = await saveOneDriveSingleConfig(env, { id: body.id, enabled: body.enabled });
		if (!result.success) {
			return createErrorResponse('操作失敗', result.error, 404, request);
		}

		return createJsonResponse(
			{
				success: true,
				message: body.enabled ? '已啟用' : '已停用',
			},
			200,
			request,
		);
	} catch (error) {
		logger.error('切換 OneDrive 狀態失敗', { error: error.message }, error);
		return createErrorResponse('操作失敗', error.message, 500, request);
	}
}

export async function handleStartOneDriveOAuth(request, env) {
	const logger = getLogger(env);

	try {
		const rateLimitResponse = await checkSensitiveRateLimit(request, env);
		if (rateLimitResponse) {
			return rateLimitResponse;
		}

		const body = await validateRequest(destinationIdSchema)(request);
		if (body instanceof Response) {
			return body;
		}

		if (!isOneDriveOAuthConfigured(env)) {
			return createErrorResponse('授權啟動失敗', '服務端未設定 OneDrive OAuth 憑據', 500, request);
		}

		const configs = await getOneDriveConfigs(env);
		const existing = configs.find((config) => config.id === body.id);
		if (!existing) {
			return createErrorResponse('授權啟動失敗', '未找到指定的 OneDrive 目標', 404, request);
		}

		const redirectUri = `${getOAuthRedirectBase(request, env)}/api/onedrive/oauth/callback`;
		const callbackOrigin = new URL(redirectUri).origin;
		const state = await createOAuthState(env, {
			provider: 'onedrive',
			configId: body.id,
			appOrigin: new URL(request.url).origin,
		});
		const authorizeUrl = buildOneDriveAuthorizeUrl(env, { redirectUri, state });

		return createJsonResponse(
			{
				success: true,
				authorizeUrl,
				callbackOrigin,
			},
			200,
			request,
		);
	} catch (error) {
		logger.error('啟動 OneDrive OAuth 失敗', { error: error.message }, error);
		return createErrorResponse('授權啟動失敗', error.message, 500, request);
	}
}

export async function handleOneDriveOAuthCallback(request, env) {
	const logger = getLogger(env);
	const url = new URL(request.url);
	const state = url.searchParams.get('state');
	const statePreview = await extractOAuthStatePreview(env, state, 'onedrive');
	let oauthState = null;
	let configId = statePreview?.configId || null;

	try {
		oauthState = await consumeOAuthState(env, state, 'onedrive');
		configId = oauthState.configId;
		const errorCode = url.searchParams.get('error');
		const errorDescription = url.searchParams.get('error_description');

		if (errorCode) {
			return createOAuthPopupResponse(request, {
				success: false,
				provider: 'onedrive',
				id: configId,
				appOrigin: oauthState.appOrigin,
				message: errorDescription || errorCode,
			});
		}

		const code = url.searchParams.get('code');
		if (!code) {
			throw new Error('缺少 OneDrive 授權 code');
		}

		const configs = await getOneDriveConfigs(env);
		const existing = configs.find((config) => config.id === configId);
		if (!existing) {
			throw new Error('對應的 OneDrive 目標不存在');
		}

		const redirectUri = `${getOAuthRedirectBase(request, env)}/api/onedrive/oauth/callback`;
		const tokenData = await exchangeOneDriveCode(env, { code, redirectUri });
		const profile = await fetchOneDriveProfile(tokenData.accessToken);
		const result = await completeOneDriveAuthorization(env, { id: configId, tokenData, profile });
		const testResult = await testOneDriveConnectionById(env, configId);

		if (!testResult.success) {
			return createOAuthPopupResponse(request, {
				success: true,
				severity: 'warning',
				provider: 'onedrive',
				id: configId,
				appOrigin: oauthState.appOrigin,
				message: result.warning ? `${testResult.message} ${result.warning}` : testResult.message,
			});
		}

		return createOAuthPopupResponse(request, {
			success: true,
			severity: 'success',
			provider: 'onedrive',
			id: configId,
			appOrigin: oauthState.appOrigin,
			message: result.warning ? `${testResult.message} ${result.warning}` : testResult.message,
		});
	} catch (error) {
		logger.error('處理 OneDrive OAuth 回撥失敗', { error: error.message }, error);
		return createOAuthPopupResponse(request, {
			success: false,
			provider: 'onedrive',
			id: configId || undefined,
			appOrigin: oauthState?.appOrigin || statePreview?.appOrigin,
			message: error.message || 'OneDrive 授權失敗',
		});
	}
}

async function checkSensitiveRateLimit(request, env) {
	const clientIP = getClientIdentifier(request, 'ip');
	const rateLimitInfo = await checkRateLimit(clientIP, env, RATE_LIMIT_PRESETS.sensitive);
	if (!rateLimitInfo.allowed) {
		return createRateLimitResponse(rateLimitInfo, request);
	}
	return null;
}
