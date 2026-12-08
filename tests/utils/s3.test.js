/**
 * S3 工具模組單元測試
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
  pushToAllS3,
  getS3Configs,
  saveS3Configs,
  saveS3SingleConfig,
  deleteS3SingleConfig,
  getS3Status,
  getS3Config,
  saveS3Config,
  pushToS3,
  testS3Connection,
} from '../../src/utils/s3.js';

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

describe('S3 Utils Module (Multi-Destination)', () => {
  let env;

  beforeEach(() => {
    env = createMockEnv();
    vi.clearAllMocks();
    mockAwsFetch.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // ==================== getS3Configs ====================
  describe('getS3Configs', () => {
    it('未設定時應返回空陣列', async () => {
      const configs = await getS3Configs(env);
      expect(configs).toEqual([]);
    });

    it('應讀取新格式設定陣列', async () => {
      const testConfigs = [
        {
          id: 'uuid-1',
          name: 'R2',
          enabled: true,
          endpoint: 'https://r2.example.com',
          bucket: 'backup',
          region: 'auto',
          accessKeyId: 'ak',
          secretAccessKey: 'sk',
          prefix: '2fa/',
        },
      ];
      await env.SECRETS_KV.put('s3_configs', JSON.stringify(testConfigs));

      const configs = await getS3Configs(env);
      expect(configs).toEqual(testConfigs);
      expect(configs.length).toBe(1);
    });

    it('應自動遷移舊格式到新格式', async () => {
      const oldConfig = {
        endpoint: 'https://s3.example.com',
        bucket: 'backup',
        region: 'us-east-1',
        accessKeyId: 'old-ak',
        secretAccessKey: 'old-sk',
        prefix: 'old/',
      };
      await env.SECRETS_KV.put('s3_config', JSON.stringify(oldConfig));
      await env.SECRETS_KV.put(
        's3_last_success',
        JSON.stringify({ backupKey: 'test.json', timestamp: '2026-01-01T00:00:00Z' }),
      );

      const configs = await getS3Configs(env);

      expect(configs.length).toBe(1);
      expect(configs[0].endpoint).toBe('https://s3.example.com');
      expect(configs[0].bucket).toBe('backup');
      expect(configs[0].name).toBe('S3');
      expect(configs[0].enabled).toBe(true);
      expect(configs[0].id).toBeTruthy();

      // 舊 key 應被刪除
      expect(await env.SECRETS_KV.get('s3_config')).toBeNull();
      expect(await env.SECRETS_KV.get('s3_last_success')).toBeNull();

      // 新格式應已儲存
      const saved = await env.SECRETS_KV.get('s3_configs');
      expect(saved).toBeTruthy();

      // 狀態應遷移到新 key
      const status = await env.SECRETS_KV.get(`s3_status_${configs[0].id}`, 'json');
      expect(status.lastSuccess.backupKey).toBe('test.json');
    });

    it('KV 讀取失敗時應丟擲錯誤', async () => {
      env.SECRETS_KV.get = vi.fn().mockRejectedValue(new Error('KV error'));

      await expect(getS3Configs(env)).rejects.toThrow('KV error');
    });
  });

  // ==================== saveS3SingleConfig ====================
  describe('saveS3SingleConfig', () => {
    it('應成功新增設定', async () => {
      const config = {
        name: 'TestR2',
        endpoint: 'https://r2.example.com',
        bucket: 'backup',
        region: 'auto',
        accessKeyId: 'ak',
        secretAccessKey: 'sk',
        prefix: '2fa/',
      };

      const result = await saveS3SingleConfig(env, config);

      expect(result.success).toBe(true);
      expect(result.id).toBeTruthy();

      const configs = await getS3Configs(env);
      expect(configs.length).toBe(1);
      expect(configs[0].name).toBe('TestR2');
      expect(configs[0].enabled).toBe(true);
      expect(configs[0].createdAt).toBeTruthy();
    });

    it('應成功更新已有設定', async () => {
      // 先新增
      const result1 = await saveS3SingleConfig(env, {
        name: 'R2-1',
        endpoint: 'https://r2-1.example.com',
        bucket: 'bucket-1',
        region: 'auto',
        accessKeyId: 'ak-1',
        secretAccessKey: 'sk-1',
        prefix: 'old/',
      });

      // 更新
      const result2 = await saveS3SingleConfig(env, {
        id: result1.id,
        name: 'R2-1-Updated',
        endpoint: 'https://r2-2.example.com',
        bucket: 'bucket-2',
        region: 'us-east-1',
        accessKeyId: 'ak-2',
        secretAccessKey: 'sk-2',
        prefix: 'new/',
      });

      expect(result2.success).toBe(true);

      const configs = await getS3Configs(env);
      expect(configs.length).toBe(1);
      expect(configs[0].name).toBe('R2-1-Updated');
      expect(configs[0].endpoint).toBe('https://r2-2.example.com');
      expect(configs[0].bucket).toBe('bucket-2');
    });

    it('更新不存在的 id 時應返回錯誤', async () => {
      const result = await saveS3SingleConfig(env, {
        id: 'non-existent',
        name: 'Test',
        endpoint: 'https://s3.example.com',
        bucket: 'bucket',
        region: 'auto',
        accessKeyId: 'ak',
        secretAccessKey: 'sk',
        prefix: '',
      });

      expect(result.success).toBe(false);
    });
  });

  // ==================== deleteS3SingleConfig ====================
  describe('deleteS3SingleConfig', () => {
    it('應成功刪除設定和狀態', async () => {
      const result = await saveS3SingleConfig(env, {
        name: 'ToDelete',
        endpoint: 'https://s3.example.com',
        bucket: 'bucket',
        region: 'auto',
        accessKeyId: 'ak',
        secretAccessKey: 'sk',
        prefix: '',
      });

      await env.SECRETS_KV.put(`s3_status_${result.id}`, JSON.stringify({ lastSuccess: {} }));

      const deleteResult = await deleteS3SingleConfig(env, result.id);
      expect(deleteResult.success).toBe(true);

      const configs = await getS3Configs(env);
      expect(configs.length).toBe(0);

      const status = await env.SECRETS_KV.get(`s3_status_${result.id}`);
      expect(status).toBeNull();
    });

    it('刪除不存在的 id 應返回錯誤', async () => {
      const result = await deleteS3SingleConfig(env, 'non-existent');
      expect(result.success).toBe(false);
    });
  });

  // ==================== pushToAllS3 ====================
  describe('pushToAllS3', () => {
    it('無設定時應返回 null', async () => {
      const result = await pushToAllS3('backup_test.json', '{}', env);
      expect(result).toBeNull();
    });

    it('所有目標停用時應返回 null', async () => {
      await saveS3SingleConfig(env, {
        name: 'Disabled',
        endpoint: 'https://s3.example.com',
        bucket: 'bucket',
        region: 'auto',
        accessKeyId: 'ak',
        secretAccessKey: 'sk',
        prefix: '',
      });
      const configs = await getS3Configs(env);
      configs[0].enabled = false;
      await saveS3Configs(env, configs);

      const result = await pushToAllS3('backup_test.json', '{}', env);
      expect(result).toBeNull();
    });

    it('應並行推送到多個啟用的目標', async () => {
      await saveS3SingleConfig(env, {
        name: 'R2-1',
        endpoint: 'https://s3-1.example.com',
        bucket: 'bucket-1',
        region: 'auto',
        accessKeyId: 'ak-1',
        secretAccessKey: 'sk-1',
        prefix: '',
      });
      await saveS3SingleConfig(env, {
        name: 'R2-2',
        endpoint: 'https://s3-2.example.com',
        bucket: 'bucket-2',
        region: 'auto',
        accessKeyId: 'ak-2',
        secretAccessKey: 'sk-2',
        prefix: '',
      });

      mockAwsFetch.mockResolvedValue({
        ok: true,
        status: 200,
        statusText: 'OK',
      });

      const result = await pushToAllS3('backup_test.json', '{}', env);

      expect(result).toBeTruthy();
      expect(result.successCount).toBe(2);
      expect(result.failCount).toBe(0);
      expect(result.results.length).toBe(2);
      expect(mockAwsFetch).toHaveBeenCalledTimes(2);
    });

    it('單目標推送成功時應記錄狀態', async () => {
      const addResult = await saveS3SingleConfig(env, {
        name: 'R2-1',
        endpoint: 'https://s3.example.com',
        bucket: 'bucket',
        region: 'auto',
        accessKeyId: 'ak',
        secretAccessKey: 'sk',
        prefix: 'backup/',
      });

      mockAwsFetch.mockResolvedValue({
        ok: true,
        status: 200,
        statusText: 'OK',
      });

      const result = await pushToAllS3('backup_test.json', '{}', env);

      expect(result.successCount).toBe(1);

      const status = await getS3Status(env, addResult.id);
      expect(status.lastSuccess).toBeTruthy();
      expect(status.lastSuccess.backupKey).toBe('backup_test.json');
      expect(status.lastError).toBeNull();

      const fetchCall = mockAwsFetch.mock.calls[0];
      expect(fetchCall[0]).toBe('https://s3.example.com/bucket/backup/backup_test.json');
    });

    it('應根據備份格式和加密狀態設定上傳 MIME', async () => {
      await saveS3SingleConfig(env, {
        name: 'R2-1',
        endpoint: 'https://s3.example.com',
        bucket: 'bucket',
        region: 'auto',
        accessKeyId: 'ak',
        secretAccessKey: 'sk',
        prefix: 'backup/',
      });

      mockAwsFetch.mockResolvedValue({
        ok: true,
        status: 200,
        statusText: 'OK',
      });

      await pushToAllS3('backup_test.txt', 'otpauth://totp/test', env);
      await pushToAllS3('backup_test.html', 'v1:encrypted-backup', env);

      expect(mockAwsFetch.mock.calls[0][1].headers['Content-Type']).toBe('text/plain;charset=utf-8');
      expect(mockAwsFetch.mock.calls[1][1].headers['Content-Type']).toBe('application/octet-stream');
    });

    it('單目標推送失敗時應記錄錯誤狀態', async () => {
      const addResult = await saveS3SingleConfig(env, {
        name: 'R2-1',
        endpoint: 'https://s3.example.com',
        bucket: 'bucket',
        region: 'auto',
        accessKeyId: 'ak',
        secretAccessKey: 'sk',
        prefix: '',
      });

      mockAwsFetch.mockResolvedValue({
        ok: false,
        status: 403,
        statusText: 'Forbidden',
      });

      const result = await pushToAllS3('backup_test.json', '{}', env);

      expect(result.successCount).toBe(0);
      expect(result.failCount).toBe(1);

      const status = await getS3Status(env, addResult.id);
      expect(status.lastError).toBeTruthy();
      expect(status.lastError.error).toContain('403');
    });
  });

  // ==================== 相容性匯出 ====================
  describe('Backward Compatibility', () => {
    it('getS3Config 應返回第一個設定', async () => {
      await saveS3SingleConfig(env, {
        name: 'R2',
        endpoint: 'https://s3.example.com',
        bucket: 'bucket',
        region: 'auto',
        accessKeyId: 'ak',
        secretAccessKey: 'sk',
        prefix: '',
      });

      const config = await getS3Config(env);
      expect(config).toBeTruthy();
      expect(config.endpoint).toBe('https://s3.example.com');
    });

    it('getS3Config 無設定時應返回 null', async () => {
      const config = await getS3Config(env);
      expect(config).toBeNull();
    });

    it('saveS3Config 應等價於 saveS3SingleConfig', async () => {
      const result = await saveS3Config(env, {
        name: 'R2',
        endpoint: 'https://s3.example.com',
        bucket: 'bucket',
        region: 'auto',
        accessKeyId: 'ak',
        secretAccessKey: 'sk',
        prefix: '',
      });

      expect(result.success).toBe(true);
      expect(result.id).toBeTruthy();
    });

    it('pushToS3 應呼叫多目標推送邏輯', async () => {
      await saveS3SingleConfig(env, {
        name: 'R2',
        endpoint: 'https://s3.example.com',
        bucket: 'bucket',
        region: 'auto',
        accessKeyId: 'ak',
        secretAccessKey: 'sk',
        prefix: '',
      });

      mockAwsFetch.mockResolvedValue({
        ok: true,
        status: 200,
        statusText: 'OK',
      });

      const result = await pushToS3('backup_test.json', '{}', env);
      expect(result.successCount).toBe(1);
    });
  });

  // ==================== testS3Connection ====================
  describe('testS3Connection', () => {
    const testConfig = {
      endpoint: 'https://s3.example.com',
      bucket: 'backup',
      region: 'auto',
      accessKeyId: 'ak',
      secretAccessKey: 'sk',
      prefix: '',
    };

    it('List + Put 成功時應返回連線成功', async () => {
      mockAwsFetch
        .mockResolvedValueOnce({ ok: true, status: 200, statusText: 'OK' })
        .mockResolvedValueOnce({ ok: true, status: 200, statusText: 'OK' });

      const result = await testS3Connection(testConfig);
      expect(result.success).toBe(true);
      expect(mockAwsFetch).toHaveBeenCalledTimes(2);
    });

    it('認證失敗（403）應返回錯誤', async () => {
      mockAwsFetch.mockResolvedValueOnce({
        ok: false,
        status: 403,
        statusText: 'Forbidden',
      });

      const result = await testS3Connection(testConfig);
      expect(result.success).toBe(false);
      expect(result.message).toContain('認證失敗');
    });

    it('連線超時應返回超時錯誤', async () => {
      const abortError = new Error('The operation was aborted');
      abortError.name = 'AbortError';
      mockAwsFetch.mockRejectedValueOnce(abortError);

      const result = await testS3Connection(testConfig);
      expect(result.success).toBe(false);
      expect(result.message).toContain('超時');
    });

    it('寫入階段超時應返回寫入超時錯誤', async () => {
      const abortError = new Error('The operation was aborted');
      abortError.name = 'AbortError';

      mockAwsFetch
        .mockResolvedValueOnce({ ok: true, status: 200, statusText: 'OK' })
        .mockRejectedValueOnce(abortError);

      const result = await testS3Connection(testConfig);
      expect(result.success).toBe(false);
      expect(result.message).toContain('寫入測試超時');
    });
  });
});
