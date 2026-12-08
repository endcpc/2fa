/**
 * WebDAV 工具模組單元測試
 */

import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';
import {
	pushToAllWebDAV,
	getWebDAVConfigs,
	saveWebDAVConfigs,
	saveWebDAVSingleConfig,
	deleteWebDAVSingleConfig,
	getWebDAVStatus,
	getWebDAVConfig,
	saveWebDAVConfig,
	pushToWebDAV,
	testWebDAVConnection,
} from '../../src/utils/webdav.js';

// --- MockKV ---
class MockKV {
	constructor() {
		this.store = new Map();
	}

	async get(key, type = 'text') {
		const value = this.store.get(key);
		if (value === undefined || value === null) return null;
		if (type === 'json') {
			if (typeof value === 'object') return value;
			return JSON.parse(value);
		}
		return value;
	}

	async put(key, value) {
		this.store.set(key, typeof value === 'object' ? JSON.stringify(value) : value);
	}

	async delete(key) {
		this.store.delete(key);
	}

	clear() {
		this.store.clear();
	}
}

function createMockEnv() {
	const kv = new MockKV();
	const encryptionKey = Buffer.from('12345678901234567890123456789012').toString('base64');
	return {
		SECRETS_KV: kv,
		ENCRYPTION_KEY: encryptionKey,
		LOG_LEVEL: 'ERROR',
	};
}

