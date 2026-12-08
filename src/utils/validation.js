/**
 * 驗證工具模組
 * 提供各種驗證功能和請求驗證中介軟體
 */

import { createErrorResponse } from './response.js';
import { LIMITS } from './constants.js';

// ==================== 驗證中介軟體系統 ====================

/**
 * Schema 驗證器類
 * 用於定義和驗證請求資料結構
 */
class Schema {
	constructor(definition) {
		this.definition = definition;
	}

	/**
	 * 驗證資料是否符合schema定義
	 * @param {Object} data - 要驗證的資料
	 * @returns {Object} { valid: boolean, errors: string[], data: Object }
	 */
	validate(data) {
		const errors = [];
		const validated = {};

		for (const [field, rules] of Object.entries(this.definition)) {
			const value = data[field];

			// 處理必填欄位
			if (rules.required && (value === undefined || value === null || value === '')) {
				errors.push(rules.message || `欄位 "${field}" 是必填項`);
				continue;
			}

			// 可選欄位且未提供值，使用預設值
			if (!rules.required && (value === undefined || value === null)) {
				if (rules.default !== undefined) {
					validated[field] = rules.default;
				}
				continue;
			}

			// 類型驗證
			if (rules.type && value !== undefined && value !== null) {
				const typeValid = this._validateType(value, rules.type);
				if (!typeValid) {
					errors.push(`欄位 "${field}" 類型錯誤，期望 ${rules.type}`);
					continue;
				}
			}

			// 自定義驗證函式
			if (rules.validator) {
				const result = rules.validator(value, data);
				if (result !== true) {
					errors.push(typeof result === 'string' ? result : `欄位 "${field}" 驗證失敗`);
					continue;
				}
			}

			// 值轉換
			let finalValue = value;
			if (rules.transform) {
				finalValue = rules.transform(value);
			}

			validated[field] = finalValue;
		}

		return {
			valid: errors.length === 0,
			errors,
			data: validated,
		};
	}

	_validateType(value, type) {
		switch (type) {
			case 'string':
				return typeof value === 'string';
			case 'number':
				return typeof value === 'number' && !isNaN(value);
			case 'boolean':
				return typeof value === 'boolean';
			case 'array':
				return Array.isArray(value);
			case 'object':
				return typeof value === 'object' && !Array.isArray(value);
			default:
				return true;
		}
	}
}

/**
 * 請求驗證中介軟體
 * 自動解析 JSON body 並驗證
 *
 * @param {Schema|Object} schema - 驗證規則（Schema例項或定義物件）
 * @returns {Function} 驗證中介軟體函式
 *
 * @example
 * const body = await validateRequest(addSecretSchema)(request, env);
 * if (body instanceof Response) return body; // 驗證失敗
 * // body 現在是驗證並規範化後的資料
 */
export function validateRequest(schema) {
	const schemaInstance = schema instanceof Schema ? schema : new Schema(schema);

	return async (request) => {
		try {
			// 解析請求體
			const body = await request.json();

			// 驗證資料
			const result = schemaInstance.validate(body);

			if (!result.valid) {
				return createErrorResponse('請求驗證失敗', result.errors.join('; '), 400, request);
			}

			// 返回驗證後的資料
			return result.data;
		} catch (error) {
			if (error.name === 'SyntaxError') {
				return createErrorResponse('請求格式錯誤', '無效的JSON格式', 400, request);
			}
			throw error;
		}
	};
}

// ==================== 預定義驗證規則 ====================

/**
 * 新增金鑰的驗證規則
 */
