/**
 * Backup 備份系統測試
 * 測試智慧備份、防抖機制、加密、自動清理
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  BackupManager,
  BACKUP_CONFIG,
  getBackupManager,
  triggerBackup,
  executeImmediateBackup,
  sanitizeMaxBackups
} from '../../src/utils/backup.js';
import { generateBackupKey } from '../../src/utils/backup-format.js';

// ==================== Mock 模組 ====================

// Mock encryption
vi.mock('../../src/utils/encryption.js', () => ({
  encryptData: vi.fn(async (data, env) => {
    return JSON.stringify({ encrypted: true, data });
  })
}));

// Mock logger
vi.mock('../../src/utils/logger.js', () => ({
  getLogger: vi.fn((env) => ({
    info: vi.fn(),
    debug: vi.fn(),
    warn: vi.fn(),
    error: vi.fn()
  }))
}));

// Mock monitoring
vi.mock('../../src/utils/monitoring.js', () => ({
  getMonitoring: vi.fn((env) => ({
    getPerformanceMonitor: () => ({
      recordMetric: vi.fn()
    }),
    getErrorMonitor: () => ({
      captureError: vi.fn()
    })
  }))
}));

// Mock webdav
vi.mock('../../src/utils/webdav.js', () => ({
  pushToAllWebDAV: vi.fn(async () => ({ success: true }))
}));

// Mock OneDrive
vi.mock('../../src/utils/onedrive.js', () => ({
  pushToAllOneDrive: vi.fn(async () => ({ success: true }))
}));

// Mock Google Drive
vi.mock('../../src/utils/gdrive.js', () => ({
  pushToAllGoogleDrive: vi.fn(async () => ({ success: true }))
}));

// ==================== Mock 工具 ====================

/**
 * 建立 Mock Environment
 */
function createMockEnv({ withEncryption = true } = {}) {
  return {
    SECRETS_KV: {
      get: vi.fn(async (key) => null),
      put: vi.fn(async (key, value) => {}),
      delete: vi.fn(async (key) => {}),
      list: vi.fn(async () => ({ keys: [] }))
    },
    ENCRYPTION_KEY: withEncryption ? 'test-encryption-key-32-bytes-base64' : undefined
  };
}

/**
 * 建立測試金鑰資料
 */
function createTestSecrets(count = 3) {
  const validSecrets = [
    'JBSWY3DPEHPK3PXP',
    'NB2W45DFOIZA====',
    'ONSWG4TFOQ======',
    'MFRGGZDFMZTWQ2LK',
    'KRSXG5DSNFXGOIDB'
  ];
  return Array.from({ length: count }, (_, i) => ({
    id: `secret-${i + 1}`,
    name: `Test ${i + 1}`,
    secret: validSecrets[i % validSecrets.length]
  }));
}

/**
 * 等待指定時間
 */
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function flushAsyncWork() {
  await Promise.resolve();
  await vi.advanceTimersByTimeAsync(0);
}

async function waitForCondition(predicate, attempts = 20) {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    if (predicate()) {
      return;
    }
    await flushAsyncWork();
  }

  throw new Error('Condition was not met in time');
}

function countBackupPutCalls(kv) {
  return kv.put.mock.calls.filter(
    ([key]) => String(key).startsWith('backup_') && String(key) !== 'backup_index_state_v1'
  ).length;
}

function countBackupDeleteCalls(kv) {
  return kv.delete.mock.calls.filter(
    ([key]) => String(key).startsWith('backup_') && String(key) !== 'backup_index_state_v1'
  ).length;
}

function countBackupIndexDeleteCalls(kv) {
  return kv.delete.mock.calls.filter(([key]) => String(key).startsWith('backupidx_')).length;
}

// ==================== 測試套件 ====================