describe('WebDAV Utils Module (Multi-Destination)', () => {
	let env;

	beforeEach(() => {
		env = createMockEnv();
		vi.clearAllMocks();
	});

	afterEach(() => {
		vi.restoreAllMocks();
	});

	// ==================== getWebDAVConfigs ====================
	describe('getWebDAVConfigs', () => {
		it('未設定時應返回空陣列', async () => {
			const configs = await getWebDAVConfigs(env);
			expect(configs).toEqual([]);
		});

		it('應讀取新格式設定陣列', async () => {
			const testConfigs = [
				{ id: 'uuid-1', name: 'NAS', enabled: true, url: 'https://nas.example.com', username: 'u', password: 'p', path: '/' },
			];
			await env.SECRETS_KV.put('webdav_configs', JSON.stringify(testConfigs));

			const configs = await getWebDAVConfigs(env);
			expect(configs).toEqual(testConfigs);
			expect(configs.length).toBe(1);
		});

		it('應自動遷移舊格式到新格式', async () => {
			const oldConfig = {
				url: 'https://dav.example.com',
				username: 'user',
				password: 'pass',
				path: '/backup',
			};
			await env.SECRETS_KV.put('webdav_config', JSON.stringify(oldConfig));
			await env.SECRETS_KV.put(
				'webdav_last_success',
				JSON.stringify({ backupKey: 'test.json', timestamp: '2026-01-01T00:00:00Z' }),
			);

			const configs = await getWebDAVConfigs(env);

			expect(configs.length).toBe(1);
			expect(configs[0].url).toBe('https://dav.example.com');
			expect(configs[0].name).toBe('WebDAV');
			expect(configs[0].enabled).toBe(true);
			expect(configs[0].id).toBeTruthy();

			// 舊 key 應被刪除
			expect(await env.SECRETS_KV.get('webdav_config')).toBeNull();
			expect(await env.SECRETS_KV.get('webdav_last_success')).toBeNull();

			// 新格式應已儲存
			const saved = await env.SECRETS_KV.get('webdav_configs');
			expect(saved).toBeTruthy();

			// 狀態應遷移到新 key
			const status = await env.SECRETS_KV.get(`webdav_status_${configs[0].id}`, 'json');
			expect(status.lastSuccess.backupKey).toBe('test.json');
		});

		it('KV 讀取失敗時應丟擲錯誤', async () => {
			env.SECRETS_KV.get = vi.fn().mockRejectedValue(new Error('KV error'));

			await expect(getWebDAVConfigs(env)).rejects.toThrow('KV error');
		});
	});

	// ==================== saveWebDAVSingleConfig ====================
	describe('saveWebDAVSingleConfig', () => {
		it('應成功新增設定', async () => {
			const config = {
				name: 'TestNAS',
				url: 'https://dav.example.com',
				username: 'user',
				password: 'pass',
				path: '/',
			};

			const result = await saveWebDAVSingleConfig(env, config);

			expect(result.success).toBe(true);
			expect(result.id).toBeTruthy();

			const configs = await getWebDAVConfigs(env);
			expect(configs.length).toBe(1);
			expect(configs[0].name).toBe('TestNAS');
			expect(configs[0].enabled).toBe(true);
			expect(configs[0].createdAt).toBeTruthy();
		});

		it('應成功更新已有設定', async () => {
			// 先新增
			const result1 = await saveWebDAVSingleConfig(env, {
				name: 'NAS1',
				url: 'https://dav.example.com',
				username: 'user',
				password: 'pass',
				path: '/',
			});

			// 更新
			const result2 = await saveWebDAVSingleConfig(env, {
				id: result1.id,
				name: 'NAS1-Updated',
				url: 'https://dav2.example.com',
				username: 'user2',
				password: 'pass2',
				path: '/new',
			});

			expect(result2.success).toBe(true);

			const configs = await getWebDAVConfigs(env);
			expect(configs.length).toBe(1);
			expect(configs[0].name).toBe('NAS1-Updated');
			expect(configs[0].url).toBe('https://dav2.example.com');
		});

		it('更新不存在的 id 時應返回錯誤', async () => {
			const result = await saveWebDAVSingleConfig(env, {
				id: 'non-existent',
				name: 'Test',
				url: 'https://dav.example.com',
				username: 'u',
				password: 'p',
				path: '/',
			});

			expect(result.success).toBe(false);
		});
	});

	// ==================== deleteWebDAVSingleConfig ====================
	describe('deleteWebDAVSingleConfig', () => {
		it('應成功刪除設定和狀態', async () => {
			const result = await saveWebDAVSingleConfig(env, {
				name: 'ToDelete',
				url: 'https://dav.example.com',
				username: 'u',
				password: 'p',
				path: '/',
			});

			await env.SECRETS_KV.put(`webdav_status_${result.id}`, JSON.stringify({ lastSuccess: {} }));

			const deleteResult = await deleteWebDAVSingleConfig(env, result.id);
			expect(deleteResult.success).toBe(true);

			const configs = await getWebDAVConfigs(env);
			expect(configs.length).toBe(0);

			const status = await env.SECRETS_KV.get(`webdav_status_${result.id}`);
			expect(status).toBeNull();
		});

		it('刪除不存在的 id 應返回錯誤', async () => {
			const result = await deleteWebDAVSingleConfig(env, 'non-existent');
			expect(result.success).toBe(false);
		});
	});

	// ==================== pushToAllWebDAV ====================
	describe('pushToAllWebDAV', () => {
		it('無設定時應返回 null', async () => {
			const result = await pushToAllWebDAV('backup_test.json', '{}', env);
			expect(result).toBeNull();
		});

		it('所有目標停用時應返回 null', async () => {
			await saveWebDAVSingleConfig(env, {
				name: 'Disabled',
				url: 'https://dav.example.com',
				username: 'u',
				password: 'p',
				path: '/',
			});
			// 取得設定然後停用
			const configs = await getWebDAVConfigs(env);
			configs[0].enabled = false;
			await saveWebDAVConfigs(env, configs);

			const result = await pushToAllWebDAV('backup_test.json', '{}', env);
			expect(result).toBeNull();
		});

		it('應並行推送到多個啟用的目標', async () => {
			await saveWebDAVSingleConfig(env, {
				name: 'NAS1',
				url: 'https://dav1.example.com',
				username: 'u1',
				password: 'p1',
				path: '/',
			});
			await saveWebDAVSingleConfig(env, {
				name: 'NAS2',
				url: 'https://dav2.example.com',
				username: 'u2',
				password: 'p2',
				path: '/',
			});

			const originalFetch = globalThis.fetch;
			globalThis.fetch = vi.fn().mockResolvedValue({
				ok: true,
				status: 201,
				statusText: 'Created',
			});

			try {
				const result = await pushToAllWebDAV('backup_test.json', '{}', env);

				expect(result).toBeTruthy();
				expect(result.successCount).toBe(2);
				expect(result.failCount).toBe(0);
				expect(result.results.length).toBe(2);
			} finally {
				globalThis.fetch = originalFetch;
			}
		});

		it('單目標推送成功時應記錄狀態', async () => {
			const addResult = await saveWebDAVSingleConfig(env, {
				name: 'NAS1',
				url: 'https://dav.example.com',
				username: 'u',
				password: 'p',
				path: '/backup',
			});

			const originalFetch = globalThis.fetch;
			globalThis.fetch = vi.fn().mockResolvedValue({
				ok: true,
				status: 201,
				statusText: 'Created',
			});

			try {
				const result = await pushToAllWebDAV('backup_test.json', '{}', env);

				expect(result.successCount).toBe(1);

				// 驗證狀態記錄
				const status = await getWebDAVStatus(env, addResult.id);
				expect(status.lastSuccess).toBeTruthy();
				expect(status.lastSuccess.backupKey).toBe('backup_test.json');
				expect(status.lastError).toBeNull();

				// 驗證 fetch URL
				const fetchCall = globalThis.fetch.mock.calls[0];
				expect(fetchCall[0]).toBe('https://dav.example.com/backup/backup_test.json');
			} finally {
				globalThis.fetch = originalFetch;
			}
		});

		it('應根據備份格式和加密狀態設定上傳 MIME', async () => {
			await saveWebDAVSingleConfig(env, {
				name: 'NAS1',
				url: 'https://dav.example.com',
				username: 'u',
				password: 'p',
				path: '/backup',
			});

			const originalFetch = globalThis.fetch;
			globalThis.fetch = vi.fn().mockResolvedValue({
				ok: true,
				status: 201,
				statusText: 'Created',
			});

			try {
				await pushToAllWebDAV('backup_test.csv', 'service,secret', env);
				await pushToAllWebDAV('backup_test.html', 'v1:encrypted-backup', env);

				expect(globalThis.fetch.mock.calls[0][1].headers['Content-Type']).toBe('text/csv;charset=utf-8');
				expect(globalThis.fetch.mock.calls[1][1].headers['Content-Type']).toBe('application/octet-stream');
			} finally {
				globalThis.fetch = originalFetch;
			}
		});

		it('單目標推送失敗時應記錄錯誤狀態', async () => {
			const addResult = await saveWebDAVSingleConfig(env, {
				name: 'NAS1',
				url: 'https://dav.example.com',
				username: 'u',
				password: 'p',
				path: '/',
			});

			const originalFetch = globalThis.fetch;
			globalThis.fetch = vi.fn().mockResolvedValue({
				ok: false,
				status: 403,
				statusText: 'Forbidden',
			});

			try {
				const result = await pushToAllWebDAV('backup_test.json', '{}', env);

				expect(result.successCount).toBe(0);
				expect(result.failCount).toBe(1);

				const status = await getWebDAVStatus(env, addResult.id);
				expect(status.lastError).toBeTruthy();
				expect(status.lastError.error).toContain('403');
			} finally {
				globalThis.fetch = originalFetch;
			}
		});
	});

	// ==================== 相容性匯出 ====================
	describe('Backward Compatibility', () => {
		it('getWebDAVConfig 應返回第一個設定', async () => {
			await saveWebDAVSingleConfig(env, {
				name: 'NAS',
				url: 'https://dav.example.com',
				username: 'user',
				password: 'pass',
				path: '/',
			});

			const config = await getWebDAVConfig(env);
			expect(config).toBeTruthy();
			expect(config.url).toBe('https://dav.example.com');
		});

		it('getWebDAVConfig 無設定時應返回 null', async () => {
			const config = await getWebDAVConfig(env);
			expect(config).toBeNull();
		});

		it('saveWebDAVConfig 應等價於 saveWebDAVSingleConfig', async () => {
			const result = await saveWebDAVConfig(env, {
				name: 'NAS',
				url: 'https://dav.example.com',
				username: 'user',
				password: 'pass',
				path: '/',
			});

			expect(result.success).toBe(true);
			expect(result.id).toBeTruthy();
		});
	});

	// ==================== testWebDAVConnection ====================
	describe('testWebDAVConnection', () => {
		const testConfig = {
			url: 'https://dav.example.com',
			username: 'user',
			password: 'pass',
			path: '/',
		};

		afterEach(() => {
			vi.restoreAllMocks();
		});

		it('PROPFIND 成功（207）應返回連線成功', async () => {
			const originalFetch = globalThis.fetch;
			globalThis.fetch = vi.fn().mockResolvedValue({
				ok: true,
				status: 207,
				statusText: 'Multi-Status',
			});

			try {
				const result = await testWebDAVConnection(testConfig);
				expect(result.success).toBe(true);
				expect(result.method).toBe('PROPFIND');
			} finally {
				globalThis.fetch = originalFetch;
			}
		});

		it('PROPFIND 返回 405 應回退 HEAD', async () => {
			const originalFetch = globalThis.fetch;
			let callCount = 0;
			globalThis.fetch = vi.fn().mockImplementation(() => {
				callCount++;
				if (callCount <= 2) {
					return Promise.resolve({ ok: false, status: 405, statusText: 'Method Not Allowed' });
				}
				return Promise.resolve({ ok: true, status: 200, statusText: 'OK' });
			});

			try {
				const result = await testWebDAVConnection(testConfig);
				expect(result.success).toBe(true);
				expect(result.method).toBe('HEAD');
			} finally {
				globalThis.fetch = originalFetch;
			}
		});

		it('認證失敗（401）應返回錯誤', async () => {
			const originalFetch = globalThis.fetch;
			globalThis.fetch = vi.fn().mockResolvedValue({
				ok: false,
				status: 401,
				statusText: 'Unauthorized',
			});

			try {
				const result = await testWebDAVConnection(testConfig);
				expect(result.success).toBe(false);
				expect(result.message).toContain('認證失敗');
			} finally {
				globalThis.fetch = originalFetch;
			}
		});

		it('超時應返回超時錯誤', async () => {
			const originalFetch = globalThis.fetch;
			const abortError = new Error('The operation was aborted');
			abortError.name = 'AbortError';
			globalThis.fetch = vi.fn().mockRejectedValue(abortError);

			try {
				const result = await testWebDAVConnection(testConfig);
				expect(result.success).toBe(false);
				expect(result.message).toContain('超時');
			} finally {
				globalThis.fetch = originalFetch;
			}
		});
	});
});