export const addSecretSchema = new Schema({
	name: {
		required: true,
		type: 'string',
		message: '服務名稱不能為空',
		transform: (v) => v.trim(),
		validator: (v) => {
			if (v.trim().length > 50) {
				return `服務名稱過長，最多支援50個字元（當前：${v.trim().length}）`;
			}
			return true;
		},
	},
	secret: {
		required: true,
		type: 'string',
		message: '金鑰不能為空',
		transform: (v) => v.toUpperCase().trim(),
		validator: (v) => {
			const validation = validateBase32(v);
			if (!validation.valid) {
				return `金鑰驗證失敗：${validation.error}`;
			}
			return true;
		},
	},
	account: {
		required: false,
		type: 'string',
		default: '',
		transform: (v) => (v ? v.trim() : ''),
	},
	type: {
		required: false,
		type: 'string',
		default: 'TOTP',
		transform: (v) => v.toUpperCase(),
		validator: (v) => ['TOTP', 'HOTP'].includes(v.toUpperCase()) || '不支援的OTP類型，僅支援TOTP或HOTP',
	},
	digits: {
		required: false,
		type: 'number',
		default: 6,
		transform: (v) => parseInt(v, 10),
		validator: (v) => [6, 8].includes(parseInt(v, 10)) || '驗證碼位數僅支援6位或8位',
	},
	period: {
		required: false,
		type: 'number',
		default: 30,
		transform: (v) => parseInt(v, 10),
		validator: (v) => [30, 60, 120].includes(parseInt(v, 10)) || 'TOTP週期僅支援30、60或120秒',
	},
	algorithm: {
		required: false,
		type: 'string',
		default: 'SHA1',
		transform: (v) => v.toUpperCase(),
		validator: (v) => ['SHA1', 'SHA256', 'SHA512'].includes(v.toUpperCase()) || '雜湊演算法僅支援SHA1、SHA256或SHA512',
	},
	counter: {
		required: false,
		type: 'number',
		default: 0,
		transform: (v) => parseInt(v, 10),
		validator: (v) => {
			const num = parseInt(v, 10);
			return (num >= 0 && Number.isInteger(num)) || 'HOTP計數器必須是非負整數';
		},
	},
});

/**
 * 更新金鑰的驗證規則（與新增相同，但需要ID）
 */
export const updateSecretSchema = new Schema({
	id: {
		required: true,
		type: 'string',
		message: '金鑰ID不能為空',
	},
	...addSecretSchema.definition,
});

/**
 * 批次匯入驗證規則
 */
export const batchImportSchema = new Schema({
	secrets: {
		required: true,
		type: 'array',
		message: '請提供金鑰陣列',
		validator: (v) => {
			if (!Array.isArray(v)) {
				return '金鑰資料必須是陣列格式';
			}
			if (v.length === 0) {
				return '金鑰陣列不能為空';
			}
			if (v.length > LIMITS.BULK_IMPORT_CHUNK_SIZE) {
				return `批次匯入數量過多（${v.length}個），單次最多支援${LIMITS.BULK_IMPORT_CHUNK_SIZE}個`;
			}
			return true;
		},
	},
	immediateBackup: {
		required: false,
		type: 'boolean',
		default: true,
	},
	chunkIndex: {
		required: false,
		type: 'number',
		validator: (v) => (Number.isInteger(v) && v >= 1) || 'chunkIndex 必須是大於等於 1 的整數',
	},
	chunkCount: {
		required: false,
		type: 'number',
		validator: (v) => (Number.isInteger(v) && v >= 1) || 'chunkCount 必須是大於等於 1 的整數',
	},
});

/**
 * 備份恢復驗證規則
 */
export const restoreBackupSchema = new Schema({
	backupKey: {
		required: true,
		type: 'string',
		message: '備份鍵不能為空',
		validator: (v) => {
			if (!/^backup_\d{4}-\d{2}-\d{2}(?:_[\w-]+)?\.(?:json|txt|csv|html)$/.test(v)) {
				return '備份檔名格式不正確，應為 backup_YYYY-MM-DD_HH-MM-SS-mmm-xxxx.(json|txt|csv|html)';
			}
			return true;
		},
	},
	preview: {
		required: false,
		type: 'boolean',
		default: false,
	},
});

/**
 * WebDAV 設定驗證規則
 */
