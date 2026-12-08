/**
 * 智慧備份系統
 * 實現事件驅動的即時備份策略
 *
 * 策略：
 * 1. 資料變化時立即備份並推送 WebDAV（事件驅動，每次變更都備份）
 * 2. 保留定時備份作為兜底（每日檢查一次）
 * 3. 自動清理舊備份（保留數量由使用者設定的 maxBackups 控制，預設100個）
 *
 * 設定選項（BACKUP_CONFIG）：
 * - MAX_BACKUPS: 預設最大保留備份數（100），使用者可在設定中自定義（0表示不限制）
 * - AUTO_CLEANUP_ENABLED: 是否啟用自動清理（預設true）
 *
 * 清理機制：
 * - 每次備份完成後自動觸發清理檢查
 * - 如果備份數量 > MAX_BACKUPS，保留最新的 MAX_BACKUPS 個，刪除其餘的
 * - 備份按時間戳排序，最早的備份優先被刪除
 */

import { getLogger } from './logger.js';
import { getMonitoring } from './monitoring.js';
import { pushToAllWebDAV } from './webdav.js';
import { pushToAllS3 } from './s3.js';
import { pushToAllOneDrive } from './onedrive.js';
import { pushToAllGoogleDrive } from './gdrive.js';
import { deleteBackupRecord, listAllBackupKeys, putBackupRecord } from './backup-index.js';
import { createBackupEntry } from './backup-format.js';
import { clearPendingDataHash, saveDataHash } from './data-hash.js';
import { DEFAULT_EXPORT_FORMAT, getDefaultExportFormat } from './settings.js';

/**
 * 備份設定
 */
const BACKUP_CONFIG = {
	// 預設最大保留備份數，使用者可在設定中自定義（KV key: settings.maxBackups）
	// 設定為 0 表示不限制（停用自動清理）
	MAX_BACKUPS: 100,

	// 是否啟用自動清理舊備份
	AUTO_CLEANUP_ENABLED: true,

	// 是否啟用事件驅動備份
	EVENT_DRIVEN_ENABLED: true,

	// 是否啟用定時備份
	SCHEDULED_BACKUP_ENABLED: true,
};

export async function resolveConfiguredBackupFormat(env, logger) {
	return getDefaultExportFormat(env, {
		fallbackOnError: true,
		onError: (error) => {
			logger?.warn?.('讀取預設備份格式失敗，已回退為 JSON', {
				errorMessage: error.message,
				fallbackFormat: DEFAULT_EXPORT_FORMAT,
			});
		},
	});
}

/**
 * 校驗 maxBackups 值，非法值回退預設 100
 * @param {*} value - 待校驗值
 * @returns {number} 合法的整數值（0~1000）
 */
function sanitizeMaxBackups(value) {
	if (typeof value !== 'number' || !Number.isInteger(value) || value < 0 || value > 1000) {
		return BACKUP_CONFIG.MAX_BACKUPS;
	}
	return value;
}

/**
 * 備份管理器
 */
class BackupManager {
	constructor(env) {
		this.env = env;
		this.logger = getLogger(env);
		this.backupInProgress = false;
		this.pendingBackups = [];
		this.pendingSecrets = null; // 併發期間暫存最新的金鑰快照
		this.pendingReason = null;
		this.pendingCtx = null;
		this.pendingCompletion = null;
	}

	/**
	 * 觸發備份（事件驅動，每次資料變更立即執行）
	 */
	async triggerBackup(secrets, options = {}) {
		const { immediate = false, reason = 'event-driven', ctx, waitForCompletion = false } = options;

		this.logger.info('🔔 收到備份觸發請求', {
			reason,
			immediate,
			secretCount: secrets?.length || 0,
		});

		// 如果未啟用事件驅動備份，跳過
		if (!BACKUP_CONFIG.EVENT_DRIVEN_ENABLED && !immediate) {
			this.logger.warn('⏭️ 事件驅動備份未啟用', { reason });
			return null;
		}

		// 檢查是否正在備份：暫存最新快照，待當前備份完成後自動執行
		if (this.backupInProgress) {
			this.logger.debug('⏳ 備份已在進行中，已暫存最新資料等待執行');
			return this._queuePendingBackup(secrets, {
				reason,
				ctx,
				immediate,
				waitForCompletion,
			});
		}

		// 立即執行備份
		return this.executeBackup(secrets, reason, ctx);
	}