describe('Backup System', () => {

  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  describe('BACKUP_CONFIG', () => {
    it('應該有正確的設定值', () => {
      expect(BACKUP_CONFIG.MAX_BACKUPS).toBe(100);
      expect(BACKUP_CONFIG.AUTO_CLEANUP_ENABLED).toBe(true);
      expect(BACKUP_CONFIG.EVENT_DRIVEN_ENABLED).toBe(true);
      expect(BACKUP_CONFIG.SCHEDULED_BACKUP_ENABLED).toBe(true);
    });
  });

  describe('sanitizeMaxBackups', () => {
    it('合法整數應原樣返回', () => {
      expect(sanitizeMaxBackups(0)).toBe(0);
      expect(sanitizeMaxBackups(50)).toBe(50);
      expect(sanitizeMaxBackups(1000)).toBe(1000);
    });

    it('負數應回退預設值', () => {
      expect(sanitizeMaxBackups(-1)).toBe(100);
    });

    it('超範圍應回退預設值', () => {
      expect(sanitizeMaxBackups(1001)).toBe(100);
    });

    it('小數應回退預設值', () => {
      expect(sanitizeMaxBackups(3.5)).toBe(100);
    });

    it('非數字類型應回退預設值', () => {
      expect(sanitizeMaxBackups(null)).toBe(100);
      expect(sanitizeMaxBackups(undefined)).toBe(100);
      expect(sanitizeMaxBackups('50')).toBe(100);
      expect(sanitizeMaxBackups(NaN)).toBe(100);
    });
  });

  describe('BackupManager - 建構函式', () => {
    it('應該正確初始化', () => {
      const env = createMockEnv();
      const manager = new BackupManager(env);

      expect(manager.env).toBe(env);
      expect(manager.backupInProgress).toBe(false);
      expect(manager.pendingSecrets).toBeNull();
      expect(manager.pendingReason).toBeNull();
      expect(manager.logger).toBeDefined();
    });
  });

  describe('併發控制 - 佇列機制', () => {
    it('首次觸發應該立即執行', async () => {
      const env = createMockEnv();
      const manager = new BackupManager(env);
      const secrets = createTestSecrets(1);

      const result = await manager.triggerBackup(secrets, { reason: 'test' });

      expect(result.success).toBe(true);
    });

    it('備份進行中時應該暫存資料', async () => {
      const env = createMockEnv();
      const manager = new BackupManager(env);
      const secrets = createTestSecrets(1);

      manager.backupInProgress = true;

      const result = await manager.triggerBackup(secrets, { reason: 'test' });

      expect(result).toMatchObject({ queued: true });
      expect(manager.pendingSecrets).toEqual(secrets);
    });

    it('立即備份在已有備份進行中時應該等待補償備份完成', async () => {
      const env = createMockEnv();
      const manager = new BackupManager(env);
      const firstSecrets = createTestSecrets(1);
      const queuedSecrets = createTestSecrets(2);
      const originalPut = env.SECRETS_KV.put;
      let releaseFirstBackupWrite;
      let firstBackupBlocked = true;

      env.SECRETS_KV.put = vi.fn(async (key, value) => {
        if (firstBackupBlocked && String(key).startsWith('backup_') && !String(key).startsWith('backupidx_')) {
          firstBackupBlocked = false;
          await new Promise((resolve) => {
            releaseFirstBackupWrite = resolve;
          });
        }

        return originalPut(key, value);
      });

      const firstBackupPromise = manager.executeBackup(firstSecrets, 'first');
      await flushAsyncWork();

      let immediateResolved = false;
      const immediatePromise = manager.triggerBackup(queuedSecrets, { reason: 'restore', immediate: true }).then((result) => {
        immediateResolved = true;
        return result;
      });

      await flushAsyncWork();
      expect(immediateResolved).toBe(false);
      expect(manager.pendingSecrets).toEqual(queuedSecrets);

      expect(typeof releaseFirstBackupWrite).toBe('function');
      releaseFirstBackupWrite();
      await firstBackupPromise;

      const queuedResult = await immediatePromise;
      expect(immediateResolved).toBe(true);
      expect(queuedResult.success).toBe(true);
      expect(manager.pendingSecrets).toBeNull();
    });

    it('新的立即備份應該淘汰更早的延遲快照並優先執行', async () => {
      const env = createMockEnv();
      const manager = new BackupManager(env);
      const deferredSecrets = createTestSecrets(1);
      const immediateSecrets = createTestSecrets(2);

      manager.backupInProgress = true;

      const deferredPromise = manager._queuePendingBackup(deferredSecrets, {
        reason: 'secret-added',
        waitForCompletion: true
      });
      const immediatePromise = manager._queuePendingBackup(immediateSecrets, {
        reason: 'backup-restored',
        immediate: true
      });

      await expect(deferredPromise).resolves.toMatchObject({
        queued: true,
        superseded: true,
        reason: 'secret-added',
        supersededBy: 'backup-restored'
      });

      await flushAsyncWork();
      expect(env.SECRETS_KV.delete).toHaveBeenCalledWith('pending_backup_hash');
      expect(manager.pendingBackups).toHaveLength(1);
      expect(manager.pendingBackups[0]).toMatchObject({
        reason: 'backup-restored',
        exact: true,
        secrets: immediateSecrets
      });
      expect(manager.pendingSecrets).toEqual(immediateSecrets);
      expect(manager.pendingReason).toBe('backup-restored');

      const nextPendingBackup = manager._dequeuePendingBackup();
      expect(nextPendingBackup).toMatchObject({
        reason: 'backup-restored',
        exact: true,
        secrets: immediateSecrets
      });

      manager._resolveCompletionHandles(nextPendingBackup.completionHandles, { success: true });
      await expect(immediatePromise).resolves.toMatchObject({ success: true });
    });

    it('暫存資料應該在備份完成後執行', async () => {
      const env = createMockEnv();
      const manager = new BackupManager(env);
      const secrets1 = createTestSecrets(1);
      const secrets2 = createTestSecrets(2);

      // Spy on executeBackup
      const executeSpy = vi.spyOn(manager, 'executeBackup');

      // Start first backup; while it runs, queue a second
      const firstPromise = manager.executeBackup(secrets1, 'first');

      // Simulate queuing during backup
      manager.pendingSecrets = secrets2;
      manager.pendingReason = 'queued';

      await firstPromise;

      // The finally block should trigger a compensating backup
      // Wait for async compensating backup
      await vi.advanceTimersByTimeAsync(0);

      expect(executeSpy).toHaveBeenCalledTimes(2);
    });

    it('補償備份應該複用暫存的 ctx 並觸發 waitUntil', async () => {
      const { pushToAllWebDAV } = await import('../../src/utils/webdav.js');
      pushToAllWebDAV.mockResolvedValue({ success: true });

      const env = createMockEnv();
      const manager = new BackupManager(env);
      const secrets1 = createTestSecrets(1);
      const secrets2 = createTestSecrets(2);
      const ctx = { waitUntil: vi.fn() };

      // Start first backup (with ctx)
      const firstPromise = manager.executeBackup(secrets1, 'first', ctx);

      // Simulate queuing during backup — stash ctx alongside data
      manager.pendingSecrets = secrets2;
      manager.pendingReason = 'queued';
      manager.pendingCtx = ctx;

      // First backup's waitUntil call count before compensating
      await firstPromise;
      const callsAfterFirst = ctx.waitUntil.mock.calls.length;
      expect(callsAfterFirst).toBeGreaterThanOrEqual(4);

      // Wait for the compensating backup to schedule all remote pushes
      await waitForCondition(() => ctx.waitUntil.mock.calls.length >= 8);

      // Both the original and compensating backups should schedule all remote pushes
      expect(ctx.waitUntil.mock.calls.length).toBeGreaterThanOrEqual(8);
      // Each waitUntil call receives a Promise
      ctx.waitUntil.mock.calls.forEach(([arg]) => {
        expect(arg).toBeInstanceOf(Promise);
      });
    });
  });

  describe('executeBackup - 執行備份', () => {
    it('應該成功執行備份（帶加密）', async () => {
      const env = createMockEnv();
      const manager = new BackupManager(env);
      const secrets = createTestSecrets(3);

      const result = await manager.executeBackup(secrets, 'manual');

      expect(result).toMatchObject({
        success: true,
        backupKey: expect.stringContaining('backup_'),
        secretCount: 3,
        encrypted: true,
        duration: expect.any(Number)
      });
      expect(countBackupPutCalls(env.SECRETS_KV)).toBe(1);
      expect(manager.logger.info).toHaveBeenCalledWith(
        expect.stringContaining('備份完成'),
        expect.any(Object)
      );
    });

    it('應該成功執行備份（無加密）', async () => {
      const env = createMockEnv({ withEncryption: false });
      const manager = new BackupManager(env);
      const secrets = createTestSecrets(3);

      const result = await manager.executeBackup(secrets, 'manual');

      expect(result.encrypted).toBe(false);
      expect(manager.logger.warn).toHaveBeenCalledWith(
        expect.stringContaining('明文儲存')
      );
    });

    it('空金鑰列表應該返回 null', async () => {
      const env = createMockEnv();
      const manager = new BackupManager(env);

      const result = await manager.executeBackup([], 'manual');

      expect(result).toBeNull();
      expect(manager.logger.info).toHaveBeenCalledWith(
        expect.stringContaining('無金鑰需要備份')
      );
    });

    it('null 金鑰應該返回 null', async () => {
      const env = createMockEnv();
      const manager = new BackupManager(env);

      const result = await manager.executeBackup(null, 'manual');

      expect(result).toBeNull();
    });

    it('應忽略備份索引狀態鍵，不把它當作真實備份清理', async () => {
      const env = createMockEnv();
      const manager = new BackupManager(env);

      env.SECRETS_KV.get.mockImplementation(async (key) => {
        if (key === 'settings') return JSON.stringify({ maxBackups: 1 });
        return null;
      });
      env.SECRETS_KV.list.mockResolvedValueOnce({
        keys: [
          { name: 'backup_index_state_v1' },
          { name: 'backup_2024-01-01_12-00-00.json' },
          { name: 'backup_2024-01-02_12-00-00.json' }
        ]
      });

      await manager._cleanupOldBackupsAsync();

      expect(env.SECRETS_KV.delete).toHaveBeenCalledWith('backup_2024-01-01_12-00-00.json');
      expect(env.SECRETS_KV.delete).not.toHaveBeenCalledWith('backup_index_state_v1');
      expect(countBackupDeleteCalls(env.SECRETS_KV)).toBe(1);
    });

    it('檢測到無效金鑰條目時應拒絕生成備份', async () => {
      const env = createMockEnv();
      const manager = new BackupManager(env);
      const secrets = [
        ...createTestSecrets(1),
        {
          id: 'broken-secret',
          name: 'Broken entry',
          secret: '   '
        }
      ];

      await expect(manager.executeBackup(secrets, 'manual')).rejects.toThrow('備份包含無效金鑰');
      expect(env.SECRETS_KV.put).not.toHaveBeenCalled();
    });

    it('檢測到非法 Base32 金鑰時應拒絕生成手動備份', async () => {
      const env = createMockEnv();
      const manager = new BackupManager(env);
      const secrets = [
        ...createTestSecrets(1),
        {
          id: 'broken-secret',
          name: 'Broken entry',
          secret: '***'
        }
      ];

      await expect(manager.executeBackup(secrets, 'manual')).rejects.toThrow('備份包含無效金鑰');
      expect(env.SECRETS_KV.put).not.toHaveBeenCalled();
    });

    it('應該設定 backupInProgress 標誌', async () => {
      const env = createMockEnv();
      const manager = new BackupManager(env);
      const secrets = createTestSecrets(1);

      expect(manager.backupInProgress).toBe(false);

      const promise = manager.executeBackup(secrets, 'test');

      // 備份進行中
      expect(manager.backupInProgress).toBe(true);

      await promise;

      // 備份完成後
      expect(manager.backupInProgress).toBe(false);
    });

    it('應該在備份完成後重置 backupInProgress', async () => {
      const env = createMockEnv();
      const manager = new BackupManager(env);
      const secrets = createTestSecrets(1);

      await manager.executeBackup(secrets, 'test');

      expect(manager.backupInProgress).toBe(false);
    });

    it('應該建立正確的備份資料結構', async () => {
      const { encryptData } = await import('../../src/utils/encryption.js');
      const env = createMockEnv();
      const manager = new BackupManager(env);
      const secrets = createTestSecrets(2);

      await manager.executeBackup(secrets, 'manual');

      expect(encryptData).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'formatted-backup',
          format: 'json',
          timestamp: expect.any(String),
          count: 2,
          reason: 'manual',
          content: expect.any(String)
        }),
        env
      );
    });

    it('應該記錄效能指標', async () => {
      const mockPerformanceMonitor = {
        recordMetric: vi.fn()
      };
      const mockMonitoring = {
        getPerformanceMonitor: vi.fn(() => mockPerformanceMonitor),
        getErrorMonitor: vi.fn()
      };

      const { getMonitoring } = await import('../../src/utils/monitoring.js');
      getMonitoring.mockReturnValue(mockMonitoring);

      const env = createMockEnv();
      const manager = new BackupManager(env);
      const secrets = createTestSecrets(1);

      await manager.executeBackup(secrets, 'test');

      expect(mockPerformanceMonitor.recordMetric).toHaveBeenCalledWith(
        'backup_duration',
        expect.any(Number),
        'ms',
        expect.objectContaining({
          reason: 'test',
          encrypted: true,
          count: 1
        })
      );
    });

    it('應該非同步清理舊備份', async () => {
      const env = createMockEnv();
      const manager = new BackupManager(env);
      const secrets = createTestSecrets(1);

      // Spy on the cleanup method
      const cleanupSpy = vi.spyOn(manager, '_cleanupOldBackupsAsync').mockResolvedValue();

      await manager.executeBackup(secrets, 'test');

      expect(cleanupSpy).toHaveBeenCalled();
    });

    it('備份失敗時應該丟擲錯誤', async () => {
      const env = createMockEnv();
      env.SECRETS_KV.put.mockRejectedValueOnce(new Error('KV put failed'));

      const manager = new BackupManager(env);
      const secrets = createTestSecrets(1);

      await expect(
        manager.executeBackup(secrets, 'test')
      ).rejects.toThrow('KV put failed');

      expect(manager.logger.error).toHaveBeenCalledWith(
        expect.stringContaining('備份失敗'),
        expect.any(Object),
        expect.any(Error)
      );
    });

    it('備份失敗時應該重置 backupInProgress', async () => {
      const env = createMockEnv();
      env.SECRETS_KV.put.mockRejectedValueOnce(new Error('KV error'));

      const manager = new BackupManager(env);
      const secrets = createTestSecrets(1);

      await expect(
        manager.executeBackup(secrets, 'test')
      ).rejects.toThrow();

      expect(manager.backupInProgress).toBe(false);
    });

    it('備份失敗時應該捕獲錯誤到監控系統', async () => {
      const mockErrorMonitor = {
        captureError: vi.fn()
      };
      const mockMonitoring = {
        getPerformanceMonitor: vi.fn(),
        getErrorMonitor: vi.fn(() => mockErrorMonitor)
      };

      const { getMonitoring } = await import('../../src/utils/monitoring.js');
      getMonitoring.mockReturnValue(mockMonitoring);

      const env = createMockEnv();
      env.SECRETS_KV.put.mockRejectedValueOnce(new Error('Test error'));

      const manager = new BackupManager(env);
      const secrets = createTestSecrets(1);

      await expect(
        manager.executeBackup(secrets, 'test')
      ).rejects.toThrow();

      expect(mockErrorMonitor.captureError).toHaveBeenCalledWith(
        expect.any(Error),
        expect.objectContaining({ operation: 'backup', reason: 'test' })
      );
    });
  });

  describe('triggerBackup - 事件驅動備份', () => {
    it('應該立即執行備份（首次）', async () => {
      const env = createMockEnv();
      const manager = new BackupManager(env);
      const secrets = createTestSecrets(2);

      const result = await manager.triggerBackup(secrets, { reason: 'test' });

      expect(result).toMatchObject({
        success: true,
        secretCount: 2
      });
      expect(manager.logger.info).toHaveBeenCalledWith(
        expect.stringContaining('備份觸發請求'),
        expect.any(Object)
      );
    });

    it('備份進行中時應該暫存並返回 queued', async () => {
      const env = createMockEnv();
      const manager = new BackupManager(env);
      const secrets = createTestSecrets(1);

      // 設定備份進行中
      manager.backupInProgress = true;

      const result = await manager.triggerBackup(secrets, { reason: 'test' });

      expect(result).toMatchObject({ queued: true });
      expect(manager.pendingSecrets).toEqual(secrets);
      expect(manager.logger.debug).toHaveBeenCalledWith(
        expect.stringContaining('備份已在進行中')
      );
    });

    it('事件驅動未啟用時應該跳過', async () => {
      // 臨時停用事件驅動備份
      const originalConfig = BACKUP_CONFIG.EVENT_DRIVEN_ENABLED;
      BACKUP_CONFIG.EVENT_DRIVEN_ENABLED = false;

      const env = createMockEnv();
      const manager = new BackupManager(env);
      const secrets = createTestSecrets(1);

      const result = await manager.triggerBackup(secrets, { reason: 'test' });

      expect(result).toBeNull();
      expect(manager.logger.warn).toHaveBeenCalledWith(
        expect.stringContaining('事件驅動備份未啟用'),
        expect.any(Object)
      );

      // 恢復設定
      BACKUP_CONFIG.EVENT_DRIVEN_ENABLED = originalConfig;
    });

    it('immediate=true 在事件驅動未啟用時仍應執行', async () => {
      const originalConfig = BACKUP_CONFIG.EVENT_DRIVEN_ENABLED;
      BACKUP_CONFIG.EVENT_DRIVEN_ENABLED = false;

      const env = createMockEnv();
      const manager = new BackupManager(env);
      const secrets = createTestSecrets(1);

      const result = await manager.triggerBackup(secrets, {
        immediate: true,
        reason: 'forced'
      });

      // immediate bypasses the EVENT_DRIVEN_ENABLED check
      expect(result).toMatchObject({
        success: true,
        secretCount: 1
      });

      BACKUP_CONFIG.EVENT_DRIVEN_ENABLED = originalConfig;
    });

    it('連續觸發不在進行中時應該每次都立即執行', async () => {
      const env = createMockEnv();
      const manager = new BackupManager(env);
      const secrets = createTestSecrets(1);

      const result1 = await manager.triggerBackup(secrets, { reason: 'first' });
      expect(result1.success).toBe(true);

      const result2 = await manager.triggerBackup(secrets, { reason: 'second' });
      expect(result2.success).toBe(true);

      // Both executed immediately (no debounce)
      expect(countBackupPutCalls(env.SECRETS_KV)).toBe(2);
    });
  });

  describe('generateBackupKey - 備份檔名生成', () => {
    it('應該生成正確格式的備份檔名', () => {
      const env = createMockEnv();
      const manager = new BackupManager(env);

      const key = generateBackupKey('json', { includeUtcMarker: true });

      // 格式: backup_YYYY-MM-DD_HH-MM-SS-mmm-UTC-xxxx.json（含毫秒和UTC標記）
      expect(key).toMatch(/^backup_\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}-\d{3}-UTC-[a-z0-9]{4}\.json$/);
    });

    it('應該包含當前日期和時間', () => {
      const env = createMockEnv();
      const manager = new BackupManager(env);

      const now = new Date();
      const key = generateBackupKey('json', { includeUtcMarker: true, now });

      const dateStr = now.toISOString().split('T')[0];
      expect(key).toContain(dateStr);
    });

    it('連續生成的檔名應該不同', () => {
      const env = createMockEnv();
      const manager = new BackupManager(env);

      const key1 = generateBackupKey('json', { includeUtcMarker: true });

      // 等待1秒
      vi.advanceTimersByTime(1000);

      const key2 = generateBackupKey('json', { includeUtcMarker: true });

      expect(key1).not.toBe(key2);
    });
  });

  describe('_cleanupOldBackupsAsync - 清理舊備份', () => {
    it('備份數量未超過限制時不應清理', async () => {
      const env = createMockEnv();
      const manager = new BackupManager(env);

      // Mock 50個備份檔案（未超過100）
      const mockKeys = Array.from({ length: 50 }, (_, i) => ({
        name: `backup_2024-01-${String(i + 1).padStart(2, '0')}_12-00-00.json`
      }));
      env.SECRETS_KV.list.mockResolvedValueOnce({ keys: mockKeys });

      await manager._cleanupOldBackupsAsync();

      expect(env.SECRETS_KV.delete).not.toHaveBeenCalled();
      expect(manager.logger.debug).toHaveBeenCalledWith(
        expect.stringContaining('備份檔案數量正常'),
        expect.any(Object)
      );
    });

    it('備份數量超過限制時應該清理', async () => {
      const env = createMockEnv();
      const manager = new BackupManager(env);

      // Mock 150個備份檔案（超過100）
      const mockKeys = Array.from({ length: 150 }, (_, i) => ({
        name: `backup_2024-01-01_${String(i).padStart(2, '0')}-00-00.json`
      }));
      env.SECRETS_KV.list.mockResolvedValueOnce({ keys: mockKeys });

      await manager._cleanupOldBackupsAsync();

      // 應該刪除50箇舊備份
      expect(countBackupDeleteCalls(env.SECRETS_KV)).toBe(50);
      expect(countBackupIndexDeleteCalls(env.SECRETS_KV)).toBe(50);
      expect(manager.logger.info).toHaveBeenCalledWith(
        expect.stringContaining('舊備份清理完成'),
        expect.any(Object)
      );
    });

    it('應該按檔名排序並保留最新的備份', async () => {
      const env = createMockEnv();
      const manager = new BackupManager(env);

      const mockKeys = [
        { name: 'backup_2024-01-01_12-00-00.json' },  // 舊
        { name: 'backup_2024-01-03_12-00-00.json' },  // 最新
        { name: 'backup_2024-01-02_12-00-00.json' }   // 中間
      ];
      env.SECRETS_KV.list.mockResolvedValueOnce({ keys: mockKeys });

      // 通過 KV 設定限制為1，只保留最新的
      env.SECRETS_KV.get.mockImplementation(async (key) => {
        if (key === 'settings') return JSON.stringify({ maxBackups: 1 });
        return null;
      });

      await manager._cleanupOldBackupsAsync();

      // 應該刪除2箇舊備份
      expect(env.SECRETS_KV.delete).toHaveBeenCalledWith('backup_2024-01-01_12-00-00.json');
      expect(env.SECRETS_KV.delete).toHaveBeenCalledWith('backup_2024-01-02_12-00-00.json');
      expect(env.SECRETS_KV.delete).not.toHaveBeenCalledWith('backup_2024-01-03_12-00-00.json');
    });

    it('應該從 KV 設定讀取使用者自定義的 maxBackups', async () => {
      const env = createMockEnv();
      const manager = new BackupManager(env);

      // 使用者設定 maxBackups 為 2
      env.SECRETS_KV.get.mockImplementation(async (key) => {
        if (key === 'settings') return JSON.stringify({ maxBackups: 2 });
        return null;
      });

      const mockKeys = Array.from({ length: 5 }, (_, i) => ({
        name: `backup_2024-01-0${i + 1}_12-00-00.json`
      }));
      env.SECRETS_KV.list.mockResolvedValueOnce({ keys: mockKeys });

      await manager._cleanupOldBackupsAsync();

      // 保留最新2個，刪除3個
      expect(countBackupDeleteCalls(env.SECRETS_KV)).toBe(3);
    });

    it('maxBackups 設為 0 時不應清理', async () => {
      const env = createMockEnv();
      const manager = new BackupManager(env);

      env.SECRETS_KV.get.mockImplementation(async (key) => {
        if (key === 'settings') return JSON.stringify({ maxBackups: 0 });
        return null;
      });

      await manager._cleanupOldBackupsAsync();

      expect(env.SECRETS_KV.list).not.toHaveBeenCalled();
      expect(env.SECRETS_KV.delete).not.toHaveBeenCalled();
    });

    it('KV 設定讀取失敗時應回退到預設值', async () => {
      const env = createMockEnv();
      const manager = new BackupManager(env);

      env.SECRETS_KV.get.mockImplementation(async (key) => {
        if (key === 'settings') throw new Error('KV read error');
        return null;
      });

      // 50 個備份，預設 100，不應清理
      const mockKeys = Array.from({ length: 50 }, (_, i) => ({
        name: `backup_2024-01-${String(i + 1).padStart(2, '0')}_12-00-00.json`
      }));
      env.SECRETS_KV.list.mockResolvedValueOnce({ keys: mockKeys });

      await manager._cleanupOldBackupsAsync();

      expect(env.SECRETS_KV.delete).not.toHaveBeenCalled();
    });

    it('KV 中 maxBackups 為非法值時應回退到預設值', async () => {
      const env = createMockEnv();
      const manager = new BackupManager(env);

      // KV 被手工寫入負數
      env.SECRETS_KV.get.mockImplementation(async (key) => {
        if (key === 'settings') return JSON.stringify({ maxBackups: -5 });
        return null;
      });

      // 50 個備份，回退預設 100，不應清理
      const mockKeys = Array.from({ length: 50 }, (_, i) => ({
        name: `backup_2024-01-${String(i + 1).padStart(2, '0')}_12-00-00.json`
      }));
      env.SECRETS_KV.list.mockResolvedValueOnce({ keys: mockKeys });

      await manager._cleanupOldBackupsAsync();

      expect(env.SECRETS_KV.delete).not.toHaveBeenCalled();
    });

    it('應該只清理 backup_ 開頭的檔案', async () => {
      const env = createMockEnv();
      const manager = new BackupManager(env);

      const mockKeys = [
        { name: 'backup_2024-01-01_12-00-00.json' },
        { name: 'secrets' },  // 非備份檔案
        { name: 'other_file.json' }  // 非備份檔案
      ];
      env.SECRETS_KV.list.mockResolvedValueOnce({ keys: mockKeys });

      await manager._cleanupOldBackupsAsync();

      // 不應該刪除非備份檔案
      expect(env.SECRETS_KV.delete).not.toHaveBeenCalledWith('secrets');
      expect(env.SECRETS_KV.delete).not.toHaveBeenCalledWith('other_file.json');
    });

    it('KV 錯誤時應該記錄錯誤但不丟擲', async () => {
      const env = createMockEnv();
      env.SECRETS_KV.list.mockRejectedValueOnce(new Error('KV list failed'));

      const manager = new BackupManager(env);

      // 不應該丟擲錯誤
      await expect(
        manager._cleanupOldBackupsAsync()
      ).resolves.toBeUndefined();

      expect(manager.logger.error).toHaveBeenCalledWith(
        expect.stringContaining('清理舊備份失敗'),
        expect.any(Object),
        expect.any(Error)
      );
    });

    it('刪除單個備份失敗時應該繼續刪除其他', async () => {
      const env = createMockEnv();
      const manager = new BackupManager(env);

      const mockKeys = Array.from({ length: 105 }, (_, i) => ({
        name: `backup_2024-01-01_${String(i).padStart(2, '0')}-00-00.json`
      }));
      env.SECRETS_KV.list.mockResolvedValueOnce({ keys: mockKeys });

      // Mock 第一次刪除失敗，後續成功
      env.SECRETS_KV.delete
        .mockRejectedValueOnce(new Error('Delete failed'))
        .mockResolvedValue();

      await manager._cleanupOldBackupsAsync();

      // 應該嘗試刪除所有5個
      expect(countBackupDeleteCalls(env.SECRETS_KV)).toBe(5);
      expect(manager.logger.warn).toHaveBeenCalledWith(
        expect.stringContaining('刪除備份失敗'),
        expect.any(Object),
        expect.any(Error)
      );
    });

    it('更新備份索引狀態失敗時不應中斷整批清理', async () => {
      const env = createMockEnv();
      const manager = new BackupManager(env);

      const mockKeys = Array.from({ length: 105 }, (_, i) => ({
        name: `backup_2024-01-01_${String(i).padStart(2, '0')}-00-00.json`
      }));

      env.SECRETS_KV.get.mockImplementation(async (key) => {
        if (key === 'settings') return JSON.stringify({ maxBackups: 100 });
        if (key === 'backup_index_state_v1') return JSON.stringify({ version: 2, count: mockKeys.length });
        return null;
      });
      env.SECRETS_KV.list.mockResolvedValueOnce({ keys: mockKeys });
      env.SECRETS_KV.put.mockImplementation(async (key) => {
        if (key === 'backup_index_state_v1') {
          throw new Error('state write failed');
        }
      });

      await manager._cleanupOldBackupsAsync();

      expect(countBackupDeleteCalls(env.SECRETS_KV)).toBe(5);
      expect(countBackupIndexDeleteCalls(env.SECRETS_KV)).toBe(5);
      expect(env.SECRETS_KV.delete).toHaveBeenCalledWith('backup_index_state_v1');
      expect(manager.logger.info).toHaveBeenCalledWith(
        expect.stringContaining('舊備份清理完成'),
        expect.any(Object)
      );
    });
  });

  describe('pendingSecrets - 暫存機制', () => {
    it('初始狀態應該為 null', () => {
      const env = createMockEnv();
      const manager = new BackupManager(env);

      expect(manager.pendingSecrets).toBeNull();
      expect(manager.pendingReason).toBeNull();
    });

    it('備份進行中觸發時應該暫存', async () => {
      const env = createMockEnv();
      const manager = new BackupManager(env);
      const secrets = createTestSecrets(1);

      manager.backupInProgress = true;

      await manager.triggerBackup(secrets, { reason: 'queued' });

      expect(manager.pendingSecrets).toEqual(secrets);
      expect(manager.pendingReason).toBe('queued');
    });

    it('多次暫存應該只保留最新的資料', async () => {
      const env = createMockEnv();
      const manager = new BackupManager(env);
      const secrets1 = createTestSecrets(1);
      const secrets2 = createTestSecrets(2);

      manager.backupInProgress = true;

      await manager.triggerBackup(secrets1, { reason: 'first' });
      await manager.triggerBackup(secrets2, { reason: 'second' });

      expect(manager.pendingSecrets).toEqual(secrets2);
      expect(manager.pendingReason).toBe('second');
    });
  });

  describe('getBackupManager - 工廠函式', () => {
    it('應該返回 BackupManager 例項', () => {
      const env = createMockEnv();
      const manager = getBackupManager(env);

      expect(manager).toBeInstanceOf(BackupManager);
      expect(manager.env).toBe(env);
    });

    it('相同 env 應該返回相同例項', () => {
      const env = createMockEnv();

      const manager1 = getBackupManager(env);
      const manager2 = getBackupManager(env);

      expect(manager1).toBe(manager2);
    });

    it('不同 env 應該返回不同例項', () => {
      const env1 = createMockEnv();
      const env2 = createMockEnv();

      const manager1 = getBackupManager(env1);
      const manager2 = getBackupManager(env2);

      expect(manager1).not.toBe(manager2);
    });
  });

  describe('triggerBackup - 快捷方法', () => {
    it('應該呼叫 BackupManager.triggerBackup', async () => {
      const env = createMockEnv();
      const secrets = createTestSecrets(2);

      const result = await triggerBackup(secrets, env, { reason: 'test' });

      expect(result).toMatchObject({
        success: true,
        secretCount: 2
      });
    });

    it('應該傳遞所有引數', async () => {
      const env = createMockEnv();
      const secrets = createTestSecrets(1);

      const result = await triggerBackup(secrets, env, {
        immediate: true,
        reason: 'custom'
      });

      expect(result).toMatchObject({
        success: true,
        secretCount: 1
      });
    });
  });

  describe('executeImmediateBackup - 立即備份快捷方法', () => {
    it('應該立即執行備份', async () => {
      const env = createMockEnv();
      const secrets = createTestSecrets(2);

      const result = await executeImmediateBackup(secrets, env, 'immediate-test');

      expect(result).toMatchObject({
        success: true,
        secretCount: 2,
        backupKey: expect.stringContaining('backup_')
      });
    });
  });

  describe('整合測試', () => {
    it('完整的備份流程', async () => {
      const env = createMockEnv();
      const secrets = createTestSecrets(3);

      // 1. 首次備份（應該立即執行）
      const result1 = await triggerBackup(secrets, env, { reason: 'first' });
      expect(result1.success).toBe(true);

      // 2. 再次觸發（不在進行中，也應該立即執行）
      const result2 = await triggerBackup(secrets, env, { reason: 'second' });
      expect(result2.success).toBe(true);

      // 3. 立即備份
      const result3 = await triggerBackup(secrets, env, {
        immediate: true,
        reason: 'third'
      });
      expect(result3.success).toBe(true);

      // 4. 驗證 KV 寫入 3 次
      expect(countBackupPutCalls(env.SECRETS_KV)).toBe(3);
    });

    it('加密和明文備份對比', async () => {
      const secrets = createTestSecrets(2);

      // 有加密金鑰
      const envWithEncryption = createMockEnv({ withEncryption: true });
      const result1 = await executeImmediateBackup(secrets, envWithEncryption, 'encrypted');
      expect(result1.encrypted).toBe(true);

      // 無加密金鑰
      const envWithoutEncryption = createMockEnv({ withEncryption: false });
      const result2 = await executeImmediateBackup(secrets, envWithoutEncryption, 'plain');
      expect(result2.encrypted).toBe(false);
    });

    it('併發備份場景', async () => {
      const env = createMockEnv();
      const manager = getBackupManager(env);
      const secrets1 = createTestSecrets(1);
      const secrets2 = createTestSecrets(2);

      // 1. 首次備份
      const result1 = await manager.executeBackup(secrets1, 'first');
      expect(result1.success).toBe(true);

      // 2. 第二次備份（不在進行中，立即執行）
      vi.advanceTimersByTime(1);
      const result2 = await manager.triggerBackup(secrets2, { reason: 'second' });
      expect(result2.success).toBe(true);

      // 3. 驗證 KV 儲存了兩次
      expect(countBackupPutCalls(env.SECRETS_KV)).toBe(2);
    });
  });

  describe('邊界條件', () => {
    it('應該處理極大數量的金鑰', async () => {
      const env = createMockEnv();
      const secrets = createTestSecrets(1000);

      const result = await executeImmediateBackup(secrets, env, 'large');

      expect(result.success).toBe(true);
      expect(result.secretCount).toBe(1000);
    });

    it('應該處理空備份列表清理', async () => {
      const env = createMockEnv();
      const manager = new BackupManager(env);

      env.SECRETS_KV.list.mockResolvedValueOnce({ keys: [] });

      await manager._cleanupOldBackupsAsync();

      expect(env.SECRETS_KV.delete).not.toHaveBeenCalled();
    });

    it('應該處理特殊字元的金鑰名稱', async () => {
      const env = createMockEnv();
      const secrets = [{
        id: 'test-1',
        name: '測試!@#$%^&*()_+',
        secret: 'JBSWY3DPEHPK3PXP'
      }];

      const result = await executeImmediateBackup(secrets, env, 'special-chars');

      expect(result.success).toBe(true);
    });

    it('效能指標記錄失敗不應影響備份', async () => {
      const mockMonitoring = {
        getPerformanceMonitor: vi.fn(() => {
          throw new Error('Metrics error');
        }),
        getErrorMonitor: vi.fn()
      };

      const { getMonitoring } = await import('../../src/utils/monitoring.js');
      getMonitoring.mockReturnValue(mockMonitoring);

      const env = createMockEnv();
      const manager = new BackupManager(env);
      const secrets = createTestSecrets(1);

      // 應該成功完成備份
      const result = await manager.executeBackup(secrets, 'test');

      expect(result.success).toBe(true);
      expect(manager.logger.debug).toHaveBeenCalledWith(
        expect.stringContaining('效能指標記錄失敗'),
        expect.any(Object),
        expect.any(Error)
      );
    });

    it('監控系統錯誤不應影響錯誤處理', async () => {
      const mockMonitoring = {
        getPerformanceMonitor: vi.fn(),
        getErrorMonitor: vi.fn(() => {
          throw new Error('Monitoring error');
        })
      };

      const { getMonitoring } = await import('../../src/utils/monitoring.js');
      getMonitoring.mockReturnValue(mockMonitoring);

      const env = createMockEnv();
      env.SECRETS_KV.put.mockRejectedValueOnce(new Error('Backup error'));

      const manager = new BackupManager(env);
      const secrets = createTestSecrets(1);

      await expect(
        manager.executeBackup(secrets, 'test')
      ).rejects.toThrow('Backup error');

      expect(manager.logger.debug).toHaveBeenCalledWith(
        expect.stringContaining('監控系統捕獲錯誤失敗'),
        expect.any(Object),
        expect.any(Error)
      );
    });
  });

  describe('效能測試', () => {
    it('備份操作應該快速完成', async () => {
      vi.useRealTimers(); // 使用真實計時器

      const env = createMockEnv();
      const secrets = createTestSecrets(10);

      const start = performance.now();
      await executeImmediateBackup(secrets, env, 'perf-test');
      const end = performance.now();

      expect(end - start).toBeLessThan(1000); // < 1秒

      vi.useFakeTimers(); // 恢復假計時器
    });

    it('備份檔名生成應該高效', () => {
      const env = createMockEnv();
      const manager = new BackupManager(env);

      const start = performance.now();
      for (let i = 0; i < 1000; i++) {
        generateBackupKey('json', { includeUtcMarker: true });
      }
      const end = performance.now();

      expect(end - start).toBeLessThan(100); // 1000次 < 100ms
    });
  });

  describe('cleanup pagination', () => {
    it('should paginate through backup cleanup when more than 1000 backups exist', async () => {
      const env = createMockEnv();
      const manager = new BackupManager(env);
      const mockKeys = Array.from({ length: 1500 }, (_, i) => ({
        name: `backup_2024-01-01_${String(i).padStart(4, '0')}-00-00.json`
      }));

      env.SECRETS_KV.list.mockImplementation(async (options = {}) => {
        const limit = options.limit || 1000;
        const cursor = options.cursor ? Number(options.cursor) : 0;
        const pageKeys = mockKeys.slice(cursor, cursor + limit);

        return {
          keys: pageKeys,
          list_complete: cursor + limit >= mockKeys.length,
          cursor: cursor + limit < mockKeys.length ? String(cursor + limit) : undefined
        };
      });

      await manager._cleanupOldBackupsAsync();

      expect(countBackupDeleteCalls(env.SECRETS_KV)).toBe(1400);
      expect(countBackupIndexDeleteCalls(env.SECRETS_KV)).toBe(1400);
      expect(env.SECRETS_KV.list).toHaveBeenCalledTimes(2);
    });
  });
});