export const webdavConfigSchema = new Schema({
	id: { required: false, type: 'string' },
	name: {
		required: true,
		type: 'string',
		message: '目標名稱不能為空',
		transform: (v) => v.trim(),
		validator: (v) => {
			if (v.trim().length > 30) {
				return `目標名稱過長，最多支援30個字元（當前：${v.trim().length}）`;
			}
			return true;
		},
	},
	url: {
		required: true,
		type: 'string',
		message: 'WebDAV URL 不能為空',
		validator: (v) => {
			try {
				const u = new URL(v);
				return u.protocol === 'https:' || 'URL 必須使用 HTTPS';
			} catch {
				return 'URL 格式無效';
			}
		},
		transform: (v) => v.replace(/\/+$/, ''),
	},
	username: { required: true, type: 'string', message: '使用者名稱不能為空' },
	password: { required: false, type: 'string', default: '' },
	path: {
		required: false,
		type: 'string',
		default: '/',
		transform: (v) => {
			const p = v.trim().replace(/\/+/g, '/').replace(/\/+$/, '');
			return p.startsWith('/') ? p || '/' : '/' + p;
		},
	},
});

/**
 * S3 設定驗證規則
 */
export const s3ConfigSchema = new Schema({
	id: { required: false, type: 'string' },
	name: {
		required: true,
		type: 'string',
		message: '目標名稱不能為空',
		transform: (v) => v.trim(),
		validator: (v) => {
			if (v.trim().length > 30) {
				return `目標名稱過長，最多支援30個字元（當前：${v.trim().length}）`;
			}
			return true;
		},
	},
	endpoint: {
		required: true,
		type: 'string',
		message: 'Endpoint 不能為空',
		validator: (v) => {
			try {
				const u = new URL(v);
				return u.protocol === 'https:' || 'URL 必須使用 HTTPS';
			} catch {
				return 'URL 格式無效';
			}
		},
		transform: (v) => v.replace(/\/+$/, ''),
	},
	bucket: { required: true, type: 'string', message: 'Bucket 不能為空' },
	region: { required: false, type: 'string', default: 'auto' },
	accessKeyId: { required: true, type: 'string', message: 'Access Key ID 不能為空' },
	secretAccessKey: { required: false, type: 'string', default: '' },
	prefix: {
		required: false,
		type: 'string',
		default: '',
		transform: (v) => {
			if (!v || !v.trim()) {
				return '';
			}
			const p = v.trim().replace(/\/+/g, '/').replace(/^\/+/, '').replace(/\/+$/, '');
			return p ? p + '/' : '';
		},
	},
});

/**
 * OAuth 網盤設定驗證規則
 */
export const cloudDriveConfigSchema = new Schema({
	id: { required: false, type: 'string' },
	name: {
		required: true,
		type: 'string',
		message: '目標名稱不能為空',
		transform: (v) => v.trim(),
		validator: (v) => {
			if (v.trim().length > 30) {
				return `目標名稱過長，最多支援30個字元（當前：${v.trim().length}）`;
			}
			return true;
		},
	},
	folderPath: {
		required: false,
		type: 'string',
		default: '/2FA-Backups',
		transform: (v) => {
			const normalized = (v || '/2FA-Backups').trim().replace(/\/+/g, '/').replace(/\/+$/, '');
			return normalized.startsWith('/') ? normalized || '/' : '/' + normalized;
		},
		validator: (v) => {
			const normalized = (v || '/2FA-Backups').trim().replace(/\/+/g, '/').replace(/\/+$/, '');
			const finalPath = normalized.startsWith('/') ? normalized || '/' : '/' + normalized;

			if (finalPath.length > 200) {
				return '備份目錄過長，最多支援 200 個字元';
			}

			const segments = finalPath.split('/').filter(Boolean);
			if (segments.some((segment) => segment === '.' || segment === '..')) {
				return '備份目錄不能包含 "." 或 ".."';
			}

			return true;
		},
	},
});

/**
 * 僅包含目標 ID 的驗證規則
 */
export const destinationIdSchema = new Schema({
	id: { required: true, type: 'string', message: '目標 ID 不能為空' },
});

/**
 * 目標啟用/停用切換驗證規則
 */