	/**
	 * 執行備份
	 */
	async executeBackup(secrets, reason = 'manual', ctx) {
		if (!secrets || secrets.length === 0) {
			this.logger.info('📭 無金鑰需要備份');
			return null;
		}

		this.backupInProgress = true;
		const startTime = Date.now();

		try {
			this.logger.info('🔄 開始執行備份', {
				reason,
				secretCount: secrets.length,
			});

			const backupFormat = await resolveConfiguredBackupFormat(this.env, this.logger);
			const backupEntry = await createBackupEntry(secrets, this.env, {
				format: backupFormat,
				reason,
				includeUtcMarker: true,
				strict: reason === 'manual',
			});
			const { backupKey, backupContent, encrypted: isEncrypted, count: storedCount, metadata } = backupEntry;

			if (isEncrypted) {
				this.logger.debug('🔒 備份資料已加密');
			} else {
				this.logger.warn('⚠️ 備份資料以明文儲存（未設定 ENCRYPTION_KEY）');
			}
			if (backupEntry.skippedInvalidCount > 0) {
				this.logger.warn('⚠️ 備份已跳過無效金鑰', {
					reason,
					skippedInvalidCount: backupEntry.skippedInvalidCount,
				});
			}

			// 儲存備份
			await putBackupRecord(this.env, backupKey, backupContent, metadata);

			// WebDAV 自動推送（通過 ctx.waitUntil 託管，確保 Worker 回應後推送仍能完成）
			const webdavPromise = pushToAllWebDAV(backupKey, backupContent, this.env).catch((err) => {
				this.logger.warn('WebDAV 推送異常（不影響備份）', {}, err);
			});
			if (ctx) {
				ctx.waitUntil(webdavPromise);
			}

			// S3 自動推送
			const s3Promise = pushToAllS3(backupKey, backupContent, this.env).catch((err) => {
				this.logger.warn('S3 推送異常（不影響備份）', {}, err);
			});
			if (ctx) {
				ctx.waitUntil(s3Promise);
			}

			const oneDrivePromise = pushToAllOneDrive(backupKey, backupContent, this.env).catch((err) => {
				this.logger.warn('OneDrive 推送異常（不影響備份）', {}, err);
			});
			if (ctx) {
				ctx.waitUntil(oneDrivePromise);
			}

			const googleDrivePromise = pushToAllGoogleDrive(backupKey, backupContent, this.env).catch((err) => {
				this.logger.warn('Google Drive 推送異常（不影響備份）', {}, err);
			});
			if (ctx) {
				ctx.waitUntil(googleDrivePromise);
			}

			await saveDataHash(this.env, secrets, {
				reason,
				skippedInvalidCount: backupEntry.skippedInvalidCount,
				backupStartedAt: startTime,
			});

			const duration = Date.now() - startTime;

			this.logger.info('✅ 備份完成', {
				backupKey,
				reason,
				secretCount: storedCount,
				encrypted: isEncrypted,
				format: backupEntry.format,
				duration,
			});

			// 記錄效能指標
			try {
				const monitoring = getMonitoring(this.env);
				if (monitoring && monitoring.getPerformanceMonitor) {
					monitoring.getPerformanceMonitor().recordMetric('backup_duration', duration, 'ms', {
						reason,
						encrypted: isEncrypted,
						count: storedCount,
					});
				}
			} catch (metricsError) {
				// 效能指標記錄失敗不影響備份
				this.logger.debug('效能指標記錄失敗', {}, metricsError);
			}

			// 非同步清理舊備份（不阻塞）
			this._cleanupOldBackupsAsync().catch((err) => {
				this.logger.warn('清理舊備份失敗（不影響主流程）', {}, err);
			});

			return {
				success: true,
				backupKey,
				secretCount: storedCount,
				encrypted: isEncrypted,
				format: backupEntry.format,
				skippedInvalidCount: backupEntry.skippedInvalidCount,
				duration,
			};
		} catch (error) {
			this.logger.error('❌ 備份失敗', { reason }, error);

			// 嘗試捕獲錯誤到監控系統
			try {
				const monitoring = getMonitoring(this.env);
				if (monitoring && monitoring.getErrorMonitor) {
					monitoring.getErrorMonitor().captureError(error, { operation: 'backup', reason });
				}
			} catch (monitoringError) {
				// 監控系統錯誤不影響主流程
				this.logger.debug('監控系統捕獲錯誤失敗', {}, monitoringError);
			}

			throw error;
		} finally {
			this.backupInProgress = false;

			const nextPendingBackup = this._dequeuePendingBackup();
			if (nextPendingBackup) {
				this.logger.info('🔁 執行暫存的補償備份', {
					reason: nextPendingBackup.reason,
					immediate: nextPendingBackup.exact === true,
				});
				this.executeBackup(nextPendingBackup.secrets, nextPendingBackup.reason, nextPendingBackup.ctx)
					.then((result) => {
						this._resolveCompletionHandles(nextPendingBackup.completionHandles, result);
					})
					.catch((err) => {
						this._rejectCompletionHandles(nextPendingBackup.completionHandles, err);
						this.logger.error('補償備份失敗', { reason: nextPendingBackup.reason }, err);
					});
			}
		}
	}

