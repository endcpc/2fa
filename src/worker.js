/**
 * 2FA OTP Generator - Cloudflare Worker
 * 重構後的主入口檔案
 *
 * 功能模組：
 * - router/handler.js - 路由處理
 * - api/secrets/ - 金鑰管理API（模組化：shared/crud/batch/backup/restore/otp）
 * - otp/generator.js - OTP生成
 * - ui/page.js - 頁面渲染
 * - utils/ - 工具函式
 *
 * 🔒 安全特性：所有2FA金鑰使用 AES-GCM 256位加密儲存
 * 📊 監控特性：結構化日誌、錯誤追蹤、效能監控
 */

import { handleRequest, handleCORS } from './router/handler.js';
import { decryptSecrets } from './utils/encryption.js';
import { getLogger, createRequestLogger, PerformanceTimer } from './utils/logger.js';
import { getMonitoring, ErrorSeverity } from './utils/monitoring.js';
import { KV_KEYS } from './utils/constants.js';
import { pushToAllWebDAV } from './utils/webdav.js';
import { pushToAllS3 } from './utils/s3.js';
import { pushToAllOneDrive } from './utils/onedrive.js';
import { pushToAllGoogleDrive } from './utils/gdrive.js';
import { deleteBackupRecord, listAllBackupKeys, putBackupRecord } from './utils/backup-index.js';
import { resolveConfiguredBackupFormat, sanitizeMaxBackups } from './utils/backup.js';
import { createBackupEntry, isValidBackupKey, parseBackupTimeFromKey } from './utils/backup-format.js';
import { generateDataHash, getPendingDataHash, isPendingDataHashFresh, saveDataHash } from './utils/data-hash.js';

export { generateDataHash, saveDataHash } from './utils/data-hash.js';

/**
 * 取得所有金鑰
 * 🔒 自動解密資料
 * @param {Object} env - 環境變數物件
 * @returns {Array} 金鑰列表
 */
async function getAllSecrets(env) {
	const logger = getLogger(env);

	try {
		// 從 KV_KEYS.SECRETS 鍵取得所有金鑰（可能是加密的）
		const secretsData = await env.SECRETS_KV.get(KV_KEYS.SECRETS, 'text');

		if (!secretsData) {
			logger.info('沒有找到金鑰資料');
			return [];
		}

		// 🔒 解密資料（自動檢測是否加密）
		const secrets = await decryptSecrets(secretsData, env);

		// 確保返回的是陣列
		if (Array.isArray(secrets)) {
			return secrets;
		} else {
			logger.warn('金鑰資料格式不正確，期望陣列', {
				actualType: typeof secrets,
			});
			return [];
		}
	} catch (error) {
		logger.error('取得金鑰列表失敗', {}, error);
		return [];
	}
}

/**
 * 檢查資料是否發生變化
 * @param {Object} env - 環境變數物件
 * @param {Array} currentSecrets - 當前金鑰資料
 * @returns {Promise<boolean>} 資料是否發生變化
 */
async function _hasDataChanged(env, currentSecrets) {
	const logger = getLogger(env);

	try {
		// 計算當前資料的雜湊值（使用 SHA-256）
		const currentHash = await generateDataHash(currentSecrets, env);

		// 取得上次備份時的資料雜湊值
		const lastHash = await env.SECRETS_KV.get('last_backup_hash');

		logger.info('資料變化檢測開始', {
			currentHashPreview: currentHash.substring(0, 16) + '...',
			lastHashPreview: lastHash ? lastHash.substring(0, 16) + '...' : 'null',
			currentSecretCount: currentSecrets.length,
		});

		// 如果沒有上次的雜湊值，說明是第一次備份，應該執行備份
		if (!lastHash) {
			logger.info('首次備份檢測', {
				reason: '沒有找到上次備份的雜湊值',
			});
			return true;
		}

		// 比較雜湊值
		const hasChanged = currentHash !== lastHash;

		logger.info('雜湊值比較完成', {
			hasChanged,
			currentHash: currentHash.substring(0, 16) + '...',
			lastHash: lastHash.substring(0, 16) + '...',
		});

		// 如果資料沒有變化，但金鑰數量不同，也認為有變化
		if (!hasChanged && currentSecrets.length > 0) {
			// 取得最新備份的金鑰數量進行比較
			try {
				const list = await env.SECRETS_KV.list();
				const backupKeys = list.keys.filter((key) => isValidBackupKey(key.name));
				if (backupKeys.length > 0) {
					backupKeys.sort((a, b) => b.name.localeCompare(a.name));
					const latestBackup = backupKeys[0];
					const latestBackupCount = Number.parseInt(latestBackup.metadata?.count, 10);

					if (Number.isInteger(latestBackupCount) && latestBackupCount !== currentSecrets.length) {
						logger.info('金鑰數量發生變化', {
							currentCount: currentSecrets.length,
							lastBackupCount: latestBackupCount,
							difference: currentSecrets.length - latestBackupCount,
						});
						return true;
					} else if (Number.isInteger(latestBackupCount)) {
						logger.debug('金鑰數量未變化', {
							currentCount: currentSecrets.length,
							lastBackupCount: latestBackupCount,
						});
					}
				}
			} catch (error) {
				logger.warn('檢查金鑰數量變化失敗', {}, error);
			}
		}

		const finalResult = hasChanged;
		logger.info('資料變化檢測完成', {
			result: finalResult ? '需要備份' : '跳過備份',
			hasChanged,
			secretCount: currentSecrets.length,
		});

		return finalResult;
	} catch (error) {
		logger.error('檢查資料變化失敗', {}, error);
		// 如果檢查失敗，預設認為資料已變化，執行備份
		return true;
	}
}

