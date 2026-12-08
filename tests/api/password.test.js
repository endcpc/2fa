/**
 * Change Password API 單元測試
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { handleChangePassword } from '../../src/api/password.js';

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
			try {
				return JSON.parse(value);
			} catch {
				return value;
			}
		}
		return typeof value === 'object' ? JSON.stringify(value) : value;
	}

	async put(key, value, options) {
		this.store.set(key, value);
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
	return {
		SECRETS_KV: kv,
		LOG_LEVEL: 'ERROR',
	};
}

function createMockRequest(body = {}) {
	return {
		method: 'POST',
		url: 'https://example.com/api/change-password',
		headers: new Headers({
			'Content-Type': 'application/json',
			'CF-Connecting-IP': '203.0.113.1',
		}),
		json: async () => body,
	};
}

/**
 * 使用 PBKDF2 加密密碼（測試輔助函式，與 auth.js 中的邏輯一致）
 */
async function hashPasswordForTest(password) {
	const salt = crypto.getRandomValues(new Uint8Array(16));
	const encoder = new TextEncoder();
	const passwordBuffer = encoder.encode(password);
	const keyMaterial = await crypto.subtle.importKey('raw', passwordBuffer, { name: 'PBKDF2' }, false, ['deriveBits']);

	const hashBuffer = await crypto.subtle.deriveBits(
		{
			name: 'PBKDF2',
			salt: salt,
			iterations: 100000,
			hash: 'SHA-256',
		},
		keyMaterial,
		256,
	);

	const saltB64 = btoa(String.fromCharCode(...salt));
	const hashB64 = btoa(String.fromCharCode(...new Uint8Array(hashBuffer)));
	return `${saltB64}$${hashB64}`;
}

describe('Change Password API', () => {
	let env;

	beforeEach(() => {
		env = createMockEnv();
		vi.clearAllMocks();
	});

	it('應該成功修改密碼', async () => {
		const currentPassword = 'OldPass123!';
		const newPassword = 'NewPass456@';

		// 設定當前密碼雜湊
		const storedHash = await hashPasswordForTest(currentPassword);
		await env.SECRETS_KV.put('user_password', storedHash);

		const request = createMockRequest({
			currentPassword,
			newPassword,
			confirmPassword: newPassword,
		});

		const response = await handleChangePassword(request, env);
		const data = await response.json();

		expect(response.status).toBe(200);
		expect(data.success).toBe(true);
		expect(data.message).toContain('密碼修改成功');

		// 驗證密碼已更新（新雜湊不同於舊雜湊）
		const newHash = await env.SECRETS_KV.get('user_password');
		expect(newHash).not.toBe(storedHash);
	});

	it('當前密碼錯誤時應該返回 401', async () => {
		const storedHash = await hashPasswordForTest('CorrectPass123!');
		await env.SECRETS_KV.put('user_password', storedHash);

		const request = createMockRequest({
			currentPassword: 'WrongPass123!',
			newPassword: 'NewPass456@',
			confirmPassword: 'NewPass456@',
		});

		const response = await handleChangePassword(request, env);

		expect(response.status).toBe(401);
		const data = await response.json();
		expect(data.message).toContain('密碼錯誤');
	});

	it('新密碼不一致時應該返回 400', async () => {
		const storedHash = await hashPasswordForTest('OldPass123!');
		await env.SECRETS_KV.put('user_password', storedHash);

		const request = createMockRequest({
			currentPassword: 'OldPass123!',
			newPassword: 'NewPass456@',
			confirmPassword: 'DifferentPass789!',
		});

		const response = await handleChangePassword(request, env);

		expect(response.status).toBe(400);
		const data = await response.json();
		expect(data.message).toContain('不一致');
	});

	it('缺少引數時應該返回 400', async () => {
		const request = createMockRequest({
			currentPassword: 'OldPass123!',
			// missing newPassword and confirmPassword
		});

		const response = await handleChangePassword(request, env);

		expect(response.status).toBe(400);
		const data = await response.json();
		expect(data.message).toContain('請提供');
	});

	it('新密碼強度不夠時應該返回 400', async () => {
		const currentPassword = 'OldPass123!';
		const storedHash = await hashPasswordForTest(currentPassword);
		await env.SECRETS_KV.put('user_password', storedHash);

		const request = createMockRequest({
			currentPassword,
			newPassword: 'weakpass',
			confirmPassword: 'weakpass',
		});

		const response = await handleChangePassword(request, env);

		expect(response.status).toBe(400);
	});

	it('新密碼缺少大寫字母時應該返回 400', async () => {
		const currentPassword = 'OldPass123!';
		const storedHash = await hashPasswordForTest(currentPassword);
		await env.SECRETS_KV.put('user_password', storedHash);

		const request = createMockRequest({
			currentPassword,
			newPassword: 'nouppcase123!',
			confirmPassword: 'nouppcase123!',
		});

		const response = await handleChangePassword(request, env);

		expect(response.status).toBe(400);
		const data = await response.json();
		expect(data.message).toContain('大寫字母');
	});

	it('未設定 KV 儲存時應該返回 500', async () => {
		const envNoKV = { LOG_LEVEL: 'ERROR' };

		const request = createMockRequest({
			currentPassword: 'OldPass123!',
			newPassword: 'NewPass456@',
			confirmPassword: 'NewPass456@',
		});

		const response = await handleChangePassword(request, envNoKV);

		expect(response.status).toBe(500);
	});

	it('未設定密碼時應該返回 500', async () => {
		// KV 存在但沒有儲存密碼
		const request = createMockRequest({
			currentPassword: 'OldPass123!',
			newPassword: 'NewPass456@',
			confirmPassword: 'NewPass456@',
		});

		const response = await handleChangePassword(request, env);

		expect(response.status).toBe(500);
		const data = await response.json();
		expect(data.message).toContain('未設定密碼');
	});

	it('應該受到速率限制', async () => {
		const currentPassword = 'OldPass123!';
		const storedHash = await hashPasswordForTest(currentPassword);
		await env.SECRETS_KV.put('user_password', storedHash);

		// 傳送超過限制的請求（sensitive preset: 10/min）
		let rateLimited = false;
		for (let i = 0; i < 12; i++) {
			const request = createMockRequest({
				currentPassword: 'WrongPass' + i + '!A',
				newPassword: 'NewPass456@',
				confirmPassword: 'NewPass456@',
			});

			const response = await handleChangePassword(request, env);
			if (response.status === 429) {
				rateLimited = true;
				break;
			}
		}

		expect(rateLimited).toBe(true);
	});
});
