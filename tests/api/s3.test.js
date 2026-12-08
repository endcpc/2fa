/**
 * S3 API 端點單元測試
 */

import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';

const { mockAwsFetch } = vi.hoisted(() => ({
  mockAwsFetch: vi.fn(),
}));

vi.mock('aws4fetch', () => ({
  AwsClient: class {
    constructor() {}

    fetch(...args) {
      return mockAwsFetch(...args);
    }
  },
}));

import {
  handleGetS3Configs,
  handleSaveS3Config,
  handleTestS3,
  handleDeleteS3Config,
  handleToggleS3,
} from '../../src/api/s3.js';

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

  async put(key, value) {
    this.store.set(key, value);
  }

  async delete(key) {
    this.store.delete(key);
  }

  async list(options = {}) {
    const keys = Array.from(this.store.keys());
    const prefix = options.prefix || '';
    const filteredKeys = prefix ? keys.filter((k) => k.startsWith(prefix)) : keys;
    return { keys: filteredKeys.map((name) => ({ name })), list_complete: true };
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

function createMockRequest(body = {}, method = 'POST', url = 'https://example.com/api/s3/config') {
  return {
    method,
    url,
    headers: new Headers({
      'Content-Type': 'application/json',
      'CF-Connecting-IP': '203.0.113.1',
    }),
    json: async () => body,
  };
}

describe('S3 API Module (Multi-Destination)', () => {
  let env;

  beforeEach(() => {
    env = createMockEnv();
    vi.clearAllMocks();
    mockAwsFetch.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // ==================== handleGetS3Configs ====================
  describe('handleGetS3Configs', () => {
    it('未設定時應返回空目標列表', async () => {
      const request = createMockRequest({}, 'GET');
      const response = await handleGetS3Configs(request, env);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.destinations).toEqual([]);
      expect(data.count).toBe(0);
      expect(data.maxAllowed).toBe(5);
    });

    it('已設定時應返回目標列表（金鑰為空）', async () => {
      const configs = [
        {
          id: 'uuid-1',
          name: 'R2',
          enabled: true,
          endpoint: 'https://s3.example.com',
          bucket: 'backup',
          region: 'auto',
          accessKeyId: 'ak',
          secretAccessKey: 'secret-sk',
          prefix: '2fa/',
          createdAt: '2026-01-01T00:00:00Z',
        },
      ];
      await env.SECRETS_KV.put('s3_configs', JSON.stringify(configs));

      const request = createMockRequest({}, 'GET');
      const response = await handleGetS3Configs(request, env);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.destinations.length).toBe(1);
      expect(data.count).toBe(1);

      const dest = data.destinations[0];
      expect(dest.id).toBe('uuid-1');
      expect(dest.name).toBe('R2');
      expect(dest.enabled).toBe(true);
      expect(dest.config.endpoint).toBe('https://s3.example.com');
      expect(dest.config.secretAccessKey).toBe('');
      expect(dest.config.hasSecretKey).toBe(true);
    });

    it('應返回各目標的推送狀態', async () => {
      const configs = [
        {
          id: 'uuid-1',
          name: 'R2',
          enabled: true,
          endpoint: 'https://s3.example.com',
          bucket: 'backup',
          region: 'auto',
          accessKeyId: 'ak',
          secretAccessKey: 'sk',
          prefix: '',
        },
      ];
      await env.SECRETS_KV.put('s3_configs', JSON.stringify(configs));
      await env.SECRETS_KV.put(
        's3_status_uuid-1',
        JSON.stringify({
          lastSuccess: { backupKey: 'backup.json', timestamp: '2026-03-01T00:00:00Z' },
        }),
      );

      const request = createMockRequest({}, 'GET');
      const response = await handleGetS3Configs(request, env);
      const data = await response.json();

      expect(data.destinations[0].status.lastSuccess.timestamp).toBe('2026-03-01T00:00:00Z');
      expect(data.destinations[0].status.lastError).toBeNull();
    });
  });

  // ==================== handleSaveS3Config ====================
  describe('handleSaveS3Config', () => {
    it('應成功儲存新設定', async () => {
      const request = createMockRequest({
        name: 'TestR2',
        endpoint: 'https://s3.example.com',
        bucket: 'backup',
        region: 'auto',
        accessKeyId: 'ak',
        secretAccessKey: 'sk',
        prefix: '2fa/',
      });

      const response = await handleSaveS3Config(request, env);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.id).toBeTruthy();
      expect(data.encrypted).toBe(true);
    });

    it('缺少 name 欄位時應返回 400', async () => {
      const request = createMockRequest({
        endpoint: 'https://s3.example.com',
        bucket: 'backup',
        region: 'auto',
        accessKeyId: 'ak',
        secretAccessKey: 'sk',
      });

      const response = await handleSaveS3Config(request, env);
      expect(response.status).toBe(400);
    });

    it('首次設定時 Secret Access Key 為空應返回 400', async () => {
      const request = createMockRequest({
        name: 'R2',
        endpoint: 'https://s3.example.com',
        bucket: 'backup',
        region: 'auto',
        accessKeyId: 'ak',
        secretAccessKey: '',
      });

      const response = await handleSaveS3Config(request, env);
      const data = await response.json();

      expect(response.status).toBe(400);
      expect(data.message).toContain('Secret Access Key');
    });

    it('更新設定時 Secret Access Key 為空應保留舊金鑰', async () => {
      // 先儲存初始設定
      const addReq = createMockRequest({
        name: 'R2',
        endpoint: 'https://s3.example.com',
        bucket: 'backup',
        region: 'auto',
        accessKeyId: 'ak',
        secretAccessKey: 'old-sk',
        prefix: '',
      });
      const addResp = await handleSaveS3Config(addReq, env);
      const addData = await addResp.json();

      // 更新設定時不提供金鑰
      const updateReq = createMockRequest({
        id: addData.id,
        name: 'R2-Updated',
        endpoint: 'https://s3.example.com',
        bucket: 'backup',
        region: 'us-east-1',
        accessKeyId: 'new-ak',
        secretAccessKey: '',
        prefix: 'new/',
      });

      const response = await handleSaveS3Config(updateReq, env);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
    });

    it('缺少 ENCRYPTION_KEY 時不應覆蓋已有加密設定', async () => {
      const addResp = await handleSaveS3Config(createMockRequest({
        name: 'R2',
        endpoint: 'https://s3.example.com',
        bucket: 'backup',
        region: 'auto',
        accessKeyId: 'ak',
        secretAccessKey: 'old-sk',
        prefix: '',
      }), env);
      const addData = await addResp.json();
      const rawBefore = await env.SECRETS_KV.get('s3_configs', 'text');
      delete env.ENCRYPTION_KEY;

      const response = await handleSaveS3Config(createMockRequest({
        id: addData.id,
        name: 'R2-Updated',
        endpoint: 'https://s3.example.com',
        bucket: 'backup',
        region: 'us-east-1',
        accessKeyId: 'new-ak',
        secretAccessKey: '',
        prefix: 'new/',
      }), env);
      const data = await response.json();
      const rawAfter = await env.SECRETS_KV.get('s3_configs', 'text');

      expect(response.status).toBe(500);
      expect(data.message).toContain('ENCRYPTION_KEY');
      expect(rawAfter).toBe(rawBefore);
    });
  });

  // ==================== handleDeleteS3Config ====================
  describe('handleDeleteS3Config', () => {
    it('應成功刪除指定設定', async () => {
      // 先新增
      const addReq = createMockRequest({
        name: 'R2',
        endpoint: 'https://s3.example.com',
        bucket: 'backup',
        region: 'auto',
        accessKeyId: 'ak',
        secretAccessKey: 'sk',
        prefix: '',
      });
      const addResp = await handleSaveS3Config(addReq, env);
      const addData = await addResp.json();

      // 刪除
      const deleteReq = createMockRequest({}, 'DELETE', `https://example.com/api/s3/config?id=${addData.id}`);
      const response = await handleDeleteS3Config(deleteReq, env);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
    });

    it('缺少 id 引數應返回 400', async () => {
      const request = createMockRequest({}, 'DELETE', 'https://example.com/api/s3/config');
      const response = await handleDeleteS3Config(request, env);

      expect(response.status).toBe(400);
    });

    it('刪除不存在的 id 應返回 404', async () => {
      const request = createMockRequest({}, 'DELETE', 'https://example.com/api/s3/config?id=non-existent');
      const response = await handleDeleteS3Config(request, env);

      expect(response.status).toBe(404);
    });
  });

  // ==================== handleTestS3 ====================
  describe('handleTestS3', () => {
    it('連線成功時應返回 200', async () => {
      mockAwsFetch
        .mockResolvedValueOnce({ ok: true, status: 200, statusText: 'OK' })
        .mockResolvedValueOnce({ ok: true, status: 200, statusText: 'OK' });

      const request = createMockRequest({
        name: 'R2',
        endpoint: 'https://s3.example.com',
        bucket: 'backup',
        region: 'auto',
        accessKeyId: 'ak',
        secretAccessKey: 'sk',
        prefix: '',
      });

      const response = await handleTestS3(request, env);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
    });

    it('金鑰為空且有已儲存設定（通過 id）應使用儲存的金鑰', async () => {
      // 先儲存設定
      const addReq = createMockRequest({
        name: 'R2',
        endpoint: 'https://s3.example.com',
        bucket: 'backup',
        region: 'auto',
        accessKeyId: 'ak',
        secretAccessKey: 'saved-sk',
        prefix: '',
      });
      const addResp = await handleSaveS3Config(addReq, env);
      const addData = await addResp.json();

      mockAwsFetch
        .mockResolvedValueOnce({ ok: true, status: 200, statusText: 'OK' })
        .mockResolvedValueOnce({ ok: true, status: 200, statusText: 'OK' });

      const request = createMockRequest({
        id: addData.id,
        name: 'R2',
        endpoint: 'https://s3.example.com',
        bucket: 'backup',
        region: 'auto',
        accessKeyId: 'ak',
        secretAccessKey: '',
        prefix: '',
      });

      const response = await handleTestS3(request, env);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
    });

    it('無 id 且金鑰為空時應返回 400（不得回退已儲存憑據）', async () => {
      // 先儲存一個設定（確保 KV 中有憑據可被誤用）
      await handleSaveS3Config(
        createMockRequest({
          name: 'R2',
          endpoint: 'https://s3.example.com',
          bucket: 'backup',
          region: 'auto',
          accessKeyId: 'ak',
          secretAccessKey: 'saved-sk',
          prefix: '',
        }),
        env,
      );

      // 不帶 id、金鑰為空 → 必須 400，不能回退使用已儲存的金鑰
      const request = createMockRequest({
        name: 'Other',
        endpoint: 'https://evil.example.com',
        bucket: 'evil-bucket',
        region: 'auto',
        accessKeyId: 'attacker-ak',
        secretAccessKey: '',
        prefix: '',
      });

      const response = await handleTestS3(request, env);
      expect(response.status).toBe(400);
    });
  });

  // ==================== handleToggleS3 ====================
  describe('handleToggleS3', () => {
    it('應成功啟用/停用目標', async () => {
      // 先新增
      const addReq = createMockRequest({
        name: 'R2',
        endpoint: 'https://s3.example.com',
        bucket: 'backup',
        region: 'auto',
        accessKeyId: 'ak',
        secretAccessKey: 'sk',
        prefix: '',
      });
      const addResp = await handleSaveS3Config(addReq, env);
      const addData = await addResp.json();

      // 停用
      const toggleReq = createMockRequest(
        { id: addData.id, enabled: false },
        'POST',
        'https://example.com/api/s3/toggle',
      );
      const response = await handleToggleS3(toggleReq, env);
      const data = await response.json();

      expect(response.status).toBe(200);
      expect(data.success).toBe(true);
      expect(data.message).toBe('已停用');
    });

    it('不存在的 id 應返回 404', async () => {
      const request = createMockRequest(
        { id: 'non-existent', enabled: false },
        'POST',
        'https://example.com/api/s3/toggle',
      );
      const response = await handleToggleS3(request, env);

      expect(response.status).toBe(404);
    });
  });
});