/**
 * 清理舊備份檔案（根據使用者設定保留備份數量，預設100個）
 * @param {Object} env - 環境變數物件
 */
async function cleanupOldBackups(env) {
	const logger = getLogger(env);

	// 讀取使用者設定的 maxBackups
	let maxBackups = 100;
	try {
		const raw = await env.SECRETS_KV.get('settings');
		if (raw) {
			const settings = JSON.parse(raw);
			if (settings.maxBackups !== undefined) {
				maxBackups = sanitizeMaxBackups(settings.maxBackups);
			}
		}
	} catch {
		// 讀取失敗使用預設值
	}

	// 0 表示不限制
	if (maxBackups === 0) {
		logger.debug('備份數量不限制（maxBackups=0），跳過清理');
		return;
	}

	try {
		const backupKeys = (await listAllBackupKeys(env)).sort((a, b) => b.name.localeCompare(a.name));

		logger.info('檢查備份檔案', {
			totalBackups: backupKeys.length,
		});

		if (backupKeys.length <= maxBackups) {
			logger.debug('備份檔案數量正常', {
				current: backupKeys.length,
				max: maxBackups,
			});
			return;
		}

		// 按檔名排序（檔名包含日期，最新的在前）
		backupKeys.sort((a, b) => b.name.localeCompare(a.name));

		// 保留最新的備份，刪除其餘的
		const keysToKeep = backupKeys.slice(0, maxBackups);
		const keysToDelete = backupKeys.slice(maxBackups);

		logger.info('開始清理舊備份', {
			toKeep: keysToKeep.length,
			toDelete: keysToDelete.length,
		});

		for (const key of keysToDelete) {
			const deleteResult = await deleteBackupRecord(env, key.name, key.metadata);
			if (!deleteResult?.success) {
				logger.warn('刪除舊備份失敗', {
					backupKey: key.name,
					deletedBackup: deleteResult?.deletedBackup === true,
					deletedIndex: deleteResult?.deletedIndex === true,
				});
				continue;
			}

			logger.debug('刪除舊備份', {
				backupKey: key.name,
			});
		}

		logger.info('清理舊備份完成', {
			deleted: keysToDelete.length,
			remaining: keysToKeep.length,
		});
	} catch (error) {
		logger.error('清理舊備份失敗', {}, error);
	}
}

async function hasCommittedBackupSince(env, updatedAt) {
	if (typeof updatedAt !== 'string' || !updatedAt) {
		return false;
	}

	const updatedAtMs = Date.parse(updatedAt);
	if (!Number.isFinite(updatedAtMs)) {
		return false;
	}

	try {
		const backupKeys = await listAllBackupKeys(env);
		if (backupKeys.length === 0) {
			return false;
		}

		const latestBackup = backupKeys[backupKeys.length - 1];
		const skippedInvalidCount = Number.parseInt(latestBackup.metadata?.skippedInvalidCount, 10) || 0;
		const latestBackupCreatedAt = latestBackup.metadata?.created || parseBackupTimeFromKey(latestBackup.name);
		const latestBackupCreatedAtMs = Date.parse(latestBackupCreatedAt);
		return Number.isFinite(latestBackupCreatedAtMs) && latestBackupCreatedAtMs >= updatedAtMs && skippedInvalidCount === 0;
	} catch (error) {
		getLogger(env).warn('檢查待完成備份是否已落盤失敗', { errorMessage: error.message }, error);
		return false;
	}
}

