/**
 * 批次匯入功能測試
 * 測試 src/api/secrets/batch.js 模組
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { handleBatchAddSecrets } from '../../src/api/secrets/batch.js';

// Mock KV 儲存
class MockKV {
  constructor() {
    this.store = new Map();
  }

  async get(key, type = 'text') {
    const value = this.store.get(key);
    if (value === undefined) {
      return null;
    }
    if (type === 'json') {
      // 如果已經是物件，直接返回；否則解析 JSON
      if (typeof value === 'object') {
        return value;
      }
      return JSON.parse(value);
    }
    return value;
  }

  async put(key, value, _options = {}) {
    // 儲存時保持原始類型（支援物件儲存）
    this.store.set(key, value);
  }

  async delete(key) {
    this.store.delete(key);
  }

  async list(options = {}) {
    const keys = Array.from(this.store.keys())
      .filter(key => !options.prefix || key.startsWith(options.prefix))
      .sort()
      .slice(0, options.limit || 1000);
    return {
      keys: keys.map(name => ({ name })),
      list_complete: true
    };
  }
}

// 建立 Mock 環境
function createMockEnv() {
  return {
    SECRETS_KV: new MockKV(),
    ENCRYPTION_KEY: 'NxB5r5mR1wCuEr0QDpmEmqpuPskz/GPLn4Xew2NRY4c=', // base64 encoded 32 bytes
    LOG_LEVEL: 'ERROR'
  };
}

// 建立 Mock Request
function createMockRequest(body = {}, method = 'POST', url = 'https://example.com/api/secrets/batch') {
  return new Request(url, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-Forwarded-For': '203.0.113.1'
    },
    body: JSON.stringify(body)
  });
}

describe('Batch Import API Module', () => {
  describe('handleBatchAddSecrets - 批次匯入', () => {
    beforeEach(() => {
      vi.clearAllMocks();
    });

    it('應該成功批次匯入多個金鑰', async () => {
      const env = createMockEnv();

      const request = createMockRequest({
        secrets: [
          {
            name: 'GitHub',
            account: 'user1@example.com',
            secret: 'JBSWY3DPEHPK3PXP',
            type: 'TOTP'
          },
          {
            name: 'Google',
            account: 'user2@example.com',
            secret: 'JBSWY3DPEHPK3PXQ',
            type: 'TOTP'
          },
          {
            name: 'AWS',
            secret: 'JBSWY3DPEHPK3PXR',
            type: 'TOTP'
          }
        ]
      });

      const response = await handleBatchAddSecrets(request, env);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.successCount).toBe(3);
      expect(data.failCount).toBe(0);
      expect(data.totalCount).toBe(3);
      expect(data.results).toHaveLength(3);
      expect(data.results[0].success).toBe(true);
      expect(data.results[0].secret).toBeDefined();
      expect(data.results[0].secret.id).toBeDefined();
    });

    it('should accept deferred backup flag for chunked imports', async () => {
      const env = createMockEnv();

      const request = createMockRequest({
        secrets: [
          {
            name: 'Chunked Service',
            account: 'chunk@example.com',
            secret: 'JBSWY3DPEHPK3PXP',
            type: 'TOTP'
          }
        ],
        immediateBackup: false
      });

      const response = await handleBatchAddSecrets(request, env);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.successCount).toBe(1);
      expect(data.failCount).toBe(0);
    });

    it('should not skip backup when deferred flag is sent without chunk metadata', async () => {
      const env = createMockEnv();
      const ctx = { waitUntil: vi.fn() };

      const request = createMockRequest({
        secrets: [
          {
            name: 'Single Batch',
            account: 'single@example.com',
            secret: 'JBSWY3DPEHPK3PXP',
            type: 'TOTP'
          }
        ],
        immediateBackup: false
      });

      const response = await handleBatchAddSecrets(request, env, ctx);
      const data = await response.json();
      const backupKeys = await env.SECRETS_KV.list({ prefix: 'backup_' });

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(backupKeys.keys.length).toBeGreaterThan(0);
    });

    it('should skip backup scheduling for deferred chunk saves even when ctx.waitUntil exists', async () => {
      const env = createMockEnv();
      const waitUntil = vi.fn();
      const ctx = { waitUntil };
      const secrets = Array.from({ length: 100 }, (_, i) => ({
        name: 'Deferred Chunk',
        account: `deferred-${i}@example.com`,
        secret: 'JBSWY3DPEHPK3PXP',
        type: 'TOTP'
      }));

      const request = createMockRequest({
        secrets,
        immediateBackup: false,
        chunkIndex: 1,
        chunkCount: 2
      });

      const response = await handleBatchAddSecrets(request, env, ctx);
      const data = await response.json();
      const backupKeys = await env.SECRETS_KV.list({ prefix: 'backup_' });

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(backupKeys.keys.length).toBe(0);
    });

    // 防禦偽造 chunk 後設資料的單請求：即便客戶端偽造 chunkIndex/chunkCount 跳過事件驅動備份，
    // 服務端仍需 stage pending data hash 以便 cron 通過雜湊比對兜底觸發備份。
    it('should stage pending data hash when client forges chunk metadata to defer backup', async () => {
      const env = createMockEnv();
      const ctx = { waitUntil: vi.fn() };
      const secrets = Array.from({ length: 100 }, (_, i) => ({
        name: 'Forged Chunk',
        account: `forged-${i}@example.com`,
        secret: 'JBSWY3DPEHPK3PXP',
        type: 'TOTP'
      }));

      const request = createMockRequest({
        secrets,
        immediateBackup: false,
        chunkIndex: 1,
        chunkCount: 2
      });

      const response = await handleBatchAddSecrets(request, env, ctx);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);

      // 事件驅動備份確實被跳過（這是最佳化的預期行為）
      const backupKeys = await env.SECRETS_KV.list({ prefix: 'backup_' });
      expect(backupKeys.keys.length).toBe(0);

      // 但金鑰資料已落盤
      const storedSecrets = await env.SECRETS_KV.get('secrets', 'text');
      expect(storedSecrets).toBeTruthy();

      // 關鍵：pending_backup_hash 必須被 stage，這樣 cron 在 currentHash !== lastHash
      // 或 pendingHashHasCommittedBackup === false 時仍能補償備份
      const pendingHashRaw = await env.SECRETS_KV.get('pending_backup_hash', 'text');
      expect(pendingHashRaw).toBeTruthy();
      const pendingHash = JSON.parse(pendingHashRaw);
      expect(typeof pendingHash.hash).toBe('string');
      expect(pendingHash.hash.length).toBeGreaterThan(0);
      expect(typeof pendingHash.updatedAt).toBe('string');
    });

    it('應該處理部分成功的批次匯入', async () => {
      const env = createMockEnv();

      // 先新增一個金鑰
      await env.SECRETS_KV.put('secrets', JSON.stringify([{
        id: '1',
        name: 'GitHub',
        account: 'user1@example.com',
        secret: 'JBSWY3DPEHPK3PXP',
        type: 'TOTP',
        digits: 6,
        period: 30,
        algorithm: 'SHA1'
      }]));

      const request = createMockRequest({
        secrets: [
          {
            name: 'GitHub', // 重複
            account: 'user1@example.com',
            secret: 'JBSWY3DPEHPK3PXP',
            type: 'TOTP'
          },
          {
            name: 'Google', // 成功
            account: 'user2@example.com',
            secret: 'JBSWY3DPEHPK3PXQ',
            type: 'TOTP'
          },
          {
            name: 'AWS', // 無效金鑰
            secret: 'INVALID!!!',
            type: 'TOTP'
          }
        ]
      });

      const response = await handleBatchAddSecrets(request, env);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.successCount).toBe(1);
      expect(data.failCount).toBe(2);
      expect(data.totalCount).toBe(3);

      // 檢查結果詳情
      expect(data.results[0].success).toBe(false);
      expect(data.results[0].error).toContain('已存在');
      expect(data.results[1].success).toBe(true);
      expect(data.results[2].success).toBe(false);
    });

    it('應該驗證必需欄位', async () => {
      const env = createMockEnv();

      const request = createMockRequest({
        secrets: [
          {
            // 缺少 name
            secret: 'JBSWY3DPEHPK3PXP',
            type: 'TOTP'
          }
        ]
      });

      const response = await handleBatchAddSecrets(request, env);
      const data = await response.json();

      expect(data.successCount).toBe(0);
      expect(data.failCount).toBe(1);
      expect(data.results[0].success).toBe(false);
      expect(data.results[0].error).toBeDefined();
    });

    it('應該驗證金鑰格式', async () => {
      const env = createMockEnv();

      const request = createMockRequest({
        secrets: [
          {
            name: 'Test',
            secret: 'invalid-base32!!!',
            type: 'TOTP'
          }
        ]
      });

      const response = await handleBatchAddSecrets(request, env);
      const data = await response.json();

      expect(data.successCount).toBe(0);
      expect(data.failCount).toBe(1);
      expect(data.results[0].success).toBe(false);
    });

    it('應該處理空陣列', async () => {
      const env = createMockEnv();

      const request = createMockRequest({
        secrets: []
      });

      const response = await handleBatchAddSecrets(request, env);
      const data = await response.json();

      // 空陣列可能被視為無效請求，返回 400 或 200 都合理
      expect([200, 400].includes(response.status)).toBe(true);

      if (response.status === 200) {
        expect(data.successCount).toBe(0);
        expect(data.failCount).toBe(0);
        expect(data.totalCount).toBe(0);
      }
    });

    it('應該支援 HOTP 類型', async () => {
      const env = createMockEnv();

      const request = createMockRequest({
        secrets: [
          {
            name: 'HOTP Service',
            secret: 'JBSWY3DPEHPK3PXP',
            type: 'HOTP',
            counter: 0
          }
        ]
      });

      const response = await handleBatchAddSecrets(request, env);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.successCount).toBe(1);
      expect(data.results[0].secret.type).toBe('HOTP');
      expect(data.results[0].secret.counter).toBe(0);
    });

    it('應該設定預設值', async () => {
      const env = createMockEnv();

      const request = createMockRequest({
        secrets: [
          {
            name: 'Test Service',
            secret: 'JBSWY3DPEHPK3PXP'
            // 不指定 type, digits, period, algorithm
          }
        ]
      });

      const response = await handleBatchAddSecrets(request, env);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.successCount).toBe(1);
      const secret = data.results[0].secret;
      expect(secret.type).toBe('TOTP');
      expect(secret.digits).toBe(6);
      expect(secret.period).toBe(30);
      expect(secret.algorithm).toBe('SHA1');
    });

    it('應該檢查重複（同名同帳戶）', async () => {
      const env = createMockEnv();

      // 先新增一個金鑰
      await env.SECRETS_KV.put('secrets', JSON.stringify([{
        id: '1',
        name: 'GitHub',
        account: 'user@example.com',
        secret: 'JBSWY3DPEHPK3PXP',
        type: 'TOTP',
        digits: 6,
        period: 30,
        algorithm: 'SHA1'
      }]));

      const request = createMockRequest({
        secrets: [
          {
            name: 'GitHub',
            account: 'user@example.com', // 重複
            secret: 'JBSWY3DPEHPK3PXP'   // 相同的 secret 才算重複
          }
        ]
      });

      const response = await handleBatchAddSecrets(request, env);
      const data = await response.json();

      expect(data.successCount).toBe(0);
      expect(data.failCount).toBe(1);
      expect(data.results[0].error).toContain('已存在');
    });

    it('應該允許同名不同帳戶', async () => {
      const env = createMockEnv();

      // 先新增一個金鑰
      await env.SECRETS_KV.put('secrets', JSON.stringify([{
        id: '1',
        name: 'GitHub',
        account: 'user1@example.com',
        secret: 'JBSWY3DPEHPK3PXP',
        type: 'TOTP',
        digits: 6,
        period: 30,
        algorithm: 'SHA1'
      }]));

      const request = createMockRequest({
        secrets: [
          {
            name: 'GitHub',
            account: 'user2@example.com', // 不同帳戶
            secret: 'JBSWY3DPEHPK3PXQ'
          }
        ]
      });

      const response = await handleBatchAddSecrets(request, env);
      const data = await response.json();

      expect(data.successCount).toBe(1);
      expect(data.failCount).toBe(0);
    });

    it('應該觸發 Rate Limiting', async () => {
      const env = createMockEnv();

      const body = {
        secrets: [{ name: 'Test', secret: 'JBSWY3DPEHPK3PXP' }]
      };

      // 連續呼叫多次觸發限制（bulk preset: 20/5分鐘）
      for (let i = 0; i < 20; i++) {
        const req = createMockRequest(body);
        await handleBatchAddSecrets(req, env);
      }

      // 第21次應該被限制
      const response = await handleBatchAddSecrets(createMockRequest(body), env);
      const data = await response.json();

      expect(response.status).toBe(429);
      expect(data.error).toBeDefined();
      expect(data.error).toContain('請求過於頻繁');
    });

    it('應該生成唯一的金鑰 ID', async () => {
      const env = createMockEnv();

      const request = createMockRequest({
        secrets: [
          { name: 'Service1', secret: 'JBSWY3DPEHPK3PXP' },
          { name: 'Service2', secret: 'JBSWY3DPEHPK3PXQ' }
        ]
      });

      const response = await handleBatchAddSecrets(request, env);
      const data = await response.json();

      const id1 = data.results[0].secret.id;
      const id2 = data.results[1].secret.id;

      expect(id1).toBeDefined();
      expect(id2).toBeDefined();
      expect(id1).not.toBe(id2);
      // UUID 格式驗證
      expect(id1).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
    });


    it('應該處理加密的現有資料', async () => {
      const env = createMockEnv();

      // 先新增一個加密的金鑰
      const { encryptData } = await import('../../src/utils/encryption.js');
      const existingSecrets = [{
        id: '1',
        name: 'Existing',
        secret: 'JBSWY3DPEHPK3PXP',
        type: 'TOTP',
        digits: 6,
        period: 30,
        algorithm: 'SHA1'
      }];
      const encrypted = await encryptData(existingSecrets, env);
      await env.SECRETS_KV.put('secrets', encrypted);

      const request = createMockRequest({
        secrets: [
          { name: 'New Service', secret: 'JBSWY3DPEHPK3PXQ' }
        ]
      });

      const response = await handleBatchAddSecrets(request, env);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.successCount).toBe(1);
    });

    it('應該返回詳細的結果索引', async () => {
      const env = createMockEnv();

      const request = createMockRequest({
        secrets: [
          { name: 'Service1', secret: 'JBSWY3DPEHPK3PXP' },
          { name: 'Service2', secret: 'INVALID!!!' },
          { name: 'Service3', secret: 'JBSWY3DPEHPK3PXR' }
        ]
      });

      const response = await handleBatchAddSecrets(request, env);
      const data = await response.json();

      expect(data.results[0].index).toBe(0);
      expect(data.results[1].index).toBe(1);
      expect(data.results[2].index).toBe(2);
      expect(data.results[0].success).toBe(true);
      expect(data.results[1].success).toBe(false);
      expect(data.results[2].success).toBe(true);
    });

    it('應該驗證請求體格式', async () => {
      const env = createMockEnv();

      // 缺少 secrets 欄位
      const request = createMockRequest({
        wrongField: []
      });

      const response = await handleBatchAddSecrets(request, env);
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.error || data.message).toBeDefined();
    });

    it('應該拒絕非陣列的 secrets', async () => {
      const env = createMockEnv();

      const request = createMockRequest({
        secrets: 'not an array'
      });

      const response = await handleBatchAddSecrets(request, env);
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.error || data.message).toBeDefined();
    });

    it('應該支援自定義 OTP 引數', async () => {
      const env = createMockEnv();

      const request = createMockRequest({
        secrets: [
          {
            name: 'Custom Service',
            secret: 'JBSWY3DPEHPK3PXP',
            type: 'TOTP',
            digits: 8,
            period: 60,
            algorithm: 'SHA256'
          }
        ]
      });

      const response = await handleBatchAddSecrets(request, env);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.successCount).toBe(1);
      const secret = data.results[0].secret;
      expect(secret.digits).toBe(8);
      expect(secret.period).toBe(60);
      expect(secret.algorithm).toBe('SHA256');
    });

    it('應該處理混合成功和失敗的場景', async () => {
      const env = createMockEnv();

      const request = createMockRequest({
        secrets: [
          { name: 'Valid1', secret: 'JBSWY3DPEHPK3PXP' },
          { name: '', secret: 'JBSWY3DPEHPK3PXQ' }, // 空名稱
          { name: 'Valid2', secret: 'JBSWY3DPEHPK3PXR' },
          { name: 'Invalid', secret: '!!!' }, // 無效金鑰
          { name: 'Valid3', secret: 'JBSWY3DPEHPK3PXS' }
        ]
      });

      const response = await handleBatchAddSecrets(request, env);
      const data = await response.json();

      expect(data.totalCount).toBe(5);
      expect(data.successCount).toBe(3);
      expect(data.failCount).toBe(2);

      // 驗證具體哪些成功/失敗
      expect(data.results[0].success).toBe(true);
      expect(data.results[1].success).toBe(false);
      expect(data.results[2].success).toBe(true);
      expect(data.results[3].success).toBe(false);
      expect(data.results[4].success).toBe(true);
    });

    it('應該處理大批次匯入', async () => {
      const env = createMockEnv();

      // 建立 50 個金鑰
      const secrets = Array.from({ length: 50 }, (_, i) => ({
        name: `Service${i}`,
        secret: 'JBSWY3DPEHPK3PXP',
        account: `user${i}@example.com`
      }));

      const request = createMockRequest({ secrets });

      const response = await handleBatchAddSecrets(request, env);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.successCount).toBe(50);
      expect(data.failCount).toBe(0);
      expect(data.results).toHaveLength(50);
    });
  });
});