export const toggleDestinationSchema = new Schema({
	id: { required: true, type: 'string', message: '目標 ID 不能為空' },
	enabled: { required: true, type: 'boolean', message: '啟用狀態不能為空' },
});

// ==================== 原有驗證函式 ====================

/**
 * 驗證Base32金鑰格式和安全性
 * @param {string} secret - Base32編碼的金鑰
 * @returns {Object} 驗證結果 {valid: boolean, error?: string, warning?: string}
 */
export function validateBase32(secret) {
	if (!secret || !secret.trim()) {
		return { valid: false, error: '金鑰不能為空' };
	}

	const cleanSecret = secret.toUpperCase().trim().replace(/\s/g, '');
	const base32Regex = /^[A-Z2-7]+=*$/;

	if (!base32Regex.test(cleanSecret)) {
		return {
			valid: false,
			error: '金鑰格式無效，只能包含字母A-Z和數字2-7（例如：JBSWY3DPEHPK3PXP）',
		};
	}

	// 計算解碼後的位元組長度 (Base32每8個字元編碼5個位元組)
	const paddingCount = (cleanSecret.match(/=/g) || []).length;
	const encodedLength = cleanSecret.length - paddingCount;
	const byteLength = Math.floor((encodedLength * 5) / 8);
	const bitLength = byteLength * 8;

	if (cleanSecret.length < 8) {
		return {
			valid: false,
			error: `金鑰長度過短（${cleanSecret.length}字元），至少需要8字元以確保基本安全性`,
		};
	}

	if (bitLength < 80) {
		return {
			valid: true,
			warning: `金鑰強度較弱（${bitLength}位），建議使用至少128位（21字元）的金鑰以提高安全性`,
		};
	}

	if (bitLength >= 128) {
		return { valid: true }; // 強金鑰，無警告
	}

	return {
		valid: true,
		warning: `金鑰強度一般（${bitLength}位），推薦使用128位以上的金鑰`,
	};
}

/**
 * 驗證金鑰資料的完整性
 * @param {Object} secretData - 金鑰資料物件
 * @returns {Object} 驗證結果 {valid: boolean, error?: string}
 */
export function validateSecretData(secretData) {
	const { name, secret } = secretData;

	if (!name || !name.trim()) {
		return { valid: false, error: '服務名稱不能為空，請輸入服務提供商名稱（如：GitHub、Google、Microsoft等）' };
	}

	if (name.trim().length > 50) {
		return { valid: false, error: `服務名稱"${name.trim()}"過長，最多支援50個字元` };
	}

	if (!secret || !secret.trim()) {
		return { valid: false, error: '金鑰不能為空，請輸入2FA應用提供的Base32格式金鑰' };
	}

	const secretValidation = validateBase32(secret);
	if (!secretValidation.valid) {
		return { valid: false, error: `金鑰驗證失敗：${secretValidation.error}` };
	}

	// 如果有安全警告，也包含在返回結果中
	if (secretValidation.warning) {
		return {
			valid: true,
			warning: `金鑰安全提醒：${secretValidation.warning}`,
		};
	}

	return { valid: true };
}

/**
 * 驗證OTP引數的有效性
 * @param {Object} params - OTP引數
 * @param {string} params.type - OTP類型 (TOTP/HOTP)
 * @param {number} params.digits - 驗證碼位數
 * @param {number} params.period - TOTP週期（秒）
 * @param {string} params.algorithm - 雜湊演算法 (SHA1/SHA256/SHA512)
 * @param {number} params.counter - HOTP計數器值
 * @returns {Object} 驗證結果 {valid: boolean, error?: string}
 */
