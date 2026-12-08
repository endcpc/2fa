/**
 * 修改密碼 API 處理模組
 */

import { createJsonResponse, createErrorResponse } from '../utils/response.js';
import { checkRateLimit, createRateLimitResponse, getClientIdentifier, RATE_LIMIT_PRESETS } from '../utils/rateLimit.js';
import { getLogger } from '../utils/logger.js';
import { validatePasswordStrength, verifyPassword, hashPassword } from '../utils/auth.js';
import { ValidationError, AuthenticationError, ConfigurationError, ErrorFactory, errorToResponse, logError } from '../utils/errors.js';

// KV 儲存鍵
const KV_USER_PASSWORD_KEY = 'user_password';

/**
 * 處理修改密碼請求
 * @param {Request} request - HTTP 請求物件
 * @param {Object} env - 環境變數物件
 * @returns {Promise<Response>} 回應
 */
export async function handleChangePassword(request, env) {
	const logger = getLogger(env);

	try {
		// 速率限制
		const clientIP = getClientIdentifier(request, 'ip');
		const rateLimitInfo = await checkRateLimit(clientIP, env, RATE_LIMIT_PRESETS.sensitive);

		if (!rateLimitInfo.allowed) {
			logger.warn('修改密碼速率限制超出', {
				clientIP,
				limit: rateLimitInfo.limit,
				resetAt: rateLimitInfo.resetAt,
			});
			return createRateLimitResponse(rateLimitInfo, request);
		}

		const { currentPassword, newPassword, confirmPassword } = await request.json();

		// 引數驗證
		if (!currentPassword || !newPassword || !confirmPassword) {
			throw new ValidationError('請提供當前密碼、新密碼和確認密碼', {
				missing: [!currentPassword && 'currentPassword', !newPassword && 'newPassword', !confirmPassword && 'confirmPassword'].filter(
					Boolean,
				),
			});
		}

		// 驗證新密碼一致
		if (newPassword !== confirmPassword) {
			throw new ValidationError('兩次輸入的新密碼不一致', {
				issue: 'password_mismatch',
			});
		}

		// 檢查 KV 儲存
		if (!env.SECRETS_KV) {
			throw new ConfigurationError('伺服器未設定 KV 儲存', {
				missingConfig: 'SECRETS_KV',
			});
		}

		// 取得當前密碼雜湊
		const storedPasswordHash = await env.SECRETS_KV.get(KV_USER_PASSWORD_KEY);
		if (!storedPasswordHash) {
			throw new ConfigurationError('未設定密碼，請先完成首次設定', {
				setupRequired: true,
			});
		}

		// 驗證當前密碼
		const isValid = await verifyPassword(currentPassword, storedPasswordHash);
		if (!isValid) {
			throw ErrorFactory.passwordIncorrect({
				operation: 'change_password',
			});
		}

		// 驗證新密碼強度
		const validation = validatePasswordStrength(newPassword);
		if (!validation.valid) {
			throw ErrorFactory.passwordWeak(validation.message, {
				operation: 'change_password',
			});
		}

		// 加密新密碼
		const newPasswordHash = await hashPassword(newPassword);

		// 更新 KV
		await env.SECRETS_KV.put(KV_USER_PASSWORD_KEY, newPasswordHash);

		logger.info('密碼修改成功', {
			changedAt: new Date().toISOString(),
		});

		return createJsonResponse(
			{
				success: true,
				message: '密碼修改成功，請重新登入',
			},
			200,
			request,
		);
	} catch (error) {
		if (error instanceof ValidationError || error instanceof AuthenticationError || error instanceof ConfigurationError) {
			logError(error, logger, { operation: 'change_password' });
			return errorToResponse(error, request);
		}

		logger.error(
			'修改密碼失敗',
			{
				errorMessage: error.message,
			},
			error,
		);
		return createErrorResponse('修改密碼失敗', '處理修改密碼請求時發生錯誤', 500, request);
	}
}
