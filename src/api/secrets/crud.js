/**
 * CRUD 操作處理器 - 金鑰的建立、讀取、更新、刪除
 *
 * 包含功能:
 * - handleGetSecrets: 取得所有金鑰列表
 * - handleAddSecret: 新增新金鑰
 * - handleUpdateSecret: 更新現有金鑰
 * - handleDeleteSecret: 刪除金鑰 (帶 Rate Limiting)
 */

import { saveSecretsToKV, getAllSecrets } from './shared.js';
import { decryptSecrets } from '../../utils/encryption.js';
import { getLogger } from '../../utils/logger.js';
import { PerformanceTimer } from '../../utils/logger.js';
import { getMonitoring, ErrorSeverity } from '../../utils/monitoring.js';
import { validateRequest, addSecretSchema, checkDuplicateSecret, validateBase32 } from '../../utils/validation.js';
import { createJsonResponse, createErrorResponse, createSuccessResponse } from '../../utils/response.js';
import { checkRateLimit, getClientIdentifier, createRateLimitResponse, RATE_LIMIT_PRESETS } from '../../utils/rateLimit.js';
import {
	ValidationError,
	NotFoundError,
	ConflictError,
	StorageError,
	CryptoError,
	ConfigurationError,
	ErrorFactory,
	errorToResponse,
	logError,
} from '../../utils/errors.js';
import { KV_KEYS } from '../../utils/constants.js';

const monitoring = getMonitoring();

/**
 * 取得所有金鑰列表
 *
 * @param {Object} env - Cloudflare Workers 環境物件
 * @returns {Response} 金鑰列表回應
 */
export async function handleGetSecrets(env) {
	const logger = getLogger(env);
	const timer = new PerformanceTimer('GetSecrets', logger);

	try {
		const secretsData = await env.SECRETS_KV.get(KV_KEYS.SECRETS, 'text');
		timer.checkpoint('KV fetched');

		const secrets = await decryptSecrets(secretsData, env);
		timer.checkpoint('Decrypted');

		timer.end({ count: secrets.length });

		return createJsonResponse(secrets);
	} catch (error) {
		timer.cancel();

		// 如果是已知的錯誤類型，記錄並轉換
		if (
			error instanceof StorageError ||
			error instanceof CryptoError ||
			error instanceof ValidationError ||
			error instanceof ConfigurationError
		) {
			logError(error, logger, { operation: 'handleGetSecrets' });
			if (monitoring && monitoring.getErrorMonitor) {
				monitoring.getErrorMonitor().captureError(error, { operation: 'handleGetSecrets' }, ErrorSeverity.ERROR);
			}
			return errorToResponse(error);
		}

		// 未知錯誤
		logger.error('取得金鑰列表失敗', { operation: 'handleGetSecrets' }, error);
		if (monitoring && monitoring.getErrorMonitor) {
			monitoring.getErrorMonitor().captureError(error, { operation: 'handleGetSecrets' }, ErrorSeverity.ERROR);
		}
		return createErrorResponse('取得金鑰列表失敗', `從儲存中取得金鑰時發生錯誤: ${error.message}`, 500);
	}
}

/**
 * 新增新金鑰
 *
 * @param {Request} request - HTTP 請求物件
 * @param {Object} env - Cloudflare Workers 環境物件
 * @param {Object} [ctx] - Cloudflare Workers 執行上下文
 * @returns {Response} 新增結果回應
 */