	_queuePendingBackup(secrets, options = {}) {
		const completionHandle = options.immediate === true || options.waitForCompletion === true ? this._createCompletionHandle() : null;
		const queuedBackup = {
			secrets,
			reason: options.reason || 'event-driven',
			ctx: options.ctx || null,
			exact: options.immediate === true,
			completionHandles: completionHandle ? [completionHandle] : [],
		};
		const lastPendingBackup = this.pendingBackups[this.pendingBackups.length - 1];

		if (lastPendingBackup && lastPendingBackup.exact !== true && queuedBackup.exact !== true) {
			this.pendingBackups[this.pendingBackups.length - 1] = {
				...lastPendingBackup,
				secrets: queuedBackup.secrets,
				reason: queuedBackup.reason,
				ctx: queuedBackup.ctx || lastPendingBackup.ctx || null,
				completionHandles: [...lastPendingBackup.completionHandles, ...queuedBackup.completionHandles],
			};
		} else if (queuedBackup.exact === true) {
			const supersededDeferredBackup =
				this.pendingBackups.length > 0 && this.pendingBackups[this.pendingBackups.length - 1].exact !== true
					? this.pendingBackups.pop()
					: null;

			if (!queuedBackup.ctx && supersededDeferredBackup?.ctx) {
				queuedBackup.ctx = supersededDeferredBackup.ctx;
			}
			if (supersededDeferredBackup) {
				this._supersedeDeferredPendingBackup(supersededDeferredBackup, queuedBackup.reason);
			}

			this.pendingBackups.push(queuedBackup);
		} else {
			if (!queuedBackup.ctx && lastPendingBackup?.ctx) {
				queuedBackup.ctx = lastPendingBackup.ctx;
			}
			this.pendingBackups.push(queuedBackup);
		}

		this._syncPendingState();
		return completionHandle ? completionHandle.promise : { queued: true };
	}

	_createCompletionHandle() {
		let resolve;
		let reject;
		const promise = new Promise((resolvePromise, rejectPromise) => {
			resolve = resolvePromise;
			reject = rejectPromise;
		});

		return {
			promise,
			resolve,
			reject,
		};
	}

	_dequeuePendingBackup() {
		if (this.pendingBackups.length > 0) {
			const nextPendingBackup = this.pendingBackups.shift();
			this._syncPendingState();
			return nextPendingBackup;
		}

		if (!this.pendingSecrets) {
			return null;
		}

		const legacyPendingBackup = {
			secrets: this.pendingSecrets,
			reason: this.pendingReason || 'event-driven',
			ctx: this.pendingCtx || null,
			exact: false,
			completionHandles: this.pendingCompletion ? [this.pendingCompletion] : [],
		};

		this.pendingSecrets = null;
		this.pendingReason = null;
		this.pendingCtx = null;
		this.pendingCompletion = null;
		return legacyPendingBackup;
	}

	_resolveCompletionHandles(completionHandles = [], result) {
		completionHandles.forEach((completionHandle) => completionHandle?.resolve?.(result));
	}

	_rejectCompletionHandles(completionHandles = [], error) {
		completionHandles.forEach((completionHandle) => completionHandle?.reject?.(error));
	}

	_supersedeDeferredPendingBackup(pendingBackup, exactReason) {
		if (!pendingBackup) {
			return;
		}

		if (pendingBackup.completionHandles?.length > 0) {
			this._resolveCompletionHandles(pendingBackup.completionHandles, {
				queued: true,
				superseded: true,
				reason: pendingBackup.reason,
				supersededBy: exactReason,
			});
		}

		void clearPendingDataHash(this.env, { silent: true });
		this.logger.debug('已丟棄過期的暫存事件備份，優先保留立即備份', {
			supersededReason: pendingBackup.reason,
			exactReason,
		});
	}

