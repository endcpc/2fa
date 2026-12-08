/**
 * OTP 生成處理器
 *
 * 包含功能:
 * - handleGenerateOTP: 生成 OTP（公開 API，支援高階引數）
 *
 * 特點:
 * - 公開訪問（無需認證）
 * - 支援 CORS（跨域訪問）
 * - 支援 HTML 和 JSON 兩種回應格式
 * - 支援高階 OTP 引數（type, digits, period, algorithm, counter）
 */

import { createJsonResponse, createErrorResponse } from '../../utils/response.js';
import { getLogger } from '../../utils/logger.js';

/**
 * 處理生成OTP（支援高階引數）
 *
 * 公開 API，無需認證，允許跨域訪問
 *
 * 支援的查詢引數:
 * - type: TOTP|HOTP (預設 TOTP)
 * - digits: 6|8 (預設 6)
 * - period: 30|60|120 (預設 30，僅 TOTP)
 * - algorithm: SHA1|SHA256|SHA512 (預設 SHA1)
 * - counter: 非負整數 (預設 0，僅 HOTP)
 * - format: html|json (預設 html)
 *
 * @param {string} secret - Base32金鑰
 * @param {Request} request - HTTP請求物件（可選，用於取得引數）
 * @returns {Response} HTTP回應
 */
export async function handleGenerateOTP(secret, request = null) {
	// 動態匯入（減少初始載入）
	const { validateBase32, validateOTPParams } = await import('../../utils/validation.js');
	const { generateOTP } = await import('../../otp/generator.js');
	const { createQuickOtpPage, calculateRemainingTime } = await import('../../ui/quickOtp.js');

	if (!secret) {
		// 如果沒有金鑰，返回使用說明
		const origin = request ? new URL(request.url).origin : '';
		return new Response(
			`Missing secret parameter!\n\nUsage: ${origin}/otp/YOUR_SECRET_KEY\nExample: ${origin}/otp/JBSWY3DPEHPK3PXP\n\nAPI Mode: ${origin}/otp/YOUR_SECRET_KEY?format=json\n\nAdvanced Options:\n- ?type=TOTP|HOTP\n- ?digits=6|8\n- ?period=30|60\n- ?algorithm=SHA1|SHA256|SHA512\n- ?counter=0 (for HOTP)`,
			{
				status: 400,
				headers: {
					'Content-Type': 'text/plain; charset=utf-8',
					'Access-Control-Allow-Origin': '*', // 公開 API 允許跨域
					'Access-Control-Allow-Methods': 'GET, OPTIONS',
					'Cache-Control': 'no-store', // 不快取錯誤回應
				},
			},
		);
	}

	const validation = validateBase32(secret);
	if (!validation.valid) {
		return createErrorResponse(
			'金鑰格式錯誤',
			`金鑰"${secret}"不是有效的Base32格式。Base32金鑰應只包含字母A-Z和數字2-7，且長度至少8位`,
			400,
			request,
		);
	}

	try {
		// 從請求引數中取得進階設定
		let digits = 6;
		let period = 30;
		let algorithm = 'SHA1';
		let type = 'TOTP';
		let counter = 0;
		let format = 'html'; // 預設HTML格式

		if (request) {
			const url = new URL(request.url);
			type = url.searchParams.get('type') || 'TOTP';
			digits = parseInt(url.searchParams.get('digits')) || 6;
			period = parseInt(url.searchParams.get('period')) || 30;
			algorithm = url.searchParams.get('algorithm') || 'SHA1';
			counter = parseInt(url.searchParams.get('counter')) || 0;
			format = url.searchParams.get('format') || 'html'; // 支援 ?format=json

			// 驗證OTP引數
			const otpValidation = validateOTPParams({ type, digits, period, algorithm, counter });
			if (!otpValidation.valid) {
				return createErrorResponse('OTP引數驗證失敗', otpValidation.errors.join('; '), 400, request);
			}
		}

		const loadTime = Math.floor(Date.now() / 1000);
		const otp = await generateOTP(secret, loadTime, { type, digits, period, algorithm, counter });

		// 如果請求JSON格式，返回JSON
		if (format === 'json') {
			return createJsonResponse({ token: otp }, 200, request);
		}

		// 預設返回漂亮的HTML頁面
		const remainingTime = type === 'TOTP' ? calculateRemainingTime(period) : 0;
		return createQuickOtpPage(otp, {
			period,
			remainingTime,
			type,
		});
	} catch (error) {
		const logger = getLogger(null);
		logger.error(
			'OTP生成失敗',
			{
				secretPreview: secret ? secret.substring(0, 8) + '...' : 'null',
				errorMessage: error.message,
			},
			error,
		);
		return createErrorResponse('OTP生成失敗', `生成驗證碼時發生內部錯誤：${error.message}。請檢查金鑰格式是否正確或稍後重試`, 500, request);
	}
}