export async function handleAddSecret(request, env, ctx) {
	const logger = getLogger(env);

	try {
		// 🔍 使用驗證中介軟體解析和驗證請求
		const secretData = await validateRequest(addSecretSchema)(request);
		if (secretData instanceof Response) {
			return secretData;
		} // 驗證失敗

		// 取得現有金鑰
		const existingSecrets = await getAllSecrets(env);

		// 檢查重複（服務名+帳戶+金鑰都相同才視為重複）
		const isDuplicate = checkDuplicateSecret(existingSecrets, secretData.name, secretData.account, secretData.secret);

		if (isDuplicate) {
			throw new ConflictError(`服務"${secretData.name}"${secretData.account ? ` (帳戶: ${secretData.account})` : ''} 已存在`, {
				operation: 'addSecret',
				name: secretData.name,
				account: secretData.account,
			});
		}

		// 建立金鑰物件（資料已經通過驗證和轉換）
		const newSecret = {
			id: crypto.randomUUID(),
			name: secretData.name,
			account: secretData.account,
			secret: secretData.secret,
			type: secretData.type,
			digits: secretData.digits,
			period: secretData.period,
			algorithm: secretData.algorithm,
			counter: secretData.type === 'HOTP' ? secretData.counter : undefined,
		};

		existingSecrets.push(newSecret);

		// 儲存到 KV (自動加密、排序、觸發備份)
		await saveSecretsToKV(env, existingSecrets, 'secret-added', {}, ctx);

		logger.info('金鑰新增成功', {
			operation: 'handleAddSecret',
			secretId: newSecret.id,
			name: newSecret.name,
		});

		// 檢查是否有金鑰強度警告
		const validation = validateBase32(secretData.secret);
		const responseData = {
			success: true,
			message: validation.warning ? `⚠️ 金鑰新增成功，但${validation.warning}` : '金鑰新增成功',
			data: { secret: newSecret },
		};

		if (validation.warning) {
			responseData.data.warning = validation.warning;
		}

		return createJsonResponse(responseData, 201, request);
	} catch (error) {
		// 如果是已知的錯誤類型，記錄並轉換
		if (
			error instanceof ConflictError ||
			error instanceof ValidationError ||
			error instanceof StorageError ||
			error instanceof CryptoError ||
			error instanceof ConfigurationError
		) {
			logError(error, logger, { operation: 'handleAddSecret' });
			if (monitoring && monitoring.getErrorMonitor) {
				monitoring.getErrorMonitor().captureError(error, { operation: 'handleAddSecret' }, ErrorSeverity.WARNING);
			}
			return errorToResponse(error, request);
		}

		// 未知錯誤
		logger.error('新增金鑰失敗', { operation: 'handleAddSecret', errorMessage: error.message }, error);
		if (monitoring && monitoring.getErrorMonitor) {
			monitoring.getErrorMonitor().captureError(error, { operation: 'handleAddSecret' }, ErrorSeverity.ERROR);
		}
		return createErrorResponse('新增金鑰失敗', `新增金鑰時發生內部錯誤`, 500, request);
	}
}

/**
 * 更新現有金鑰
 *
 * @param {Request} request - HTTP 請求物件
 * @param {Object} env - Cloudflare Workers 環境物件
 * @param {Object} [ctx] - Cloudflare Workers 執行上下文
 * @returns {Response} 更新結果回應
 */
export async function handleUpdateSecret(request, env, ctx) {
	const logger = getLogger(env);

	try {
		const url = new URL(request.url);
		const secretId = url.pathname.split('/').pop();

		// 🔍 使用驗證中介軟體解析和驗證請求
		const secretData = await validateRequest(addSecretSchema)(request);
		if (secretData instanceof Response) {
			return secretData;
		} // 驗證失敗

		// 取得現有金鑰
		const existingSecrets = await getAllSecrets(env);

		// 查詢要更新的金鑰
		const secretIndex = existingSecrets.findIndex((s) => s.id === secretId);
		if (secretIndex === -1) {
			throw ErrorFactory.secretNotFound(secretId, {
				operation: 'updateSecret',
			});
		}

		// 檢查是否與其他金鑰重複（排除自己，服務名+帳戶+金鑰都相同才視為重複）
		const isDuplicate = checkDuplicateSecret(existingSecrets, secretData.name, secretData.account, secretData.secret, secretIndex);

		if (isDuplicate) {
			throw new ConflictError(`服務"${secretData.name}"${secretData.account ? ` (帳戶: ${secretData.account})` : ''} 已被其他金鑰使用`, {
				operation: 'updateSecret',
				name: secretData.name,
				account: secretData.account,
			});
		}

		const existingSecret = existingSecrets[secretIndex];

		// 檢測內容是否實際發生變化（資料已經通過驗證和規範化）
		const contentChanged =
			existingSecret.name !== secretData.name ||
			existingSecret.account !== secretData.account ||
			existingSecret.secret !== secretData.secret ||
			existingSecret.type !== secretData.type ||
			existingSecret.digits !== secretData.digits ||
			existingSecret.period !== secretData.period ||
			existingSecret.algorithm !== secretData.algorithm ||
			(secretData.type === 'HOTP' && existingSecret.counter !== secretData.counter);

		// 更新金鑰物件
		const updatedSecret = {
			id: secretId, // 保留原 ID
			name: secretData.name,
			account: secretData.account,
			secret: secretData.secret,
			type: secretData.type,
			digits: secretData.digits,
			period: secretData.period,
			algorithm: secretData.algorithm,
			counter: secretData.type === 'HOTP' ? secretData.counter : undefined,
		};

		existingSecrets[secretIndex] = updatedSecret;

		// 儲存到 KV (自動加密、排序、觸發備份)
		await saveSecretsToKV(env, existingSecrets, 'secret-updated', {}, ctx);

		logger.info('金鑰更新成功', {
			operation: 'handleUpdateSecret',
			secretId: updatedSecret.id,
			name: updatedSecret.name,
			contentChanged,
		});

		return createSuccessResponse({ secret: updatedSecret }, '金鑰更新成功', request);
	} catch (error) {
		// 如果是已知的錯誤類型，記錄並轉換
		if (
			error instanceof NotFoundError ||
			error instanceof ConflictError ||
			error instanceof ValidationError ||
			error instanceof StorageError ||
			error instanceof CryptoError ||
			error instanceof ConfigurationError
		) {
			logError(error, logger, { operation: 'handleUpdateSecret' });
			if (monitoring && monitoring.getErrorMonitor) {
				monitoring.getErrorMonitor().captureError(error, { operation: 'handleUpdateSecret' }, ErrorSeverity.WARNING);
			}
			return errorToResponse(error, request);
		}

		// 未知錯誤
		logger.error('更新金鑰失敗', { operation: 'handleUpdateSecret', errorMessage: error.message }, error);
		if (monitoring && monitoring.getErrorMonitor) {
			monitoring.getErrorMonitor().captureError(error, { operation: 'handleUpdateSecret' }, ErrorSeverity.ERROR);
		}
		return createErrorResponse('更新金鑰失敗', `更新金鑰時發生內部錯誤`, 500, request);
	}
}

