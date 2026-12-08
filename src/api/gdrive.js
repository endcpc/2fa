/**
 * Google Drive configuration and OAuth API endpoints.
 */

import {
	buildGoogleDriveAuthorizeUrl,
	completeGoogleDriveAuthorization,
	exchangeGoogleDriveCode,
	fetchGoogleDriveProfile,
	getGoogleDriveConfigs,
	getGoogleDriveStatus,
	isGoogleDriveOAuthConfigured,
	saveGoogleDriveSingleConfig,
	testGoogleDriveConnectionById,
	deleteGoogleDriveSingleConfig,
} from '../utils/gdrive.js';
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

export async function handleGetGoogleDriveConfigs(request, env) {
	const logger = getLogger(env);

	try {
		const configs = await getGoogleDriveConfigs(env);
		const destinations = await Promise.all(
			configs.map(async (config) => {
				const status = await getGoogleDriveStatus(env, config.id);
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
				oauthConfigured: isGoogleDriveOAuthConfigured(env),
			},
			200,
			request,
		);
	} catch (error) {
		logger.error('取得 Google Drive 設定失敗', { error: error.message }, error);
		return createErrorResponse('取得設定失敗', error.message, 500, request);
	}
}

export async function handleSaveGoogleDriveConfig(request, env) {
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
			const existing = await getGoogleDriveConfigs(env);
			if (existing.length >= MAX_ALLOWED) {
				return createErrorResponse('儲存設定失敗', `最多隻允許設定 ${MAX_ALLOWED} 個 Google Drive 目標`, 400, request);
			}
		}

		const result = await saveGoogleDriveSingleConfig(env, body);
		if (!result.success) {
			return createErrorResponse('儲存設定失敗', result.error, 400, request);
		}

		return createJsonResponse(
			{
				success: true,
				message: 'Google Drive 設定已儲存',
				id: result.id,
				encrypted: result.encrypted,
				warning: result.warning,
			},
			200,
			request,
		);
	} catch (error) {
		logger.error('儲存 Google Drive 設定失敗', { error: error.message }, error);
		return createErrorResponse('儲存設定失敗', error.message, 500, request);
	}
}

export async function handleDeleteGoogleDriveConfig(request, env) {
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

		const result = await deleteGoogleDriveSingleConfig(env, id);
		if (!result.success) {
			return createErrorResponse('刪除設定失敗', result.error, 404, request);
		}

		return createJsonResponse(
			{
				success: true,
				message: 'Google Drive 設定已刪除',
			},
			200,
			request,
		);
	} catch (error) {
		logger.error('刪除 Google Drive 設定失敗', { error: error.message }, error);
		return createErrorResponse('刪除設定失敗', error.message, 500, request);
	}
}

export async function handleToggleGoogleDrive(request, env) {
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

		const configs = await getGoogleDriveConfigs(env);
		const existing = configs.find((config) => config.id === body.id);
		if (!existing) {
			return createErrorResponse('操作失敗', '未找到指定的 Google Drive 目標', 404, request);
		}

		if (body.enabled && !existing.authorized) {
			return createErrorResponse('操作失敗', '請先完成 Google Drive 授權再啟用同步', 400, request);
		}

		const result = await saveGoogleDriveSingleConfig(env, { id: body.id, enabled: body.enabled });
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
		logger.error('切換 Google Drive 狀態失敗', { error: error.message }, error);
		return createErrorResponse('操作失敗', error.message, 500, request);
	}
}

export async function handleStartGoogleDriveOAuth(request, env) {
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

		if (!isGoogleDriveOAuthConfigured(env)) {
			return createErrorResponse('授權啟動失敗', '服務端未設定 Google Drive OAuth 憑據', 500, request);
		}

		const configs = await getGoogleDriveConfigs(env);
		const existing = configs.find((config) => config.id === body.id);
		if (!existing) {
			return createErrorResponse('授權啟動失敗', '未找到指定的 Google Drive 目標', 404, request);
		}

		const redirectUri = `${getOAuthRedirectBase(request, env)}/api/gdrive/oauth/callback`;
		const callbackOrigin = new URL(redirectUri).origin;
		const state = await createOAuthState(env, {
			provider: 'gdrive',
			configId: body.id,
			appOrigin: new URL(request.url).origin,
		});
		const authorizeUrl = buildGoogleDriveAuthorizeUrl(env, { redirectUri, state });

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
		logger.error('啟動 Google Drive OAuth 失敗', { error: error.message }, error);
		return createErrorResponse('授權啟動失敗', error.message, 500, request);
	}
}

export async function handleGoogleDriveOAuthCallback(request, env) {
	const logger = getLogger(env);
	const url = new URL(request.url);
	const state = url.searchParams.get('state');
	const statePreview = await extractOAuthStatePreview(env, state, 'gdrive');
	let oauthState = null;
	let configId = statePreview?.configId || null;

	try {
		oauthState = await consumeOAuthState(env, state, 'gdrive');
		configId = oauthState.configId;
		const errorCode = url.searchParams.get('error');
		const errorDescription = url.searchParams.get('error_description');

		if (errorCode) {
			return createOAuthPopupResponse(request, {
				success: false,
				provider: 'gdrive',
				id: configId,
				appOrigin: oauthState.appOrigin,
				message: errorDescription || errorCode,
			});
		}

		const code = url.searchParams.get('code');
		if (!code) {
			throw new Error('缺少 Google Drive 授權 code');
		}

		const configs = await getGoogleDriveConfigs(env);
		const existing = configs.find((config) => config.id === configId);
		if (!existing) {
			throw new Error('對應的 Google Drive 目標不存在');
		}

		const redirectUri = `${getOAuthRedirectBase(request, env)}/api/gdrive/oauth/callback`;
		const tokenData = await exchangeGoogleDriveCode(env, { code, redirectUri });
		const profile = await fetchGoogleDriveProfile(tokenData.accessToken);
		const result = await completeGoogleDriveAuthorization(env, { id: configId, tokenData, profile });
		const testResult = await testGoogleDriveConnectionById(env, configId);

		if (!testResult.success) {
			return createOAuthPopupResponse(request, {
				success: true,
				severity: 'warning',
				provider: 'gdrive',
				id: configId,
				appOrigin: oauthState.appOrigin,
				message: result.warning ? `${testResult.message} ${result.warning}` : testResult.message,
			});
		}

		return createOAuthPopupResponse(request, {
			success: true,
			severity: 'success',
			provider: 'gdrive',
			id: configId,
			appOrigin: oauthState.appOrigin,
			message: result.warning ? `${testResult.message} ${result.warning}` : testResult.message,
		});
	} catch (error) {
		logger.error('處理 Google Drive OAuth 回撥失敗', { error: error.message }, error);
		return createOAuthPopupResponse(request, {
			success: false,
			provider: 'gdrive',
			id: configId || undefined,
			appOrigin: oauthState?.appOrigin || statePreview?.appOrigin,
			message: error.message || 'Google Drive 授權失敗',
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
