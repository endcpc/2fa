/**
 * Settings API handlers.
 */

import { createJsonResponse, createErrorResponse } from '../utils/response.js';
import { getLogger } from '../utils/logger.js';
import { checkRateLimit, getClientIdentifier, createRateLimitResponse, RATE_LIMIT_PRESETS } from '../utils/rateLimit.js';
import { ValidationError, errorToResponse, logError } from '../utils/errors.js';
import { DEFAULT_SETTINGS, getSettings, KV_SETTINGS_KEY, sanitizeDefaultExportFormat, VALID_EXPORT_FORMATS } from '../utils/settings.js';

const SETTINGS_VALIDATORS = {
	jwtExpiryDays: (value) => {
		const days = Number(value);
		if (!Number.isFinite(days) || days < 1 || days > 365) {
			return '登入有效期必須在 1~365 天之間';
		}
		return null;
	},
	maxBackups: (value) => {
		const type = typeof value;
		if (type !== 'number' && type !== 'string') {
			return '備份保留數量必須是數字';
		}

		const trimmed = type === 'string' ? value.trim() : value;
		if (trimmed === '') {
			return '備份保留數量不能為空';
		}

		const num = Number(trimmed);
		if (!Number.isInteger(num) || num < 0 || num > 1000) {
			return '備份保留數量必須在 0~1000 之間的整數（0 表示不限制）';
		}

		return null;
	},
	defaultExportFormat: (value) => {
		if (typeof value !== 'string') {
			return '預設匯出格式必須是字串';
		}

		const normalized = value.trim().toLowerCase();
		if (!VALID_EXPORT_FORMATS.includes(normalized)) {
			return `預設匯出格式僅支援：${VALID_EXPORT_FORMATS.join(', ')}`;
		}

		return null;
	},
};

function createSettingsFallbackHandler(logger, message) {
	return (error) => {
		logger.warn(message, {
			errorMessage: error.message,
		});
	};
}

/**
 * Get system settings.
 */
export async function handleGetSettings(request, env) {
	const logger = getLogger(env);

	try {
		const settings = await getSettings(env, {
			onInvalid: createSettingsFallbackHandler(logger, '設定資料已損壞，已回退預設設定'),
		});
		return createJsonResponse(settings, 200, request);
	} catch (error) {
		logger.error('取得設定失敗', { errorMessage: error.message }, error);
		return createErrorResponse('取得設定失敗', '讀取設定時發生錯誤', 500, request);
	}
}

/**
 * Save system settings.
 */
export async function handleSaveSettings(request, env) {
	const logger = getLogger(env);

	try {
		const clientIP = getClientIdentifier(request, 'ip');
		const rateLimitInfo = await checkRateLimit(clientIP, env, RATE_LIMIT_PRESETS.sensitive);

		if (!rateLimitInfo.allowed) {
			logger.warn('儲存設定速率限制超出', {
				clientIP,
				limit: rateLimitInfo.limit,
				resetAt: rateLimitInfo.resetAt,
			});
			return createRateLimitResponse(rateLimitInfo, request);
		}

		const body = await request.json();
		const current = await getSettings(env, {
			onInvalid: createSettingsFallbackHandler(logger, '設定資料已損壞，儲存時將使用預設設定覆蓋'),
		});

		const updated = { ...current };
		for (const [key, value] of Object.entries(body)) {
			if (!SETTINGS_VALIDATORS[key]) {
				continue;
			}

			const error = SETTINGS_VALIDATORS[key](value);
			if (error) {
				throw new ValidationError(error, { field: key, value });
			}

			if (key === 'defaultExportFormat') {
				updated[key] = sanitizeDefaultExportFormat(value);
			} else {
				updated[key] = Number(value);
			}
		}

		await env.SECRETS_KV.put(KV_SETTINGS_KEY, JSON.stringify(updated));

		logger.info('設定已更新', { updated: Object.keys(body) });

		return createJsonResponse(
			{
				success: true,
				message: '設定已儲存',
				settings: { ...DEFAULT_SETTINGS, ...updated },
			},
			200,
			request,
		);
	} catch (error) {
		if (error instanceof ValidationError) {
			logError(error, logger, { operation: 'save_settings' });
			return errorToResponse(error, request);
		}

		logger.error('儲存設定失敗', { errorMessage: error.message }, error);
		return createErrorResponse('儲存設定失敗', '儲存設定時發生錯誤', 500, request);
	}
}
