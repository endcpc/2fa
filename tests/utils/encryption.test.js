/**
 * 加密/解密功能測試
 * 測試 AES-GCM 256位加密
 */

import { describe, it, expect, beforeAll } from 'vitest';
import {
  encryptData,
  decryptData,
  encryptSecrets,
  decryptSecrets,
  isEncrypted
} from '../../src/utils/encryption.js';

describe('Encryption Utils', () => {
  // 模擬環境物件
  const createMockEnv = (encryptionKey) => ({
    ENCRYPTION_KEY: encryptionKey,
    LOG_LEVEL: 'ERROR'  // 減少測試輸出
  });

  // 測試用的加密金鑰（32 位元組 base64）
  const testEncryptionKey = Buffer.from('12345678901234567890123456789012').toString('base64');
  const wrongEncryptionKey = Buffer.from('wrongkeywrongkeywrongkeywrongke').toString('base64');

  describe('isEncrypted', () => {
    it('應該識別加密的資料', () => {
      expect(isEncrypted('v1:eyJpdiI6...')).toBe(true);
      expect(isEncrypted('v1:randomdata')).toBe(true);
    });

    it('應該識別未加密的資料', () => {
      expect(isEncrypted('[]')).toBe(false);
      expect(isEncrypted('{"key": "value"}')).toBe(false);
      expect(isEncrypted('plain text')).toBe(false);
      expect(isEncrypted(null)).toBe(false);
      expect(isEncrypted(undefined)).toBe(false);
      expect(isEncrypted('')).toBe(false);
    });
  });

  describe('encryptData / decryptData', () => {
    it('應該成功加密和解密簡單物件', async () => {
      const env = createMockEnv(testEncryptionKey);
      const originalData = { name: 'Test', value: 123 };

      const encrypted = await encryptData(originalData, env);
      expect(encrypted).toBeDefined();
      expect(encrypted.startsWith('v1:')).toBe(true);

      const decrypted = await decryptData(encrypted, env);
      expect(decrypted).toEqual(originalData);
    });

    it('應該成功加密和解密複雜物件', async () => {
      const env = createMockEnv(testEncryptionKey);
      const originalData = {
        name: 'Complex Test',
        nested: {
          array: [1, 2, 3],
          bool: true,
          null: null
        },
        timestamp: new Date().toISOString()
      };

      const encrypted = await encryptData(originalData, env);
      const decrypted = await decryptData(encrypted, env);

      expect(decrypted).toEqual(originalData);
    });

    it('應該成功加密和解密中文字元', async () => {
      const env = createMockEnv(testEncryptionKey);
      const originalData = {
        name: '測試金鑰',
        description: '這是一個包含中文的測試資料',
        emoji: '🔐🔑✅'
      };

      const encrypted = await encryptData(originalData, env);
      const decrypted = await decryptData(encrypted, env);

      expect(decrypted).toEqual(originalData);
    });

    it('應該成功加密和解密大型資料', async () => {
      const env = createMockEnv(testEncryptionKey);
      const largeArray = Array.from({ length: 1000 }, (_, i) => ({
        id: i,
        name: `Item ${i}`,
        data: `Data for item ${i}`
      }));

      const encrypted = await encryptData(largeArray, env);
      const decrypted = await decryptData(encrypted, env);

      expect(decrypted).toEqual(largeArray);
      expect(decrypted.length).toBe(1000);
    });

    it('使用錯誤的金鑰應該解密失敗', async () => {
      const env1 = createMockEnv(testEncryptionKey);
      const env2 = createMockEnv(wrongEncryptionKey);
      const originalData = { secret: 'sensitive' };

      const encrypted = await encryptData(originalData, env1);

      await expect(decryptData(encrypted, env2)).rejects.toThrow();
    });

    it('應該拒絕無效的加密資料格式', async () => {
      const env = createMockEnv(testEncryptionKey);

      await expect(decryptData('v1:invalid-base64', env)).rejects.toThrow();
      await expect(decryptData('v1:', env)).rejects.toThrow();
      await expect(decryptData('invalid-format', env)).rejects.toThrow();
    });

    it('應該拒絕篡改的資料（完整性檢查）', async () => {
      const env = createMockEnv(testEncryptionKey);
      const originalData = { secret: 'sensitive' };

      const encrypted = await encryptData(originalData, env);

      // 嘗試篡改密文（改變幾個字元）
      // v1:ivBase64:encryptedBase64 格式
      const parts = encrypted.split(':');
      // 篡改加密資料部分（改變 base64 中的字元）
      const tamperedEncryptedPart = parts[2].substring(0, parts[2].length - 5) + 'XXXXX';
      const tamperedData = `${parts[0]}:${parts[1]}:${tamperedEncryptedPart}`;

      await expect(decryptData(tamperedData, env)).rejects.toThrow();
    });

    it('encryptData 要求必須設定加密金鑰', async () => {
      const envWithoutKey = createMockEnv(null);
      const originalData = { name: 'Test' };

      // encryptData 必須有金鑰，否則丟擲錯誤
      await expect(encryptData(originalData, envWithoutKey)).rejects.toThrow('ENCRYPTION_KEY');
    });

    it('每次加密應該產生不同的密文（IV 隨機性）', async () => {
      const env = createMockEnv(testEncryptionKey);
      const originalData = { name: 'Test' };

      const encrypted1 = await encryptData(originalData, env);
      const encrypted2 = await encryptData(originalData, env);

      // 相同資料的兩次加密應該產生不同的密文（因為 IV 隨機）
      expect(encrypted1).not.toBe(encrypted2);

      // 但解密後應該得到相同的資料
      const decrypted1 = await decryptData(encrypted1, env);
      const decrypted2 = await decryptData(encrypted2, env);
      expect(decrypted1).toEqual(originalData);
      expect(decrypted2).toEqual(originalData);
    });
  });

  describe('encryptSecrets / decryptSecrets', () => {
    const testSecrets = [
      {
        id: '1',
        name: 'GitHub',
        account: 'user@example.com',
        secret: 'JBSWY3DPEHPK3PXP',
        type: 'TOTP',
        digits: 6,
        period: 30,
        algorithm: 'SHA1'
      },
      {
        id: '2',
        name: 'Google',
        account: 'test@gmail.com',
        secret: 'MFRGGZDFMZTWQ2LK',
        type: 'TOTP',
        digits: 6,
        period: 30,
        algorithm: 'SHA1'
      }
    ];

    it('應該成功加密和解密金鑰陣列', async () => {
      const env = createMockEnv(testEncryptionKey);

      const encrypted = await encryptSecrets(testSecrets, env);
      expect(encrypted).toBeDefined();
      expect(isEncrypted(encrypted)).toBe(true);

      const decrypted = await decryptSecrets(encrypted, env);
      expect(decrypted).toEqual(testSecrets);
    });

    it('應該處理空陣列', async () => {
      const env = createMockEnv(testEncryptionKey);

      const encrypted = await encryptSecrets([], env);
      const decrypted = await decryptSecrets(encrypted, env);

      expect(decrypted).toEqual([]);
    });

    it('應該處理 null 輸入', async () => {
      const env = createMockEnv(testEncryptionKey);

      const decrypted = await decryptSecrets(null, env);
      expect(decrypted).toEqual([]);
    });

    it('應該處理明文 JSON 格式（向後相容）', async () => {
      const env = createMockEnv(testEncryptionKey);
      const plainJson = JSON.stringify(testSecrets);

      const decrypted = await decryptSecrets(plainJson, env);
      expect(decrypted).toEqual(testSecrets);
    });

    it('檢測到加密資料但未設定金鑰時應該拒絕讀取', async () => {
      const env = createMockEnv(testEncryptionKey);
      const envWithoutKey = createMockEnv(null);
      const encrypted = await encryptSecrets(testSecrets, env);

      await expect(decryptSecrets(encrypted, envWithoutKey)).rejects.toThrow('ENCRYPTION_KEY');
    });

    it('明文資料損壞時應該拒絕讀取', async () => {
      const env = createMockEnv(testEncryptionKey);

      await expect(decryptSecrets('{"broken"', env)).rejects.toThrow('金鑰資料格式無效');
    });

    it('沒有加密金鑰時應該以明文儲存', async () => {
      const envWithoutKey = createMockEnv(null);

      const result = await encryptSecrets(testSecrets, envWithoutKey);

      // 沒有金鑰時，應該返回 JSON 字串
      expect(isEncrypted(result)).toBe(false);
      expect(JSON.parse(result)).toEqual(testSecrets);

      // 應該能夠直接解析
      const decrypted = await decryptSecrets(result, envWithoutKey);
      expect(decrypted).toEqual(testSecrets);
    });
  });

  describe('效能測試', () => {
    it('加密應該在合理時間內完成', async () => {
      const env = createMockEnv(testEncryptionKey);
      const data = { test: 'data', value: 123 };

      const start = performance.now();
      await encryptData(data, env);
      const end = performance.now();

      expect(end - start).toBeLessThan(100); // 應該在 100ms 內完成
    });

    it('解密應該在合理時間內完成', async () => {
      const env = createMockEnv(testEncryptionKey);
      const data = { test: 'data', value: 123 };

      const encrypted = await encryptData(data, env);

      const start = performance.now();
      await decryptData(encrypted, env);
      const end = performance.now();

      expect(end - start).toBeLessThan(100); // 應該在 100ms 內完成
    });

    it('應該能夠快速處理多個加密操作', async () => {
      const env = createMockEnv(testEncryptionKey);

      const start = performance.now();

      const promises = [];
      for (let i = 0; i < 100; i++) {
        promises.push(encryptData({ id: i, data: `test-${i}` }, env));
      }

      await Promise.all(promises);

      const end = performance.now();

      expect(end - start).toBeLessThan(2000); // 100 次加密應該在 2 秒內完成
    });
  });

  describe('邊界條件', () => {
    it('應該處理空物件', async () => {
      const env = createMockEnv(testEncryptionKey);

      const encrypted = await encryptData({}, env);
      const decrypted = await decryptData(encrypted, env);

      expect(decrypted).toEqual({});
    });

    it('應該處理特殊字元', async () => {
      const env = createMockEnv(testEncryptionKey);
      const specialData = {
        symbols: '!@#$%^&*()_+-=[]{}|;:",.<>?/',
        unicode: '你好世界🌍',
        newlines: 'line1\nline2\rline3\r\nline4',
        tabs: 'col1\tcol2\tcol3'
      };

      const encrypted = await encryptData(specialData, env);
      const decrypted = await decryptData(encrypted, env);

      expect(decrypted).toEqual(specialData);
    });

    it('應該處理巢狀深度很大的物件', async () => {
      const env = createMockEnv(testEncryptionKey);

      // 建立深度巢狀的物件
      let deepObj = { value: 'deep' };
      for (let i = 0; i < 50; i++) {
        deepObj = { nested: deepObj };
      }

      const encrypted = await encryptData(deepObj, env);
      const decrypted = await decryptData(encrypted, env);

      expect(decrypted).toEqual(deepObj);
    });

    it('應該處理包含 undefined 的資料（JSON 序列化特性）', async () => {
      const env = createMockEnv(testEncryptionKey);
      const dataWithUndefined = {
        defined: 'value',
        undefined: undefined
      };

      const encrypted = await encryptData(dataWithUndefined, env);
      const decrypted = await decryptData(encrypted, env);

      // JSON.stringify 會移除 undefined 欄位
      expect(decrypted).toEqual({ defined: 'value' });
    });
  });

  describe('金鑰格式驗證', () => {
    it('應該拒絕過短的金鑰', async () => {
      const shortKey = Buffer.from('shortkey').toString('base64');
      const env = createMockEnv(shortKey);
      const data = { test: 'data' };

      await expect(encryptData(data, env)).rejects.toThrow();
    });

    it('應該拒絕無效的 base64 金鑰', async () => {
      const invalidKey = 'not-valid-base64!!!';
      const env = createMockEnv(invalidKey);
      const data = { test: 'data' };

      await expect(encryptData(data, env)).rejects.toThrow();
    });
  });
});