	_syncPendingState() {
		const lastPendingBackup = this.pendingBackups[this.pendingBackups.length - 1] || null;
		this.pendingSecrets = lastPendingBackup?.secrets || null;
		this.pendingReason = lastPendingBackup?.reason || null;
		this.pendingCtx = lastPendingBackup?.ctx || null;
		this.pendingCompletion = lastPendingBackup?.completionHandles?.[0] || null;
	}

	/**
	 * 從 KV 讀取使用者設定的 maxBackups，回退到 BACKUP_CONFIG.MAX_BACKUPS
	 * @private
	 */
	async _getMaxBackups() {
		try {
			const raw = await this.env.SECRETS_KV.get('settings');
			if (raw) {
				const settings = JSON.parse(raw);
				if (settings.maxBackups !== undefined) {
					return sanitizeMaxBackups(settings.maxBackups);
				}
			}
		} catch {
			// 讀取失敗時使用預設值
		}
		return BACKUP_CONFIG.MAX_BACKUPS;
	}

	/**
	 * 非同步清理舊備份
	 * @private
	 */
	async _cleanupOldBackupsAsync() {
		// 檢查是否啟用自動清理
		if (!BACKUP_CONFIG.AUTO_CLEANUP_ENABLED) {
			this.logger.debug('⏭️ 自動清理已停用，跳過');
			return;
		}

		const maxBackups = await this._getMaxBackups();

		// 檢查是否設定了備份限制（0表示不限制）
		if (maxBackups === 0) {
			this.logger.debug('⏭️ 備份數量不限制（maxBackups=0），跳過清理');
			return;
		}

		try {
			const backupKeys = (await listAllBackupKeys(this.env)).sort((a, b) => b.name.localeCompare(a.name));

			this.logger.debug('🔍 檢查備份檔案', { count: backupKeys.length });

			if (backupKeys.length <= maxBackups) {
				this.logger.debug('✅ 備份檔案數量正常', {
					current: backupKeys.length,
					max: maxBackups,
				});
				return;
			}

			// 按檔名排序（最新的在前）
			backupKeys.sort((a, b) => b.name.localeCompare(a.name));

			// 保留最新的備份，刪除其餘的
			const keysToDelete = backupKeys.slice(maxBackups);

			this.logger.info('🧹 開始清理舊備份', {
				totalBackups: backupKeys.length,
				toDelete: keysToDelete.length,
				toKeep: maxBackups,
			});

			// 批次刪除（避免阻塞太久）
			const deletePromises = keysToDelete.map((key) =>
				deleteBackupRecord(this.env, key.name, key.metadata)
					.then((result) => {
						if (!result?.success) {
							this.logger.warn(`刪除備份失敗: ${key.name}`, {}, result?.error);
						}
					})
					.catch((err) => {
						this.logger.warn(`刪除備份失敗: ${key.name}`, {}, err);
					}),
			);

			await Promise.all(deletePromises);

			this.logger.info('✅ 舊備份清理完成', {
				deleted: keysToDelete.length,
				remaining: maxBackups,
			});
		} catch (error) {
			this.logger.error('清理舊備份失敗', {}, error);
			// 不丟擲錯誤，避免影響主流程
		}
	}
}

/**
 * 全域性備份管理器例項
 */
let backupManager = null;

/**
 * 取得備份管理器例項
 */
export function getBackupManager(env) {
	if (!backupManager || backupManager.env !== env) {
		backupManager = new BackupManager(env);
	}
	return backupManager;
}

/**
 * 快捷方法：觸發備份
 */
export async function triggerBackup(secrets, env, options = {}) {
	const manager = getBackupManager(env);
	return manager.triggerBackup(secrets, options);
}

/**
 * 快捷方法：立即執行備份
 */
export async function executeImmediateBackup(secrets, env, reason = 'manual') {
	const manager = getBackupManager(env);
	return manager.executeBackup(secrets, reason);
}

/**
 * 匯出設定和類
 */
export { BACKUP_CONFIG, BackupManager, sanitizeMaxBackups };

/**
 * 使用示例：
 *
 * // 在 API 中觸發事件驅動備份
 * import { triggerBackup } from './utils/backup.js';
 *
 * // 新增金鑰後
 * await triggerBackup(secrets, env, { reason: 'secret-added' });
 *
 * // 更新金鑰後
 * await triggerBackup(secrets, env, { reason: 'secret-updated' });
 *
 * // 刪除金鑰後
 * await triggerBackup(secrets, env, { reason: 'secret-deleted' });
 *
 * // 立即備份（忽略防抖）
 * await triggerBackup(secrets, env, { immediate: true, reason: 'manual' });
 */
