/**
 * 驗證工具模組
 * 提供各種驗證功能和請求驗證中介軟體
 */

import { createErrorResponse } from './response.js';
import { LIMITS } from './constants.js';
import { normalizeGenerationParts } from '../api/secrets/counter-state.js';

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
		if (!data || typeof data !== 'object' || Array.isArray(data)) {
			return {
				valid: false,
				errors: ['请求体必须是 JSON 对象'],
				data: {},
			};
		}

		const errors = [];
		const validated = {};

		for (const [field, rules] of Object.entries(this.definition)) {
			const value = Object.hasOwn(data, field) ? data[field] : undefined;

			// 處理必填欄位
			if (rules.required && (value === undefined || value === null || value === '')) {
				errors.push(rules.message || `字段 "${field}" 是必填项`);
				continue;
			}

			// 可選欄位且未提供值，使用預設值
			if (!rules.required && (value === undefined || value === null)) {
				if (rules.default !== undefined) {
					validated[field] = typeof rules.default === 'function' ? rules.default(data) : rules.default;
				}
				continue;
			}

			// 型別驗證
			if (rules.type && value !== undefined && value !== null) {
				const typeValid = this._validateType(value, rules.type);
				if (!typeValid) {
					errors.push(`字段 "${field}" 类型错误，期望 ${rules.type}`);
					continue;
				}
			}

			// 自定義驗證函式
			if (rules.validator) {
				const result = rules.validator(value, data);
				if (result !== true) {
					errors.push(typeof result === 'string' ? result : `字段 "${field}" 验证失败`);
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
 * @param {Schema|Object} schema - 驗證規則（Schema實例或定義物件）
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
				return createErrorResponse('请求验证失败', result.errors.join('; '), 400, request);
			}

			// 返回驗證後的資料
			return result.data;
		} catch (error) {
			if (error.name === 'SyntaxError') {
				return createErrorResponse('请求格式错误', '无效的JSON格式', 400, request);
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
		message: '服务名称不能为空',
		transform: (v) => v.trim(),
		validator: (v) => {
			if (!v.trim()) {
				return '服务名称不能为空';
			}
			if (v.trim().length > 50) {
				return `服务名称过长，最多支持50个字符（当前：${v.trim().length}）`;
			}
			return true;
		},
	},
	secret: {
		required: true,
		type: 'string',
		message: '密钥不能为空',
		transform: (v) => v.toUpperCase().trim().replace(/\s/g, ''),
		validator: (v) => {
			const validation = validateBase32(v);
			if (!validation.valid) {
				return `密钥验证失败：${validation.error}`;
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
		validator: (v) => ['TOTP', 'HOTP', 'STEAM'].includes(v.toUpperCase()) || '不支持的OTP类型，仅支持TOTP、HOTP或STEAM',
	},
	digits: {
		required: false,
		type: 'number',
		// Steam Guard 固定 5 位字元，其餘型別預設 6 位
		default: (data) => (String(data?.type || 'TOTP').toUpperCase() === 'STEAM' ? 5 : 6),
		transform: (v) => parseInt(v, 10),
		validator: (v, data) => {
			const type = String(data?.type || 'TOTP').toUpperCase();
			const digits = parseInt(v, 10);
			if (type === 'STEAM') {
				return digits === 5 || 'Steam 验证码固定为5位字符';
			}
			return [6, 8].includes(digits) || '验证码位数仅支持6位或8位';
		},
	},
	period: {
		required: false,
		type: 'number',
		default: 30,
		transform: (v) => parseInt(v, 10),
		validator: (v, data) => {
			const type = String(data?.type || 'TOTP').toUpperCase();
			const period = parseInt(v, 10);
			if (type === 'STEAM') {
				return period === 30 || 'Steam 验证码的刷新周期固定为30秒';
			}
			return [30, 60, 120].includes(period) || 'TOTP周期仅支持30、60或120秒';
		},
	},
	algorithm: {
		required: false,
		type: 'string',
		default: 'SHA1',
		transform: (v) => v.toUpperCase(),
		validator: (v, data) => {
			const type = String(data?.type || 'TOTP').toUpperCase();
			const algorithm = v.toUpperCase();
			if (type === 'STEAM') {
				return algorithm === 'SHA1' || 'Steam 验证码固定使用SHA1算法';
			}
			return ['SHA1', 'SHA256', 'SHA512'].includes(algorithm) || '哈希算法仅支持SHA1、SHA256或SHA512';
		},
	},
	counter: {
		required: false,
		type: 'number',
		default: 0,
		validator: (v) => (v >= 0 && Number.isSafeInteger(v)) || 'HOTP计数器必须是非负安全整数',
	},
});

/**
 * HOTP counter advance request validation rules.
 */
export const advanceHOTPCounterSchema = new Schema({
	expectedNamespace: {
		required: false,
		type: 'string',
		default: null,
		validator: (v) => v.length > 0 || 'expectedNamespace必须是非空字符串',
	},
	expectedCounter: {
		required: true,
		type: 'number',
		validator: (v) => (v >= 0 && Number.isSafeInteger(v)) || 'expectedCounter必须是非负安全整数',
	},
	expectedSecret: {
		required: true,
		type: 'string',
		transform: (v) => v.toUpperCase().trim(),
		validator: (v) => validateBase32(v).valid || 'expectedSecret不是有效的Base32密钥',
	},
	expectedDigits: {
		required: true,
		type: 'number',
		validator: (v) => [6, 8].includes(v) || 'expectedDigits仅支持6位或8位',
	},
	expectedAlgorithm: {
		required: true,
		type: 'string',
		transform: (v) => v.toUpperCase(),
		validator: (v) => ['SHA1', 'SHA256', 'SHA512'].includes(v.toUpperCase()) || 'expectedAlgorithm仅支持SHA1、SHA256或SHA512',
	},
});

const isOmittedField = (value) => value === undefined || value === null;

/**
 * Read a stored value the way the web UI does. Type and algorithm ignore letter case, and the
 * algorithm also ignores the hyphen ("SHA-256"). Numbers may be stored as digit strings. A
 * missing, empty or zero digit count or period means "not set".
 * @returns {*} the value to use, or undefined when the stored record does not set the field
 */
function readStoredSecretField(field, value) {
	if (isOmittedField(value)) {
		return undefined;
	}
	if ((field === 'type' || field === 'algorithm') && typeof value === 'string') {
		const upper = value.trim().toUpperCase();
		return field === 'algorithm' ? upper.replace('-', '') : upper;
	}
	if (field === 'digits' || field === 'period' || field === 'counter') {
		const number = typeof value === 'string' && /^\d+$/.test(value.trim()) ? Number(value.trim()) : value;
		return field !== 'counter' && (number === 0 || number === '') ? undefined : number;
	}
	return value;
}

/**
 * PUT is a partial update: an omitted (or null) optional field keeps the value stored in the
 * record, and the merged record is then validated as a whole. Omitting a field is therefore the
 * same as sending its stored value. A field the record does not set gets the add default.
 *
 * - account, type, digits and algorithm always keep the stored value.
 * - period and counter keep it only while the type stays the same, because they belong to one
 *   type: when the type changes, the add defaults apply (period 30, counter 0).
 *   - TOTP keeps its period (a period that cannot be kept fails validation) but not the counter,
 *     which TOTP records do not save.
 *   - HOTP keeps its counter while the secret, digits and algorithm stay the same (otherwise an omitted
 *     counter restarts at 0), and its period when that is a safe integer; otherwise the unused
 *     period falls back to 30.
 */
function mergeStoredSecretFields(data, existingSecret) {
	if (!data || typeof data !== 'object' || Array.isArray(data) || !existingSecret) {
		return data;
	}

	const merged = { ...data };
	const keep = (field, accept = () => true) => {
		const stored = readStoredSecretField(field, existingSecret[field]);
		if (isOmittedField(merged[field]) && stored !== undefined && accept(stored)) {
			merged[field] = stored;
		}
	};
	['account', 'type'].forEach((field) => keep(field));

	const storedType = String(existingSecret.type || 'TOTP').toUpperCase();
	const requestedType = typeof merged.type === 'string' ? merged.type.toUpperCase() : isOmittedField(merged.type) ? 'TOTP' : null;
	// STEAM 固定 5 位、30 秒、SHA1，與 TOTP/HOTP 互相切換時省略的欄位走新型別預設值，不沿用舊型別不相容的引數
	const crossesSteamBoundary = requestedType !== storedType && (requestedType === 'STEAM' || storedType === 'STEAM');
	if (!crossesSteamBoundary) {
		keep('digits');
		keep('algorithm');
	} else if (requestedType !== 'STEAM') {
		keep('algorithm');
	}
	if (requestedType === storedType && (storedType === 'TOTP' || storedType === 'STEAM')) {
		keep('period');
	}
	if (requestedType === storedType && storedType === 'HOTP') {
		// 省略的計數器只在生成引數（金鑰、位數、演算法）不變時沿用；換了引數就是新的計數序列，從 0 開始
		const sameGeneration = JSON.stringify(normalizeGenerationParts(merged)) === JSON.stringify(normalizeGenerationParts(existingSecret));
		if (sameGeneration) {
			keep('counter');
		} else if (isOmittedField(merged.counter)) {
			merged.counter = 0;
		}
		keep('period', Number.isSafeInteger);
	}

	return merged;
}

class EditSecretSchema extends Schema {
	constructor(definition, existingSecret) {
		super(definition);
		this.existingSecret = existingSecret;
	}

	validate(data) {
		return super.validate(mergeStoredSecretFields(data, this.existingSecret));
	}
}

/**
 * 編輯已有金鑰時的驗證規則：與新增相同，只有兩處不同。
 *
 * 1. 部分更新：省略（或為 null）的可選欄位沿用記錄當前儲存的值，合併後的整條記錄再按下面的規則校驗，
 *    見 mergeStoredSecretFields()。
 * 2. 週期例外：從備份恢復的記錄可能儲存著 30、60、120 以外的週期；型別不變且原樣提交（或省略）該週期時，
 *    視為保留原值，以便修改其他欄位：
 *    - TOTP：現存週期須為正安全整數（週期參與生成驗證碼）；
 *    - HOTP：現存週期為任意安全整數即可（HOTP 不使用週期，舊備份可能存為 0）。
 *    其他週期值（包括把標準週期改成非標準值、同時切換型別）照常校驗。
 *
 * @param {Object} existingSecret - 當前儲存的記錄
 * @returns {Schema}
 */
export function createEditSecretSchema(existingSecret) {
	const periodRules = addSecretSchema.definition.period;
	const storedPeriod = existingSecret?.period;
	const storedType = String(existingSecret?.type || 'TOTP').toUpperCase();
	const storedPeriodIsKeepable =
		Number.isSafeInteger(storedPeriod) && (storedType === 'HOTP' || (storedType === 'TOTP' && storedPeriod > 0));

	return new EditSecretSchema(
		{
			...addSecretSchema.definition,
			period: {
				...periodRules,
				validator: (value, data) => {
					const result = periodRules.validator(value, data);
					if (result === true) {
						return true;
					}
					const requestedType = String(data?.type ?? 'TOTP').toUpperCase();
					const keepsStoredPeriod = storedPeriodIsKeepable && requestedType === storedType && value === storedPeriod;
					return keepsStoredPeriod || result;
				},
			},
		},
		existingSecret,
	);
}

/**
 * 更新金鑰的驗證規則（與新增相同，但需要ID）
 */
export const updateSecretSchema = new Schema({
	id: {
		required: true,
		type: 'string',
		message: '密钥ID不能为空',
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
		message: '请提供密钥数组',
		validator: (v) => {
			if (!Array.isArray(v)) {
				return '密钥数据必须是数组格式';
			}
			if (v.length === 0) {
				return '密钥数组不能为空';
			}
			if (v.length > LIMITS.BULK_IMPORT_CHUNK_SIZE) {
				return `批量导入数量过多（${v.length}个），单次最多支持${LIMITS.BULK_IMPORT_CHUNK_SIZE}个`;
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
		validator: (v) => (Number.isInteger(v) && v >= 1) || 'chunkIndex 必须是大于等于 1 的整数',
	},
	chunkCount: {
		required: false,
		type: 'number',
		validator: (v) => (Number.isInteger(v) && v >= 1) || 'chunkCount 必须是大于等于 1 的整数',
	},
});

/**
 * 備份恢復驗證規則
 */
export const restoreBackupSchema = new Schema({
	backupKey: {
		required: true,
		type: 'string',
		message: '备份键不能为空',
		validator: (v) => {
			if (!/^backup_\d{4}-\d{2}-\d{2}(?:_[\w-]+)?\.(?:json|txt|csv|html)$/.test(v)) {
				return '备份文件名格式不正确，应为 backup_YYYY-MM-DD_HH-MM-SS-mmm-xxxx.(json|txt|csv|html)';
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
 * WebDAV 配置驗證規則
 */
function isDisallowedRemoteHostname(hostname) {
	const rawHost = String(hostname || '')
		.trim()
		.toLowerCase()
		.replace(/^\[|\]$/g, '');
	if (!rawHost) {
		return true;
	}
	// Strip trailing FQDN dots (e.g. "localhost.", "nas.local.") and reject leading/consecutive dots
	const host = rawHost.replace(/\.+$/, '');
	if (!host || host.startsWith('.') || host.includes('..')) {
		return true;
	}
	if (
		host === 'localhost' ||
		host.endsWith('.localhost') ||
		host.endsWith('.local') ||
		host.endsWith('.internal') ||
		host.endsWith('.localdomain') ||
		host.endsWith('.lan') ||
		host.endsWith('.home.arpa')
	) {
		return true;
	}
	// IPv6 literals: only allow global unicast 2000::/3, excluding documentation (2001:db8::/32) and 6to4 (2002::/16)
	if (host.includes(':')) {
		if (!/^[23][0-9a-f]{3}:/.test(host) || host.startsWith('2001:db8:') || host.startsWith('2002:')) {
			return true;
		}
		return false;
	}
	// Single-label non-IPv6 hostnames (e.g. "intranet", "metadata", "redis") are always internal
	if (!host.includes('.')) {
		return true;
	}
	// IPv4 private / loopback / link-local / CGNAT / unspecified / multicast / invalid octets
	const ipv4Match = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
	if (ipv4Match) {
		const octets = [Number(ipv4Match[1]), Number(ipv4Match[2]), Number(ipv4Match[3]), Number(ipv4Match[4])];
		if (octets.some((o) => o > 255)) {
			return true;
		}
		const [a, b] = octets;
		if (
			a === 0 ||
			a === 10 ||
			a === 127 ||
			(a === 100 && b >= 64 && b <= 127) ||
			(a === 169 && b === 254) ||
			(a === 172 && b >= 16 && b <= 31) ||
			(a === 192 && b === 168) ||
			a >= 224
		) {
			return true;
		}
	}
	return false;
}

function validateRemoteHttpsUrl(v) {
	try {
		const u = new URL(v);
		if (u.protocol !== 'https:') {
			return 'URL 必须使用 HTTPS';
		}
		if (u.username || u.password || u.search || u.hash) {
			return 'URL 格式无效';
		}
		if (isDisallowedRemoteHostname(u.hostname)) {
			return 'URL 不能指向本地或内网地址';
		}
		return true;
	} catch {
		return 'URL 格式无效';
	}
}

function hasControlChar(value) {
	for (let i = 0; i < value.length; i += 1) {
		const code = value.charCodeAt(i);
		if (code <= 0x1f || code === 0x7f) {
			return true;
		}
	}
	return false;
}

function hasUnsafePathSegment(pathValue) {
	const raw = String(pathValue || '');
	if (hasControlChar(raw) || raw.includes('\\') || raw.includes('?') || raw.includes('#')) {
		return true;
	}
	return raw
		.trim()
		.split('/')
		.some((seg) => {
			const trimmed = seg.trim();
			return trimmed === '.' || trimmed === '..';
		});
}

export const webdavConfigSchema = new Schema({
	id: { required: false, type: 'string' },
	name: {
		required: true,
		type: 'string',
		message: '目标名称不能为空',
		transform: (v) => v.trim(),
		validator: (v) => {
			if (!v.trim()) {
				return '目标名称不能为空';
			}
			if (v.trim().length > 30) {
				return `目标名称过长，最多支持30个字符（当前：${v.trim().length}）`;
			}
			return true;
		},
	},
	url: {
		required: true,
		type: 'string',
		message: 'WebDAV URL 不能为空',
		validator: validateRemoteHttpsUrl,
		transform: (v) => v.replace(/\/+$/, ''),
	},
	username: { required: true, type: 'string', message: '用户名不能为空' },
	password: { required: false, type: 'string', default: '' },
	path: {
		required: false,
		type: 'string',
		default: '/',
		validator: (v) => {
			if (hasUnsafePathSegment(v)) {
				return '路径不能包含相对路径段或非法字符';
			}
			return true;
		},
		transform: (v) => {
			const p = v.trim().replace(/\/+/g, '/').replace(/\/+$/, '');
			return p.startsWith('/') ? p || '/' : '/' + p;
		},
	},
});

/**
 * S3 配置驗證規則
 */
export const s3ConfigSchema = new Schema({
	id: { required: false, type: 'string' },
	name: {
		required: true,
		type: 'string',
		message: '目标名称不能为空',
		transform: (v) => v.trim(),
		validator: (v) => {
			if (!v.trim()) {
				return '目标名称不能为空';
			}
			if (v.trim().length > 30) {
				return `目标名称过长，最多支持30个字符（当前：${v.trim().length}）`;
			}
			return true;
		},
	},
	endpoint: {
		required: true,
		type: 'string',
		message: 'Endpoint 不能为空',
		validator: validateRemoteHttpsUrl,
		transform: (v) => v.replace(/\/+$/, ''),
	},
	bucket: {
		required: true,
		type: 'string',
		message: 'Bucket 不能为空',
		transform: (v) => v.trim(),
		validator: (v) => {
			const trimmed = v.trim();
			if (!trimmed || trimmed.includes('/') || hasUnsafePathSegment(trimmed)) {
				return 'Bucket 名称格式无效';
			}
			return true;
		},
	},
	region: { required: false, type: 'string', default: 'auto' },
	accessKeyId: { required: true, type: 'string', message: 'Access Key ID 不能为空' },
	secretAccessKey: { required: false, type: 'string', default: '' },
	prefix: {
		required: false,
		type: 'string',
		default: '',
		validator: (v) => {
			if (hasUnsafePathSegment(v)) {
				return '前缀不能包含相对路径段或非法字符';
			}
			return true;
		},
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
 * OAuth 網盤配置驗證規則
 */
export const cloudDriveConfigSchema = new Schema({
	id: { required: false, type: 'string' },
	name: {
		required: true,
		type: 'string',
		message: '目标名称不能为空',
		transform: (v) => v.trim(),
		validator: (v) => {
			if (!v.trim()) {
				return '目标名称不能为空';
			}
			if (v.trim().length > 30) {
				return `目标名称过长，最多支持30个字符（当前：${v.trim().length}）`;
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
				return '备份目录过长，最多支持 200 个字符';
			}

			const segments = finalPath.split('/').filter(Boolean);
			if (segments.some((segment) => segment === '.' || segment === '..')) {
				return '备份目录不能包含 "." 或 ".."';
			}

			return true;
		},
	},
});

/**
 * 僅包含目標 ID 的驗證規則
 */
export const destinationIdSchema = new Schema({
	id: { required: true, type: 'string', message: '目标 ID 不能为空' },
});

/**
 * 目標啟用/停用切換驗證規則
 */
export const toggleDestinationSchema = new Schema({
	id: { required: true, type: 'string', message: '目标 ID 不能为空' },
	enabled: { required: true, type: 'boolean', message: '启用状态不能为空' },
});

// ==================== 原有驗證函式 ====================

/**
 * 驗證Base32金鑰格式和安全性
 * @param {string} secret - Base32編碼的金鑰
 * @returns {Object} 驗證結果 {valid: boolean, error?: string, warning?: string}
 */
export function validateBase32(secret) {
	if (!secret || !secret.trim()) {
		return { valid: false, error: '密钥不能为空' };
	}

	const cleanSecret = secret.toUpperCase().trim().replace(/\s/g, '');
	const base32Regex = /^[A-Z2-7]+=*$/;

	if (!base32Regex.test(cleanSecret)) {
		return {
			valid: false,
			error: '密钥格式无效，只能包含字母A-Z和数字2-7（例如：JBSWY3DPEHPK3PXP）',
		};
	}

	// 計算解碼後的位元組長度 (Base32每8個字元編碼5個位元組)
	const paddingCount = (cleanSecret.match(/=/g) || []).length;
	const encodedLength = cleanSecret.length - paddingCount;
	const byteLength = Math.floor((encodedLength * 5) / 8);
	const bitLength = byteLength * 8;

	if (encodedLength < 8 || byteLength < 1) {
		return {
			valid: false,
			error: `密钥长度过短（${encodedLength}字符），至少需要8字符以确保基本安全性`,
		};
	}

	if (bitLength < 80) {
		return {
			valid: true,
			warning: `密钥强度较弱（${bitLength}位），建议使用至少128位（21字符）的密钥以提高安全性`,
		};
	}

	if (bitLength >= 128) {
		return { valid: true }; // 強金鑰，無警告
	}

	return {
		valid: true,
		warning: `密钥强度一般（${bitLength}位），推荐使用128位以上的密钥`,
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
		return { valid: false, error: '服务名称不能为空，请输入服务提供商名称（如：GitHub、Google、Microsoft等）' };
	}

	if (name.trim().length > 50) {
		return { valid: false, error: `服务名称"${name.trim()}"过长，最多支持50个字符` };
	}

	if (!secret || !secret.trim()) {
		return { valid: false, error: '密钥不能为空，请输入2FA应用提供的Base32格式密钥' };
	}

	const secretValidation = validateBase32(secret);
	if (!secretValidation.valid) {
		return { valid: false, error: `密钥验证失败：${secretValidation.error}` };
	}

	// 如果有安全警告，也包含在返回結果中
	if (secretValidation.warning) {
		return {
			valid: true,
			warning: `密钥安全提醒：${secretValidation.warning}`,
		};
	}

	return { valid: true };
}

/**
 * 驗證OTP引數的有效性
 * @param {Object} params - OTP引數
 * @param {string} params.type - OTP型別 (TOTP/HOTP)
 * @param {number} params.digits - 驗證碼位數
 * @param {number} params.period - TOTP周期（秒）
 * @param {string} params.algorithm - 哈希算法 (SHA1/SHA256/SHA512)
 * @param {number} params.counter - HOTP計數器值
 * @returns {Object} 驗證結果 {valid: boolean, error?: string}
 */
export function validateOTPParams({ type = 'TOTP', digits = 6, period = 30, algorithm = 'SHA1', counter = 0 }) {
	// 驗證OTP型別
	const validTypes = ['TOTP', 'HOTP', 'STEAM'];
	const normalizedType = type.toUpperCase();

	if (!validTypes.includes(normalizedType)) {
		return {
			valid: false,
			error: `不支持的OTP类型"${type}"，请选择以下类型之一：TOTP（时间基准）、HOTP（计数器基准）或STEAM（Steam Guard）`,
		};
	}

	// 驗證驗證碼位數：Steam Guard 固定 5 位字元
	if (normalizedType === 'STEAM') {
		if (digits !== 5) {
			return { valid: false, error: 'Steam 验证码固定为5位字符' };
		}
	} else if (![6, 8].includes(digits)) {
		return {
			valid: false,
			error: `验证码位数设置为${digits}位无效，仅支持6位或8位数字验证码`,
		};
	}

	// 驗證TOTP週期
	if (normalizedType === 'TOTP' && ![30, 60, 120].includes(period)) {
		return {
			valid: false,
			error: `TOTP刷新周期设置为${period}秒无效，仅支持30秒、60秒或120秒`,
		};
	}

	// Steam Guard 固定 30 秒週期
	if (normalizedType === 'STEAM' && period !== 30) {
		return { valid: false, error: 'Steam 验证码的刷新周期固定为30秒' };
	}

	// 驗證雜湊演算法
	const validAlgorithms = ['SHA1', 'SHA256', 'SHA512'];
	const normalizedAlgorithm = algorithm.toUpperCase();

	if (!validAlgorithms.includes(normalizedAlgorithm)) {
		return {
			valid: false,
			error: `哈希算法"${algorithm}"不受支持，请选择SHA1、SHA256或SHA512算法`,
		};
	}

	// Steam Guard 固定使用 SHA1
	if (normalizedType === 'STEAM' && normalizedAlgorithm !== 'SHA1') {
		return { valid: false, error: 'Steam 验证码固定使用SHA1算法' };
	}

	// 驗證HOTP計數器
	if (normalizedType === 'HOTP' && (counter < 0 || !Number.isSafeInteger(counter))) {
		return {
			valid: false,
			error: `HOTP计数器值"${counter}"无效，必须是大于或等于0的安全整数（如：0, 1, 2...）`,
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
 * @param {string} data.type - OTP型別
 * @param {number} data.digits - 驗證碼位數
 * @param {number} data.period - TOTP周期
 * @param {string} data.algorithm - 哈希算法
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
 * 查詢重複的金鑰記錄
 * 只有當服務名+帳戶名+金鑰都相同時才視為重複
 * @param {Array} secrets - 金鑰陣列
 * @param {string} name - 服務名稱
 * @param {string} account - 帳戶名稱
 * @param {string} secret - 金鑰
 * @param {number} excludeIndex - 要排除的索引（用於更新時排除自己）
 * @returns {Object|undefined} 重複的現有記錄；沒有時為 undefined
 */
export function findDuplicateSecret(secrets, name, account, secret = '', excludeIndex = -1) {
	// 規範化金鑰用於比較（移除空格，轉大寫）
	const normalizedSecret = secret.replace(/\s+/g, '').toUpperCase();

	return secrets.find((s, index) => {
		if (index === excludeIndex) {
			return false;
		}
		const existingSecret = (s.secret || '').replace(/\s+/g, '').toUpperCase();
		// 只有名稱、帳戶、金鑰都相同時才視為重複
		return s.name === name && s.account === account && existingSecret === normalizedSecret;
	});
}

/**
 * 檢查金鑰是否重複，規則見 findDuplicateSecret()
 * @returns {boolean} 是否存在重複
 */
export function checkDuplicateSecret(secrets, name, account, secret = '', excludeIndex = -1) {
	return findDuplicateSecret(secrets, name, account, secret, excludeIndex) !== undefined;
}

/**
 * Whether a stored record generates the same codes as a validated add request: type, digits
 * and algorithm match, and for TOTP also the period. The HOTP counter is not compared.
 * Stored values are read like the web UI reads them: a missing, empty or zero value means the
 * default, and an unusable value (e.g. digits "abc") never matches.
 * @param {Object} existing - stored record
 * @param {Object} requested - request data validated by addSecretSchema
 * @returns {boolean}
 */
export function hasSameOtpParameters(existing, requested) {
	const type = String(existing?.type || 'TOTP').toUpperCase();
	const digits = Number(existing?.digits || (type === 'STEAM' ? 5 : 6));
	const algorithm = String(existing?.algorithm || 'SHA1')
		.toUpperCase()
		.replace('-', '');
	const sameParameters = type === requested.type && digits === requested.digits && algorithm === requested.algorithm;

	return sameParameters && (type === 'HOTP' || Number(existing?.period || 30) === requested.period);
}