/**
 * Cloudflare Worker 主入口點
 * @param {Request} request - HTTP請求物件
 * @param {Object} env - 環境變數物件，包含KV儲存等
 * @param {Object} ctx - 執行上下文
 * @returns {Response} HTTP回應
 */
export default {
	async fetch(request, env, ctx) {
		// 初始化日誌和監控
		const logger = getLogger(env);
		const requestLogger = createRequestLogger(logger);
		const monitoring = getMonitoring(env);

		// 初始化監控系統（僅首次）
		if (!monitoring._initialized) {
			await monitoring.initialize().catch((err) => {
				logger.warn('Failed to initialize monitoring', {}, err);
			});
			monitoring._initialized = true;
		}

		// 開始請求追蹤
		const timer = requestLogger.logRequest(request, env);
		const traceId = monitoring.getPerformanceMonitor().startTrace(`${request.method} ${new URL(request.url).pathname}`, {
			method: request.method,
			url: request.url,
			userAgent: request.headers.get('user-agent'),
			cf: request.cf,
		});

		try {
			// 處理CORS預檢請求
			const corsResponse = handleCORS(request);
			if (corsResponse) {
				monitoring.getPerformanceMonitor().endTrace(traceId, {
					type: 'cors-preflight',
					status: corsResponse.status,
				});
				return corsResponse;
			}

			// 處理實際請求
			const response = await handleRequest(request, env, ctx);

			// 記錄回應
			requestLogger.logResponse(timer, response);
			monitoring.getPerformanceMonitor().endTrace(traceId, {
				status: response.status,
				success: response.status < 400,
			});

			return response;
		} catch (error) {
			// 捕獲並記錄錯誤
			logger.error(
				'Request handling failed',
				{
					method: request.method,
					url: request.url,
					traceId,
				},
				error,
			);

			// 傳送到錯誤監控
			const errorInfo = monitoring.getErrorMonitor().captureError(
				error,
				{
					method: request.method,
					url: request.url,
					traceId,
					userAgent: request.headers.get('user-agent'),
				},
				ErrorSeverity.ERROR,
			);

			// 記錄失敗的追蹤
			requestLogger.logResponse(timer, null, error);
			monitoring.getPerformanceMonitor().endTrace(traceId, {
				success: false,
				errorId: errorInfo.errorId,
			});

			// 返回錯誤回應
			return new Response(
				JSON.stringify({
					error: '伺服器錯誤',
					message: '請求處理失敗，請稍後重試',
					errorId: errorInfo.errorId,
					timestamp: new Date().toISOString(),
				}),
				{
					status: 500,
					headers: {
						'Content-Type': 'application/json',
						'X-Error-Id': errorInfo.errorId,
					},
				},
			);
		}
	},

	/**
	 * 定時任務處理函式
	 * 定時自動備份金鑰（僅在資料發生變化時執行）
	 * @param {Object} event - 定時事件物件
	 * @param {Object} env - 環境變數物件
	 * @param {Object} ctx - 執行上下文
	 */
	async scheduled(event, env, ctx) {
		const logger = getLogger(env);
		const timer = new PerformanceTimer('ScheduledBackup', logger);

		// 早於任何 KV 讀取捕獲時間戳：此時刻之前 stage 的 pending hash 必然對應"不晚於我們即將備份的資料"，
		// 傳給 saveDataHash 以便清理分片匯入等場景下殘留的 pending。
		const backupStartedAt = Date.now();

		try {
			logger.info('定時備份任務開始', {
				scheduledTime: new Date().toISOString(),
				cron: event.cron || 'manual',
			});

			// 取得所有金鑰
			const secrets = await getAllSecrets(env);
			logger.info('取得金鑰完成', {
				secretCount: secrets ? secrets.length : 0,
			});

			// 輸出前幾個金鑰的詳細資訊用於除錯
			if (secrets && secrets.length > 0) {
				const sampleSecrets = secrets.slice(0, 3).map((s) => ({
					id: s.id,
					name: s.name,
					account: s.account,
					type: s.type,
					hasUpdatedAt: !!s.updatedAt,
				}));
				logger.debug('金鑰樣本資訊', { sampleSecrets });
			}

			if (!secrets || secrets.length === 0) {
				logger.info('沒有金鑰需要備份，任務結束');
				return;
			}

			// 強制檢查資料變化（增強除錯）
			logger.info('開始資料變化檢測');
			timer.checkpoint('檢測開始');

			const currentHash = await generateDataHash(secrets, env);
			const [lastHash, pendingHashEntry] = await Promise.all([env.SECRETS_KV.get('last_backup_hash'), getPendingDataHash(env)]);
			const hasFreshPendingHash = isPendingDataHashFresh(pendingHashEntry) && pendingHashEntry.hash === currentHash;
			const pendingHashHasCommittedBackup = hasFreshPendingHash ? await hasCommittedBackupSince(env, pendingHashEntry.updatedAt) : false;

			logger.info('詳細資料變化檢測', {
				currentHashPreview: currentHash.substring(0, 16) + '...',
				lastHashPreview: lastHash ? lastHash.substring(0, 16) + '...' : 'null',
				pendingHashPreview: pendingHashEntry?.hash ? pendingHashEntry.hash.substring(0, 16) + '...' : 'null',
				pendingHashHasCommittedBackup,
				secretCount: secrets.length,
			});

			const dataChangedState = !lastHash || currentHash !== lastHash;

			// 如果雜湊值不存在或不匹配，強制執行備份
			const dataChanged = !lastHash || currentHash !== lastHash;
			logger.info('資料變化檢測結果', {
				changed: dataChangedState,
				reason: !lastHash ? '首次備份' : dataChanged ? '資料已變化' : '資料未變化',
			});

			if (!dataChanged || pendingHashHasCommittedBackup) {
				logger.info('資料未變化，跳過備份', {
					tip: pendingHashHasCommittedBackup
						? '檢測到已有同一批資料的備份記錄，跳過本次定時補償'
						: '如果修改了金鑰但未觸發備份，請檢查 saveDataHash 呼叫',
				});
				timer.end({ skipped: true });
				return;
			}

			if (hasFreshPendingHash) {
				logger.info('發現待完成備份雜湊，但尚未確認已有備份落盤，繼續執行定時備份兜底');
			}

			logger.info('檢測到資料變化，開始建立備份');
			timer.checkpoint('開始備份');
			const backupFormat = await resolveConfiguredBackupFormat(env, logger);
			const backupEntry = await createBackupEntry(secrets, env, {
				format: backupFormat,
				reason: 'scheduled',
				strict: false,
			});
			const { backupKey, backupContent, encrypted: isEncrypted, format: storedFormat, count: storedCount, metadata } = backupEntry;

			if (isEncrypted) {
				logger.info('備份資料已加密', {
					backupKey,
					encrypted: true,
					format: storedFormat,
				});
			} else {
				logger.warn('備份資料以明文儲存', {
					backupKey,
					reason: '未設定 ENCRYPTION_KEY',
					format: storedFormat,
				});
			}
			if (backupEntry.skippedInvalidCount > 0) {
				logger.warn('自動備份已跳過無效金鑰', {
					backupKey,
					skippedInvalidCount: backupEntry.skippedInvalidCount,
				});
			}

			// 儲存備份到KV
			await putBackupRecord(env, backupKey, backupContent, metadata);
			timer.checkpoint('備份已儲存');

			// WebDAV 自動推送（使用 waitUntil 確保 Worker 不會在推送完成前退出）
			ctx.waitUntil(pushToAllWebDAV(backupKey, backupContent, env));

			// S3 自動推送
			ctx.waitUntil(pushToAllS3(backupKey, backupContent, env));

			// OneDrive 自動推送
			ctx.waitUntil(pushToAllOneDrive(backupKey, backupContent, env));

			// Google Drive 自動推送
			ctx.waitUntil(pushToAllGoogleDrive(backupKey, backupContent, env));

			logger.info('自動備份完成', {
				backupKey,
				secretCount: storedCount,
				encrypted: isEncrypted,
				format: storedFormat,
			});

			// 儲存當前資料的雜湊值
			logger.debug('更新資料雜湊值');
			await saveDataHash(env, secrets, {
				reason: 'scheduled',
				skippedInvalidCount: backupEntry.skippedInvalidCount,
				backupStartedAt,
			});
			timer.checkpoint('雜湊已更新');

			// 清理舊備份（根據使用者設定保留數量）
			logger.debug('清理舊備份檔案');
			await cleanupOldBackups(env);
			timer.checkpoint('清理完成');

			const duration = timer.end({
				success: true,
				backupKey,
				secretCount: storedCount,
			});

			logger.info('定時備份任務執行完成', {
				duration,
				backupKey,
			});
		} catch (error) {
			logger.error(
				'定時備份任務執行失敗',
				{
					duration: timer.getDuration(),
				},
				error,
			);
			timer.end({ success: false, error: error.message });
		}
	},
};