export function validateOTPParams({ type = 'TOTP', digits = 6, period = 30, algorithm = 'SHA1', counter = 0 }) {
	// 驗證OTP類型
	const validTypes = ['TOTP', 'HOTP'];
	const normalizedType = type.toUpperCase();

	if (!validTypes.includes(normalizedType)) {
		return {
			valid: false,
			error: `不支援的OTP類型"${type}"，請選擇以下類型之一：TOTP（時間基準）或HOTP（計數器基準）`,
		};
	}

	// 驗證驗證碼位數
	if (![6, 8].includes(digits)) {
		return {
			valid: false,
			error: `驗證碼位數設定為${digits}位無效，僅支援6位或8位數字驗證碼`,
		};
	}

	// 驗證TOTP週期
	if (normalizedType === 'TOTP' && ![30, 60, 120].includes(period)) {
		return {
			valid: false,
			error: `TOTP重新整理週期設定為${period}秒無效，僅支援30秒、60秒或120秒`,
		};
	}

	// 驗證雜湊演算法
	const validAlgorithms = ['SHA1', 'SHA256', 'SHA512'];
	const normalizedAlgorithm = algorithm.toUpperCase();

	if (!validAlgorithms.includes(normalizedAlgorithm)) {
		return {
			valid: false,
			error: `雜湊演算法"${algorithm}"不受支援，請選擇SHA1、SHA256或SHA512演算法`,
		};
	}

	// 驗證HOTP計數器
	if (normalizedType === 'HOTP' && (counter < 0 || !Number.isInteger(counter))) {
		return {
			valid: false,
			error: `HOTP計數器值"${counter}"無效，必須是大於或等於0的整數（如：0, 1, 2...）`,
		};
	}

	return { valid: true };
}

/**
 * 建立標準化的金鑰物件
 * @param {Object} data - 金鑰資料
 * @param {string} data.name - 服務名稱
 * @param {string} data.service - 帳戶名稱（可選）
 * @param {string} data.secret - Base32金鑰
 * @param {string} data.type - OTP類型
 * @param {number} data.digits - 驗證碼位數
 * @param {number} data.period - TOTP週期
 * @param {string} data.algorithm - 雜湊演算法
 * @param {number} data.counter - HOTP計數器
 * @param {string} existingId - 現有ID（用於更新）
 * @returns {Object} 標準化的金鑰物件
 */
export function createSecretObject(
	{ name, service, secret, type = 'TOTP', digits = 6, period = 30, algorithm = 'SHA1', counter = 0 },
	existingId = null,
) {
	const normalizedType = type.toUpperCase();

	const secretObject = {
		id: existingId || crypto.randomUUID(),
		name: name.trim(),
		account: service ? service.trim() : '',
		secret: secret.toUpperCase().trim(),
		type: normalizedType,
		digits: parseInt(digits),
		period: parseInt(period),
		algorithm: algorithm.toUpperCase(),
		counter: normalizedType === 'HOTP' ? parseInt(counter) : undefined,
	};

	return secretObject;
}

/**
 * 按服務名稱排序金鑰列表
 * @param {Array} secrets - 金鑰陣列
 * @returns {Array} 排序後的金鑰陣列
 */
export function sortSecretsByName(secrets) {
	return secrets.sort((a, b) => a.name.toLowerCase().localeCompare(b.name.toLowerCase()));
}

/**
 * 檢查金鑰是否重複
 * 只有當服務名+帳戶名+金鑰都相同時才視為重複
 * @param {Array} secrets - 金鑰陣列
 * @param {string} name - 服務名稱
 * @param {string} account - 帳戶名稱
 * @param {string} secret - 金鑰
 * @param {number} excludeIndex - 要排除的索引（用於更新時排除自己）
 * @returns {boolean} 是否存在重複
 */
export function checkDuplicateSecret(secrets, name, account, secret = '', excludeIndex = -1) {
	// 規範化金鑰用於比較（移除空格，轉大寫）
	const normalizedSecret = secret.replace(/\s+/g, '').toUpperCase();

	return secrets.some((s, index) => {
		if (index === excludeIndex) {
			return false;
		}
		const existingSecret = (s.secret || '').replace(/\s+/g, '').toUpperCase();
		// 只有名稱、帳戶、金鑰都相同時才視為重複
		return s.name === name && s.account === account && existingSecret === normalizedSecret;
	});
}