/**
 * 刪除金鑰 (帶 Rate Limiting)
 *
 * @param {Request} request - HTTP 請求物件
 * @param {Object} env - Cloudflare Workers 環境物件
 * @param {Object} [ctx] - Cloudflare Workers 執行上下文
 * @returns {Response} 刪除結果回應
 */
export async function handleDeleteSecret(request, env, ctx) {
	const logger = getLogger(env);

	try {
		// Rate Limiting: 敏感操作限流
		const clientIP = getClientIdentifier(request, 'ip');
		const rateLimitInfo = await checkRateLimit(clientIP, env, RATE_LIMIT_PRESETS.sensitive);

		if (!rateLimitInfo.allowed) {
			logger.warn('刪除金鑰被限流', { clientIP, operation: 'handleDeleteSecret' });
			return createRateLimitResponse(rateLimitInfo);
		}

		const url = new URL(request.url);
		const secretId = url.pathname.split('/').pop();

		// 取得現有金鑰
		const existingSecrets = await getAllSecrets(env);

		// 查詢要刪除的金鑰
		const secretIndex = existingSecrets.findIndex((s) => s.id === secretId);
		if (secretIndex === -1) {
			throw ErrorFactory.secretNotFound(secretId, {
				operation: 'deleteSecret',
			});
		}

		const deletedSecret = existingSecrets[secretIndex];
		existingSecrets.splice(secretIndex, 1);

		// 儲存到 KV (自動加密、排序、觸發備份)
		await saveSecretsToKV(env, existingSecrets, 'secret-deleted', {}, ctx);

		logger.info('金鑰刪除成功', {
			operation: 'handleDeleteSecret',
			secretId: deletedSecret.id,
			name: deletedSecret.name,
		});

		return createSuccessResponse({ id: secretId }, '金鑰刪除成功');
	} catch (error) {
		// 如果是已知的錯誤類型，記錄並轉換
		if (
			error instanceof NotFoundError ||
			error instanceof ValidationError ||
			error instanceof StorageError ||
			error instanceof CryptoError ||
			error instanceof ConfigurationError
		) {
			logError(error, logger, { operation: 'handleDeleteSecret' });
			if (monitoring && monitoring.getErrorMonitor) {
				monitoring.getErrorMonitor().captureError(error, { operation: 'handleDeleteSecret' }, ErrorSeverity.WARNING);
			}
			return errorToResponse(error);
		}

		// 未知錯誤
		logger.error('刪除金鑰失敗', { operation: 'handleDeleteSecret', errorMessage: error.message }, error);
		if (monitoring && monitoring.getErrorMonitor) {
			monitoring.getErrorMonitor().captureError(error, { operation: 'handleDeleteSecret' }, ErrorSeverity.ERROR);
		}
		return createErrorResponse('刪除金鑰失敗', `刪除金鑰操作時發生內部錯誤`, 500);
	}
}