describe('Backup System resilience', () => {
  it('keeps non-manual backups running when some secrets are invalid', async () => {
    const env = createMockEnv();
    const manager = new BackupManager(env);
    const secrets = [
      ...createTestSecrets(1),
      {
        id: 'broken-secret',
        name: 'Broken entry',
        secret: '   '
      }
    ];

    const result = await manager.executeBackup(secrets, 'secret-updated');

    expect(result).toMatchObject({
      success: true,
      secretCount: 1,
      skippedInvalidCount: 1
    });
    expect(countBackupPutCalls(env.SECRETS_KV)).toBe(1);
    expect(manager.logger.warn).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        reason: 'secret-updated',
        skippedInvalidCount: 1
      })
    );
  });
});

describe('Backup format settings', () => {
  it('uses the configured default export format when creating backups', async () => {
    const { encryptData } = await import('../../src/utils/encryption.js');
    const env = createMockEnv();
    const manager = new BackupManager(env);
    const secrets = createTestSecrets(2);

    env.SECRETS_KV.get.mockImplementation(async (key) => {
      if (key === 'settings') {
        return JSON.stringify({ defaultExportFormat: 'csv' });
      }
      return null;
    });

    const result = await manager.executeBackup(secrets, 'secret-updated');

    expect(result.format).toBe('csv');
    expect(result.backupKey.endsWith('.csv')).toBe(true);
    expect(encryptData).toHaveBeenCalledWith(
      expect.objectContaining({
        format: 'csv',
        reason: 'secret-updated'
      }),
      env
    );
  });
});
