/**
 * Shared secret storage helpers.
 */

import { encryptSecrets, decryptSecrets } from '../../utils/encryption.js';
import { getLogger } from '../../utils/logger.js';
import { triggerBackup } from '../../utils/backup.js';
import { KV_KEYS } from '../../utils/constants.js';
import { clearPendingDataHash, stageDataHash } from '../../utils/data-hash.js';

/**
 * Save secrets to KV and trigger event-driven backup.
 *
 * When a request context is available, non-immediate backups are scheduled
 * through `ctx.waitUntil()` so expensive formats such as HTML do not block
 * normal CRUD responses. Immediate backups still run in-request.
 */
export async function saveSecretsToKV(env, secrets, reason = 'update', options = {}, ctx) {
	const logger = getLogger(env);
	const { immediate = false, skipBackup = false } = options;
	const shouldStageDataHash = Boolean(ctx?.waitUntil) && immediate !== true && skipBackup !== true;

	try {
		const encryptedData = await encryptSecrets(secrets, env);
		await env.SECRETS_KV.put(KV_KEYS.SECRETS, encryptedData);

		if (env.ENCRYPTION_KEY) {
			logger.info('✅ 金鑰已加密儲存', { count: secrets.length });
		} else {
			logger.warn('⚠️ 金鑰以明文儲存（未設定 ENCRYPTION_KEY）', { count: secrets.length });
		}

		if (skipBackup === true) {
			// 事件驅動備份被跳過（分片匯入的中間片）：仍然 stage 當前資料雜湊，
			// 這樣即使後續分片丟失或客戶端偽造後設資料，定時 cron 也能通過雜湊比對兜底
			const stagedHash = await stageDataHash(env, secrets);
			if (stagedHash === null) {
				// pending hash 未寫入：失去 cron 跳過冗餘備份的兜底訊號，且若末片永遠不到，
				// 中間片資料可能得不到即時備份。回退為觸發一次即時備份，確保本片已落盤備份。
				logger.warn('stage pending data hash 失敗，回退觸發即時備份以兜底中間片', { reason });
				try {
					await triggerBackup(secrets, env, {
						reason: `${reason}-stage-failed-fallback`,
						immediate: true,
						ctx,
					});
				} catch (err) {
					logger.warn('回退即時備份失敗（不影響主流程）', { reason }, err);
				}
				return;
			}
			logger.debug('跳過即時備份，已 stage pending hash 供 cron 兜底', { reason, immediate });
			return;
		}

		try {
			if (shouldStageDataHash) {
				await stageDataHash(env, secrets);
			}

			const backupPromise = triggerBackup(secrets, env, {
				reason,
				immediate,
				ctx,
				waitForCompletion: shouldStageDataHash,
			})
				.then((backupResult) => {
					if (backupResult) {
						logger.debug('備份已觸發', { reason, immediate, result: backupResult });
					}
				})
				.catch(async (err) => {
					if (shouldStageDataHash) {
						await clearPendingDataHash(env);
					}
					logger.warn('觸發備份失敗（不影響主流程）', { reason }, err);
				});

			if (shouldStageDataHash) {
				ctx.waitUntil(backupPromise);
				logger.debug('備份已轉入後臺執行', { reason, immediate });
			} else {
				await backupPromise;
			}
		} catch (err) {
			if (shouldStageDataHash) {
				await clearPendingDataHash(env);
			}
			logger.warn('觸發備份失敗（不影響主流程）', { reason }, err);
		}
	} catch (error) {
		logger.error('儲存金鑰到 KV 失敗', {}, error);
		throw error;
	}
}

/**
 * Read and decrypt all stored secrets.
 */
export async function getAllSecrets(env) {
	const logger = getLogger(env);

	try {
		const secretsData = await env.SECRETS_KV.get(KV_KEYS.SECRETS, 'text');
		return await decryptSecrets(secretsData, env);
	} catch (error) {
		logger.error('取得金鑰列表失敗', { errorMessage: error.message }, error);
		throw error;
	}
}
