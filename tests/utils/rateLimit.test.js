/**
 * Rate Limiting 功能測試
 * 測試固定視窗計數器演算法、客戶端識別、回應生成
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  checkRateLimit,
  resetRateLimit,
  getRateLimitInfo,
  createRateLimitResponse,
  getClientIdentifier,
  RATE_LIMIT_PRESETS,
  withRateLimit
} from '../../src/utils/rateLimit.js';

describe('Rate Limiting Utils', () => {

  // 模擬 KV 儲存
  class MockKV {
    constructor() {
      this.store = new Map();
    }

    async get(key, type = 'text') {
      const value = this.store.get(key);
      if (!value) return null;

      if (type === 'json') {
        return JSON.parse(value);
      }
      return value;
    }

    async put(key, value, options = {}) {
      this.store.set(key, value);

      // 模擬 TTL 過期
      if (options.expirationTtl) {
        setTimeout(() => {
          this.store.delete(key);
        }, options.expirationTtl * 1000);
      }
    }

    async delete(key) {
      this.store.delete(key);
    }

    clear() {
      this.store.clear();
    }
  }

  // 模擬環境
  function createMockEnv() {
    return {
      SECRETS_KV: new MockKV(),
      LOG_LEVEL: 'ERROR'
    };
  }

  // 建立模擬請求
  function createMockRequest(headers = {}) {
    return {
      headers: new Headers(headers)
    };
  }

  describe('checkRateLimit', () => {
    it('首次請求應該允許', async () => {
      const env = createMockEnv();
      const result = await checkRateLimit('test-client', env, {
        maxAttempts: 5,
        windowSeconds: 60
      });

      expect(result.allowed).toBe(true);
      expect(result.remaining).toBe(4); // 5 - 1
      expect(result.limit).toBe(5);
      expect(result.resetAt).toBeGreaterThan(Date.now());
    });

    it('應該正確計數多次請求', async () => {
      const env = createMockEnv();
      const key = 'test-client';
      const config = { maxAttempts: 5, windowSeconds: 60 };

      // 第 1 次請求
      let result = await checkRateLimit(key, env, config);
      expect(result.allowed).toBe(true);
      expect(result.remaining).toBe(4);

      // 第 2 次請求
      result = await checkRateLimit(key, env, config);
      expect(result.allowed).toBe(true);
      expect(result.remaining).toBe(3);

      // 第 3 次請求
      result = await checkRateLimit(key, env, config);
      expect(result.allowed).toBe(true);
      expect(result.remaining).toBe(2);
    });

    it('超過限制後應該拒絕請求', async () => {
      const env = createMockEnv();
      const key = 'test-client';
      const config = { maxAttempts: 3, windowSeconds: 60 };

      // 傳送 3 次請求（達到限制）
      await checkRateLimit(key, env, config);
      await checkRateLimit(key, env, config);
      await checkRateLimit(key, env, config);

      // 第 4 次請求應該被拒絕
      const result = await checkRateLimit(key, env, config);
      expect(result.allowed).toBe(false);
      expect(result.remaining).toBe(0);
    });

    it('視窗過期後應該重置計數', async () => {
      const env = createMockEnv();
      const key = 'test-client';
      const config = { maxAttempts: 3, windowSeconds: 1 }; // 1 秒視窗

      // 第 1 次請求
      const result1 = await checkRateLimit(key, env, config);
      expect(result1.remaining).toBe(2);

      // 等待視窗過期
      await new Promise(resolve => setTimeout(resolve, 1100));

      // 新視窗第 1 次請求
      const result2 = await checkRateLimit(key, env, config);
      expect(result2.allowed).toBe(true);
      expect(result2.remaining).toBe(2); // 重置為 3 - 1 = 2
    });

    it('不同客戶端應該獨立計數', async () => {
      const env = createMockEnv();
      const config = { maxAttempts: 3, windowSeconds: 60 };

      // 客戶端 A
      await checkRateLimit('client-a', env, config);
      await checkRateLimit('client-a', env, config);
      await checkRateLimit('client-a', env, config);

      // 客戶端 A 達到限制
      const resultA = await checkRateLimit('client-a', env, config);
      expect(resultA.allowed).toBe(false);

      // 客戶端 B 應該仍然可以請求
      const resultB = await checkRateLimit('client-b', env, config);
      expect(resultB.allowed).toBe(true);
      expect(resultB.remaining).toBe(2);
    });

    it('應該使用預設設定', async () => {
      const env = createMockEnv();

      const result = await checkRateLimit('test-client', env);

      expect(result.allowed).toBe(true);
      expect(result.limit).toBe(5); // 預設 maxAttempts
      expect(result.remaining).toBe(4);
    });

    it('KV 錯誤時應該 fail open（允許請求）', async () => {
      const env = {
        SECRETS_KV: {
          get: vi.fn().mockRejectedValue(new Error('KV error')),
          put: vi.fn()
        },
        LOG_LEVEL: 'ERROR'
      };

      const result = await checkRateLimit('test-client', env);

      expect(result.allowed).toBe(true);
      expect(result.remaining).toBe(5);
    });

    it('resetAt 時間應該正確計算', async () => {
      const env = createMockEnv();
      const windowSeconds = 120; // 2 分鐘
      const before = Date.now();

      const result = await checkRateLimit('test-client', env, {
        maxAttempts: 5,
        windowSeconds
      });

      const after = Date.now();

      // resetAt 應該在 now + windowSeconds 範圍內
      expect(result.resetAt).toBeGreaterThanOrEqual(before + windowSeconds * 1000);
      expect(result.resetAt).toBeLessThanOrEqual(after + windowSeconds * 1000);
    });

    it('達到限制時 remaining 應該為 0', async () => {
      const env = createMockEnv();
      const key = 'test-client';
      const config = { maxAttempts: 2, windowSeconds: 60 };

      await checkRateLimit(key, env, config);
      await checkRateLimit(key, env, config);

      const result = await checkRateLimit(key, env, config);
      expect(result.allowed).toBe(false);
      expect(result.remaining).toBe(0);
      expect(result.limit).toBe(2);
    });
  });

  describe('resetRateLimit', () => {
    it('應該清除限流資料', async () => {
      const env = createMockEnv();
      const key = 'test-client';
      const config = { maxAttempts: 2, windowSeconds: 60 };

      // 傳送 2 次請求（達到限制）
      await checkRateLimit(key, env, config);
      await checkRateLimit(key, env, config);

      // 驗證已達到限制
      let result = await checkRateLimit(key, env, config);
      expect(result.allowed).toBe(false);

      // 重置限流
      await resetRateLimit(key, env);

      // 重置後應該可以再次請求
      result = await checkRateLimit(key, env, config);
      expect(result.allowed).toBe(true);
      expect(result.remaining).toBe(1); // 2 - 1
    });

    it('重置不存在的鍵不應報錯', async () => {
      const env = createMockEnv();

      await expect(
        resetRateLimit('non-existent-key', env)
      ).resolves.not.toThrow();
    });

    it('KV 錯誤時不應丟擲異常', async () => {
      const env = {
        SECRETS_KV: {
          delete: vi.fn().mockRejectedValue(new Error('KV error'))
        },
        LOG_LEVEL: 'ERROR'
      };

      await expect(
        resetRateLimit('test-client', env)
      ).resolves.not.toThrow();
    });
  });

  describe('getRateLimitInfo', () => {
    it('未使用時應該返回完整限額', async () => {
      const env = createMockEnv();

      const info = await getRateLimitInfo('test-client', env, 10);

      expect(info.count).toBe(0);
      expect(info.remaining).toBe(10);
      expect(info.limit).toBe(10);
    });

    it('應該返回當前使用情況（不增加計數）', async () => {
      const env = createMockEnv();
      const key = 'test-client';
      const config = { maxAttempts: 5, windowSeconds: 60 };

      // 傳送 2 次請求
      await checkRateLimit(key, env, config);
      await checkRateLimit(key, env, config);

      // 取得資訊（不應增加計數）
      const info = await getRateLimitInfo(key, env, 5);

      expect(info.count).toBe(2);
      expect(info.remaining).toBe(3);
      expect(info.limit).toBe(5);

      // 再次取得資訊，計數應該不變
      const info2 = await getRateLimitInfo(key, env, 5);
      expect(info2.count).toBe(2);
    });

    it('視窗過期後應該返回重置狀態', async () => {
      const env = createMockEnv();
      const key = 'test-client';
      const config = { maxAttempts: 5, windowSeconds: 1, algorithm: 'fixed-window' };

      // 傳送請求
      await checkRateLimit(key, env, config);

      // 等待視窗過期
      await new Promise(resolve => setTimeout(resolve, 1100));

      // 取得資訊
      const info = await getRateLimitInfo(key, env, { maxAttempts: 5, algorithm: 'fixed-window' });
      expect(info.count).toBe(0);
      expect(info.remaining).toBe(5);
    });

    it('KV 錯誤時應該返回預設值', async () => {
      const env = {
        SECRETS_KV: {
          get: vi.fn().mockRejectedValue(new Error('KV error'))
        },
        LOG_LEVEL: 'ERROR'
      };

      const info = await getRateLimitInfo('test-client', env, 10);

      expect(info.count).toBe(0);
      expect(info.remaining).toBe(10);
      expect(info.limit).toBe(10);
    });

    it('remaining 不應該小於 0', async () => {
      const env = createMockEnv();
      const key = 'test-client';
      const config = { maxAttempts: 2, windowSeconds: 60 };

      // 達到限制
      await checkRateLimit(key, env, config);
      await checkRateLimit(key, env, config);
      await checkRateLimit(key, env, config); // 被拒絕

      const info = await getRateLimitInfo(key, env, 2);
      expect(info.remaining).toBe(0);
      expect(info.remaining).toBeGreaterThanOrEqual(0);
    });
  });

  describe('createRateLimitResponse', () => {
    it('應該建立 429 狀態碼回應', () => {
      const rateLimitInfo = {
        allowed: false,
        remaining: 0,
        resetAt: Date.now() + 60000,
        limit: 5
      };

      const response = createRateLimitResponse(rateLimitInfo);

      expect(response.status).toBe(429);
    });

    it('應該包含正確的回應頭', () => {
      const resetAt = Date.now() + 60000;
      const rateLimitInfo = {
        allowed: false,
        remaining: 0,
        resetAt,
        limit: 5
      };

      const response = createRateLimitResponse(rateLimitInfo);

      expect(response.headers.get('X-RateLimit-Limit')).toBe('5');
      expect(response.headers.get('X-RateLimit-Remaining')).toBe('0');
      expect(response.headers.get('X-RateLimit-Reset')).toBe(resetAt.toString());
      expect(response.headers.get('Retry-After')).toBeDefined();
      expect(response.headers.get('Content-Type')).toBe('application/json');
    });

    it('應該計算正確的 Retry-After 值', async () => {
      const resetAt = Date.now() + 45000; // 45 秒後
      const rateLimitInfo = {
        allowed: false,
        remaining: 0,
        resetAt,
        limit: 5
      };

      const response = createRateLimitResponse(rateLimitInfo);
      const retryAfter = parseInt(response.headers.get('Retry-After'));

      expect(retryAfter).toBeGreaterThanOrEqual(44);
      expect(retryAfter).toBeLessThanOrEqual(46);
    });

    it('回應體應該包含錯誤資訊', async () => {
      const rateLimitInfo = {
        allowed: false,
        remaining: 0,
        resetAt: Date.now() + 60000,
        limit: 5
      };

      const response = createRateLimitResponse(rateLimitInfo);
      const body = await response.json();

      expect(body.error).toBe('請求過於頻繁');
      expect(body.message).toContain('秒後重試');
      expect(body.retryAfter).toBeDefined();
      expect(body.limit).toBe(5);
      expect(body.remaining).toBe(0);
      expect(body.resetAt).toBeDefined();
    });

    it('沒有 request 引數時應該包含 CORS 頭', () => {
      const rateLimitInfo = {
        allowed: false,
        remaining: 0,
        resetAt: Date.now() + 60000,
        limit: 5
      };

      const response = createRateLimitResponse(rateLimitInfo);

      expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*');
      expect(response.headers.get('Access-Control-Allow-Methods')).toBeDefined();
      expect(response.headers.get('Access-Control-Allow-Headers')).toBeDefined();
    });
  });

  describe('getClientIdentifier', () => {
    it('應該從 CF-Connecting-IP 提取 IP', () => {
      const request = createMockRequest({
        'CF-Connecting-IP': '203.0.113.1'
      });

      const identifier = getClientIdentifier(request, 'ip');
      expect(identifier).toBe('203.0.113.1');
    });

    it('應該回退到 X-Real-IP', () => {
      const request = createMockRequest({
        'X-Real-IP': '198.51.100.1'
      });

      const identifier = getClientIdentifier(request, 'ip');
      expect(identifier).toBe('198.51.100.1');
    });

    it('應該回退到 X-Forwarded-For 的第一個 IP', () => {
      const request = createMockRequest({
        'X-Forwarded-For': '192.0.2.1, 198.51.100.1, 203.0.113.1'
      });

      const identifier = getClientIdentifier(request, 'ip');
      expect(identifier).toBe('192.0.2.1');
    });

    it('優先順序: CF-Connecting-IP > X-Real-IP > X-Forwarded-For', () => {
      const request = createMockRequest({
        'CF-Connecting-IP': '203.0.113.1',
        'X-Real-IP': '198.51.100.1',
        'X-Forwarded-For': '192.0.2.1'
      });

      const identifier = getClientIdentifier(request, 'ip');
      expect(identifier).toBe('203.0.113.1');
    });

    it('沒有 IP 頭時應該返回 unknown', () => {
      const request = createMockRequest({});

      const identifier = getClientIdentifier(request, 'ip');
      expect(identifier).toBe('unknown');
    });

    it('應該從 Authorization 頭提取 token', () => {
      const request = createMockRequest({
        'Authorization': 'Bearer abcdef1234567890xyz'
      });

      const identifier = getClientIdentifier(request, 'token');
      expect(identifier).toBe('token:abcdef1234567890');
      expect(identifier).toHaveLength(22); // 'token:' + 16 字元
    });

    it('沒有 token 時應該返回 no-token', () => {
      const request = createMockRequest({});

      const identifier = getClientIdentifier(request, 'token');
      expect(identifier).toBe('no-token');
    });

    it('應該組合 IP 和 token', () => {
      const request = createMockRequest({
        'CF-Connecting-IP': '203.0.113.1',
        'Authorization': 'Bearer abcdef1234567890xyz'
      });

      const identifier = getClientIdentifier(request, 'combined');
      expect(identifier).toBe('203.0.113.1:abcdef1234567890');
    });

    it('combined 模式沒有 token 時應該只返回 IP', () => {
      const request = createMockRequest({
        'CF-Connecting-IP': '203.0.113.1'
      });

      const identifier = getClientIdentifier(request, 'combined');
      expect(identifier).toBe('203.0.113.1');
    });

    it('預設應該使用 ip 模式', () => {
      const request = createMockRequest({
        'CF-Connecting-IP': '203.0.113.1'
      });

      const identifier = getClientIdentifier(request);
      expect(identifier).toBe('203.0.113.1');
    });

    it('無效的 type 應該回退到 ip 模式', () => {
      const request = createMockRequest({
        'CF-Connecting-IP': '203.0.113.1'
      });

      const identifier = getClientIdentifier(request, 'invalid');
      expect(identifier).toBe('203.0.113.1');
    });
  });

  describe('RATE_LIMIT_PRESETS', () => {
    it('應該包含所有預設設定', () => {
      expect(RATE_LIMIT_PRESETS).toHaveProperty('login');
      expect(RATE_LIMIT_PRESETS).toHaveProperty('loginStrict');
      expect(RATE_LIMIT_PRESETS).toHaveProperty('api');
      expect(RATE_LIMIT_PRESETS).toHaveProperty('sensitive');
      expect(RATE_LIMIT_PRESETS).toHaveProperty('bulk');
      expect(RATE_LIMIT_PRESETS).toHaveProperty('global');
    });

    it('login 預設應該設定正確', () => {
      expect(RATE_LIMIT_PRESETS.login).toEqual({
        maxAttempts: 5,
        windowSeconds: 60,
        algorithm: 'sliding-window'
      });
    });

    it('loginStrict 應該比 login 更嚴格', () => {
      expect(RATE_LIMIT_PRESETS.loginStrict.maxAttempts)
        .toBeLessThan(RATE_LIMIT_PRESETS.login.maxAttempts);
    });

    it('api 預設應該比 login 更寬鬆', () => {
      expect(RATE_LIMIT_PRESETS.api.maxAttempts)
        .toBeGreaterThan(RATE_LIMIT_PRESETS.login.maxAttempts);
    });

    it('bulk 預設應該有更長的視窗', () => {
      expect(RATE_LIMIT_PRESETS.bulk.windowSeconds)
        .toBeGreaterThan(RATE_LIMIT_PRESETS.api.windowSeconds);
    });

    it('所有預設都應該有必要的設定', () => {
      Object.values(RATE_LIMIT_PRESETS).forEach(preset => {
        expect(preset).toHaveProperty('maxAttempts');
        expect(preset).toHaveProperty('windowSeconds');
        expect(preset).toHaveProperty('algorithm');
        expect(preset.maxAttempts).toBeGreaterThan(0);
        expect(preset.windowSeconds).toBeGreaterThan(0);
        expect(preset.algorithm).toBe('sliding-window');
      });
    });
  });

  describe('withRateLimit', () => {
    it('應該允許未超限的請求', async () => {
      const env = createMockEnv();
      const mockHandler = vi.fn(async () =>
        new Response('OK', { status: 200 })
      );

      const wrappedHandler = withRateLimit(mockHandler, {
        preset: 'api'
      });

      const request = createMockRequest({
        'CF-Connecting-IP': '203.0.113.1'
      });

      const response = await wrappedHandler(request, env);

      expect(response.status).toBe(200);
      expect(mockHandler).toHaveBeenCalled();
    });

    it('應該拒絕超限的請求', async () => {
      const env = createMockEnv();
      const mockHandler = vi.fn(async () =>
        new Response('OK', { status: 200 })
      );

      const wrappedHandler = withRateLimit(mockHandler, {
        preset: 'login'
      });

      const request = createMockRequest({
        'CF-Connecting-IP': '203.0.113.1'
      });

      // 傳送 5 次請求（達到限制）
      for (let i = 0; i < 5; i++) {
        await wrappedHandler(request, env);
      }

      // 第 6 次應該被拒絕
      const response = await wrappedHandler(request, env);

      expect(response.status).toBe(429);
      expect(mockHandler).toHaveBeenCalledTimes(5); // 只調用了 5 次
    });

    it('應該在回應中新增 rate limit headers', async () => {
      const env = createMockEnv();
      const mockHandler = vi.fn(async () =>
        new Response('OK', { status: 200 })
      );

      const wrappedHandler = withRateLimit(mockHandler, {
        preset: 'api'
      });

      const request = createMockRequest({
        'CF-Connecting-IP': '203.0.113.1'
      });

      const response = await wrappedHandler(request, env);

      expect(response.headers.get('X-RateLimit-Limit')).toBe('30');
      expect(response.headers.get('X-RateLimit-Remaining')).toBeDefined();
      expect(response.headers.get('X-RateLimit-Reset')).toBeDefined();
    });

    it('應該支援自定義 key', async () => {
      const env = createMockEnv();
      const mockHandler = vi.fn(async () =>
        new Response('OK', { status: 200 })
      );

      const wrappedHandler = withRateLimit(mockHandler, {
        preset: 'login',
        customKey: 'custom-identifier'
      });

      const request1 = createMockRequest({
        'CF-Connecting-IP': '203.0.113.1'
      });
      const request2 = createMockRequest({
        'CF-Connecting-IP': '198.51.100.1'
      });

      // 使用相同的自定義 key，即使 IP 不同也會共享限制
      for (let i = 0; i < 5; i++) {
        await wrappedHandler(request1, env);
      }

      const response = await wrappedHandler(request2, env);
      expect(response.status).toBe(429); // 被拒絕，因為共享 key
    });

    it('應該支援自定義 key 函式', async () => {
      const env = createMockEnv();
      const mockHandler = vi.fn(async () =>
        new Response('OK', { status: 200 })
      );

      const wrappedHandler = withRateLimit(mockHandler, {
        preset: 'login',
        customKey: (request) => request.headers.get('X-User-ID') || 'anonymous'
      });

      const request = createMockRequest({
        'X-User-ID': 'user-123'
      });

      const response = await wrappedHandler(request, env);
      expect(response.status).toBe(200);
    });

    it('應該使用預設預設 (api)', async () => {
      const env = createMockEnv();
      const mockHandler = vi.fn(async () =>
        new Response('OK', { status: 200 })
      );

      const wrappedHandler = withRateLimit(mockHandler);

      const request = createMockRequest({
        'CF-Connecting-IP': '203.0.113.1'
      });

      const response = await wrappedHandler(request, env);
      expect(response.headers.get('X-RateLimit-Limit')).toBe('30'); // api 的限制
    });
  });

  describe('效能測試', () => {
    it('checkRateLimit 應該快速執行', async () => {
      const env = createMockEnv();

      const start = performance.now();
      for (let i = 0; i < 100; i++) {
        await checkRateLimit(`client-${i}`, env);
      }
      const end = performance.now();

      expect(end - start).toBeLessThan(1000); // 100 次檢查應該在 1 秒內
    });

    it('應該處理併發請求', async () => {
      const env = createMockEnv();
      const key = 'test-client';
      const config = { maxAttempts: 10, windowSeconds: 60 };

      const promises = [];
      for (let i = 0; i < 5; i++) {
        promises.push(checkRateLimit(key, env, config));
      }

      const results = await Promise.all(promises);

      // 所有請求都應該被允許
      results.forEach(result => {
        expect(result.allowed).toBe(true);
      });
    });
  });

  describe('邊界條件', () => {
    it('應該處理極長的 key', async () => {
      const env = createMockEnv();
      const longKey = 'a'.repeat(1000);

      const result = await checkRateLimit(longKey, env);
      expect(result.allowed).toBe(true);
    });

    it('應該處理特殊字元的 key', async () => {
      const env = createMockEnv();
      const specialKeys = [
        'key:with:colons',
        'key/with/slashes',
        'key@with@symbols',
        'key-中文-unicode',
        'key🔐emoji'
      ];

      for (const key of specialKeys) {
        const result = await checkRateLimit(key, env);
        expect(result.allowed).toBe(true);
      }
    });

    it('maxAttempts 為 1 應該立即限制', async () => {
      const env = createMockEnv();
      const key = 'test-client';
      const config = { maxAttempts: 1, windowSeconds: 60 };

      const result1 = await checkRateLimit(key, env, config);
      expect(result1.allowed).toBe(true);

      const result2 = await checkRateLimit(key, env, config);
      expect(result2.allowed).toBe(false);
    });

    it('極短視窗應該正常工作', async () => {
      const env = createMockEnv();
      const key = 'test-client';
      const config = { maxAttempts: 2, windowSeconds: 1 };

      await checkRateLimit(key, env, config);
      await checkRateLimit(key, env, config);

      const result = await checkRateLimit(key, env, config);
      expect(result.allowed).toBe(false);

      // 等待視窗過期
      await new Promise(resolve => setTimeout(resolve, 1100));

      const result2 = await checkRateLimit(key, env, config);
      expect(result2.allowed).toBe(true);
    });

    it('極大的 maxAttempts 應該正常工作', async () => {
      const env = createMockEnv();
      const config = { maxAttempts: 10000, windowSeconds: 60 };

      const result = await checkRateLimit('test-client', env, config);
      expect(result.allowed).toBe(true);
      expect(result.limit).toBe(10000);
    });
  });

  describe('整合測試', () => {
    it('完整的限流場景', async () => {
      const env = createMockEnv();
      const key = 'integration-test';
      const config = { maxAttempts: 3, windowSeconds: 2 };

      // 場景 1: 正常請求
      let result = await checkRateLimit(key, env, config);
      expect(result.allowed).toBe(true);
      expect(result.remaining).toBe(2);

      // 場景 2: 繼續請求
      result = await checkRateLimit(key, env, config);
      expect(result.allowed).toBe(true);
      expect(result.remaining).toBe(1);

      // 場景 3: 達到限制
      result = await checkRateLimit(key, env, config);
      expect(result.allowed).toBe(true);
      expect(result.remaining).toBe(0);

      // 場景 4: 被拒絕
      result = await checkRateLimit(key, env, config);
      expect(result.allowed).toBe(false);
      expect(result.remaining).toBe(0);

      // 場景 5: 取得資訊不應增加計數
      const info = await getRateLimitInfo(key, env, 3);
      expect(info.count).toBe(3);

      // 場景 6: 重置
      await resetRateLimit(key, env);

      // 場景 7: 重置後可以再次請求
      result = await checkRateLimit(key, env, config);
      expect(result.allowed).toBe(true);
      expect(result.remaining).toBe(2);
    });

    it('多客戶端併發場景', async () => {
      const env = createMockEnv();
      const config = { maxAttempts: 5, windowSeconds: 60 };

      // 10 個不同客戶端同時請求
      const promises = [];
      for (let i = 0; i < 10; i++) {
        promises.push(checkRateLimit(`client-${i}`, env, config));
      }

      const results = await Promise.all(promises);

      // 每個客戶端都應該獨立計數
      results.forEach(result => {
        expect(result.allowed).toBe(true);
        expect(result.remaining).toBe(4);
      });
    });
  });
});
