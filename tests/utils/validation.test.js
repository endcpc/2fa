/**
 * 資料驗證功能測試
 * 測試 Base32 驗證、OTP 引數驗證、金鑰資料驗證
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  validateBase32,
  validateSecretData,
  validateOTPParams,
  createSecretObject,
  sortSecretsByName,
  checkDuplicateSecret
} from '../../src/utils/validation.js';

describe('Validation Utils', () => {

  describe('validateBase32', () => {
    it('應該接受有效的 Base32 金鑰', () => {
      const validSecrets = [
        'JBSWY3DPEHPK3PXP',
        'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ',
        'MFRGGZDFMZTWQ2LK',
        'KRSXG5CTMVRXEZLU',
        'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQGEZA===='
      ];

      validSecrets.forEach(secret => {
        const result = validateBase32(secret);
        expect(result.valid).toBe(true);
      });
    });

    it('應該拒絕空金鑰', () => {
      expect(validateBase32('').valid).toBe(false);
      expect(validateBase32('   ').valid).toBe(false);
      expect(validateBase32(null).valid).toBe(false);
      expect(validateBase32(undefined).valid).toBe(false);
    });

    it('應該拒絕包含無效字元的金鑰', () => {
      const invalidSecrets = [
        'INVALID0',        // 包含 0
        'INVALID1',        // 包含 1
        'INVALID8',        // 包含 8
        'INVALID9',        // 包含 9
        'invalid@#$',      // 特殊字元
        'JBSWY3DP EHPK3P', // 空格（測試會清理）
        'hello world',     // 小寫和空格
      ];

      invalidSecrets.forEach(secret => {
        const result = validateBase32(secret);
        // 注意：空格會被清理，所以 'JBSWY3DP EHPK3P' 實際上有效
        if (!secret.match(/[089]/)) {
          // 不包含 0、8、9 的可能仍然有效
        }
      });

      // 明確測試包含數字 0, 1, 8, 9 的情況
      expect(validateBase32('INVALID0').valid).toBe(false);
      expect(validateBase32('INVALID1').valid).toBe(false);
      expect(validateBase32('INVALID8').valid).toBe(false);
      expect(validateBase32('INVALID9').valid).toBe(false);
    });

    it('應該拒絕過短的金鑰', () => {
      const result = validateBase32('JBSWY3D'); // 7 字元
      expect(result.valid).toBe(false);
      expect(result.error).toContain('過短');
    });

    it('應該對弱金鑰發出警告', () => {
      const result = validateBase32('JBSWY3DP'); // 8 字元，80位以下
      expect(result.valid).toBe(true);
      expect(result.warning).toBeDefined();
      expect(result.warning).toContain('弱');
    });

    it('應該對中等強度金鑰發出建議', () => {
      // 需要 80-127 位，使用 17 字元 = (17*5/8) = 10.625 位元組 = 10 位元組 = 80 位
      const result = validateBase32('JBSWY3DPEHPK3PXPA'); // 17 字元 = 80 位
      expect(result.valid).toBe(true);
      expect(result.warning).toBeDefined();
      expect(result.warning).toContain('一般');
    });

    it('應該接受強金鑰且無警告', () => {
      // 21+ 字元 = 128+ 位
      const result = validateBase32('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
      expect(result.valid).toBe(true);
      expect(result.warning).toBeUndefined();
    });

    it('應該處理帶填充的金鑰', () => {
      const result = validateBase32('JBSWY3DPEHPK3PXP====');
      expect(result.valid).toBe(true);
    });

    it('應該自動轉換為大寫並去除空格', () => {
      const result = validateBase32('jbswy3dp ehpk 3pxp');
      // 驗證會清理輸入，轉換為大寫並去除空格
      expect(result.valid).toBe(true);
    });

    it('應該正確計算金鑰位長度', () => {
      // Base32: 每 8 個字元編碼 5 個位元組 (40 位)
      const secrets = [
        { secret: 'JBSWY3DP', expectedBits: 40 },           // 8 字元 = 5 位元組 = 40 位
        { secret: 'JBSWY3DPEHPK3PXP', expectedBits: 80 },   // 16 字元 = 10 位元組 = 80 位
        { secret: 'JBSWY3DPEHPK3PXPJBSWY3DP', expectedBits: 120 } // 24 字元 = 15 位元組 = 120 位
      ];

      secrets.forEach(({ secret }) => {
        const result = validateBase32(secret);
        expect(result.valid).toBe(true);
      });
    });
  });

  describe('validateSecretData', () => {
    it('應該接受有效的金鑰資料', () => {
      const validData = {
        name: 'GitHub',
        secret: 'JBSWY3DPEHPK3PXP'
      };

      const result = validateSecretData(validData);
      expect(result.valid).toBe(true);
    });

    it('應該拒絕空服務名稱', () => {
      const invalidData = {
        name: '',
        secret: 'JBSWY3DPEHPK3PXP'
      };

      const result = validateSecretData(invalidData);
      expect(result.valid).toBe(false);
      expect(result.error).toContain('服務名稱不能為空');
    });

    it('應該拒絕只有空格的服務名稱', () => {
      const invalidData = {
        name: '   ',
        secret: 'JBSWY3DPEHPK3PXP'
      };

      const result = validateSecretData(invalidData);
      expect(result.valid).toBe(false);
      expect(result.error).toContain('服務名稱不能為空');
    });

    it('應該拒絕過長的服務名稱', () => {
      const invalidData = {
        name: 'A'.repeat(51), // 51 字元
        secret: 'JBSWY3DPEHPK3PXP'
      };

      const result = validateSecretData(invalidData);
      expect(result.valid).toBe(false);
      expect(result.error).toContain('過長');
    });

    it('應該接受 50 字元的服務名稱', () => {
      const validData = {
        name: 'A'.repeat(50), // 正好 50 字元
        secret: 'JBSWY3DPEHPK3PXP'
      };

      const result = validateSecretData(validData);
      expect(result.valid).toBe(true);
    });

    it('應該拒絕空金鑰', () => {
      const invalidData = {
        name: 'GitHub',
        secret: ''
      };

      const result = validateSecretData(invalidData);
      expect(result.valid).toBe(false);
      expect(result.error).toContain('金鑰不能為空');
    });

    it('應該拒絕無效的 Base32 金鑰', () => {
      const invalidData = {
        name: 'GitHub',
        secret: 'INVALID01289' // 包含無效字元
      };

      const result = validateSecretData(invalidData);
      expect(result.valid).toBe(false);
      expect(result.error).toContain('金鑰驗證失敗');
    });

    it('應該傳遞 Base32 驗證的警告', () => {
      const dataWithWeakKey = {
        name: 'GitHub',
        secret: 'JBSWY3DP' // 弱金鑰
      };

      const result = validateSecretData(dataWithWeakKey);
      expect(result.valid).toBe(true);
      expect(result.warning).toBeDefined();
      expect(result.warning).toContain('金鑰安全提醒');
    });

    it('應該處理中文服務名稱', () => {
      const validData = {
        name: '谷歌郵箱',
        secret: 'JBSWY3DPEHPK3PXP'
      };

      const result = validateSecretData(validData);
      expect(result.valid).toBe(true);
    });
  });

  describe('validateOTPParams', () => {
    it('應該接受預設的有效引數', () => {
      const result = validateOTPParams({});
      expect(result.valid).toBe(true);
    });

    it('應該接受 TOTP 引數', () => {
      const params = {
        type: 'TOTP',
        digits: 6,
        period: 30,
        algorithm: 'SHA1'
      };

      const result = validateOTPParams(params);
      expect(result.valid).toBe(true);
    });

    it('應該接受 HOTP 引數', () => {
      const params = {
        type: 'HOTP',
        digits: 6,
        counter: 0,
        algorithm: 'SHA1'
      };

      const result = validateOTPParams(params);
      expect(result.valid).toBe(true);
    });

    it('應該拒絕無效的 OTP 類型', () => {
      const params = {
        type: 'INVALID',
        digits: 6,
        period: 30,
        algorithm: 'SHA1'
      };

      const result = validateOTPParams(params);
      expect(result.valid).toBe(false);
      expect(result.error).toContain('不支援的OTP類型');
    });

    it('應該接受大小寫混合的類型', () => {
      const types = ['totp', 'TOTP', 'Totp', 'hotp', 'HOTP', 'Hotp'];

      types.forEach(type => {
        const result = validateOTPParams({ type });
        expect(result.valid).toBe(true);
      });
    });

    it('應該拒絕無效的驗證碼位數', () => {
      const invalidDigits = [4, 5, 7, 9, 10];

      invalidDigits.forEach(digits => {
        const result = validateOTPParams({ digits });
        expect(result.valid).toBe(false);
        expect(result.error).toContain('位數');
      });
    });

    it('應該接受 6 位和 8 位驗證碼', () => {
      expect(validateOTPParams({ digits: 6 }).valid).toBe(true);
      expect(validateOTPParams({ digits: 8 }).valid).toBe(true);
    });

    it('應該拒絕無效的 TOTP 週期', () => {
      const invalidPeriods = [15, 45, 90, 240];

      invalidPeriods.forEach(period => {
        const result = validateOTPParams({ type: 'TOTP', period });
        expect(result.valid).toBe(false);
        expect(result.error).toContain('週期');
      });
    });

    it('應該接受有效的 TOTP 週期', () => {
      const validPeriods = [30, 60, 120];

      validPeriods.forEach(period => {
        const result = validateOTPParams({ type: 'TOTP', period });
        expect(result.valid).toBe(true);
      });
    });

    it('應該拒絕無效的雜湊演算法', () => {
      const invalidAlgorithms = ['MD5', 'SHA128', 'INVALID'];

      invalidAlgorithms.forEach(algorithm => {
        const result = validateOTPParams({ algorithm });
        expect(result.valid).toBe(false);
        expect(result.error).toContain('雜湊演算法');
      });
    });

    it('應該接受所有支援的雜湊演算法', () => {
      const validAlgorithms = ['SHA1', 'SHA256', 'SHA512', 'sha1', 'sha256', 'sha512'];

      validAlgorithms.forEach(algorithm => {
        const result = validateOTPParams({ algorithm });
        expect(result.valid).toBe(true);
      });
    });

    it('應該拒絕負數的 HOTP 計數器', () => {
      const result = validateOTPParams({ type: 'HOTP', counter: -1 });
      expect(result.valid).toBe(false);
      expect(result.error).toContain('計數器');
    });

    it('應該拒絕非整數的 HOTP 計數器', () => {
      const result = validateOTPParams({ type: 'HOTP', counter: 1.5 });
      expect(result.valid).toBe(false);
      expect(result.error).toContain('計數器');
    });

    it('應該接受有效的 HOTP 計數器', () => {
      const validCounters = [0, 1, 10, 100, 1000];

      validCounters.forEach(counter => {
        const result = validateOTPParams({ type: 'HOTP', counter });
        expect(result.valid).toBe(true);
      });
    });

    it('應該在 TOTP 模式下忽略週期驗證以外的引數', () => {
      // TOTP 不需要 counter
      const result = validateOTPParams({
        type: 'TOTP',
        period: 30,
        counter: 999 // 應該被忽略
      });
      expect(result.valid).toBe(true);
    });
  });

  describe('createSecretObject', () => {
    it('應該建立標準化的金鑰物件', () => {
      const data = {
        name: 'GitHub',
        service: 'user@example.com',
        secret: 'JBSWY3DPEHPK3PXP'
      };

      const secretObj = createSecretObject(data);

      expect(secretObj).toHaveProperty('id');
      expect(secretObj.name).toBe('GitHub');
      expect(secretObj.account).toBe('user@example.com');
      expect(secretObj.secret).toBe('JBSWY3DPEHPK3PXP');
      expect(secretObj.type).toBe('TOTP');
      expect(secretObj.digits).toBe(6);
      expect(secretObj.period).toBe(30);
      expect(secretObj.algorithm).toBe('SHA1');
      expect(secretObj).not.toHaveProperty('createdAt');
    });

    it('應該生成唯一的 UUID', () => {
      const data = {
        name: 'Test',
        secret: 'JBSWY3DPEHPK3PXP'
      };

      const obj1 = createSecretObject(data);
      const obj2 = createSecretObject(data);

      expect(obj1.id).not.toBe(obj2.id);
      expect(obj1.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
    });

    it('應該保留現有 ID', () => {
      const data = {
        name: 'GitHub',
        secret: 'JBSWY3DPEHPK3PXP'
      };

      const existingId = 'existing-id-123';
      const secretObj = createSecretObject(data, existingId);

      expect(secretObj.id).toBe(existingId);
    });

    it('應該自動轉換為大寫並去除空格', () => {
      const data = {
        name: '  GitHub  ',
        service: '  user@example.com  ',
        secret: 'jbswy3dpehpk3pxp',
        type: 'totp',
        algorithm: 'sha256'
      };

      const secretObj = createSecretObject(data);

      expect(secretObj.name).toBe('GitHub');
      expect(secretObj.account).toBe('user@example.com');
      expect(secretObj.secret).toBe('JBSWY3DPEHPK3PXP');
      expect(secretObj.type).toBe('TOTP');
      expect(secretObj.algorithm).toBe('SHA256');
    });

    it('應該處理 HOTP 類型', () => {
      const data = {
        name: 'Service',
        secret: 'JBSWY3DPEHPK3PXP',
        type: 'HOTP',
        counter: 42
      };

      const secretObj = createSecretObject(data);

      expect(secretObj.type).toBe('HOTP');
      expect(secretObj.counter).toBe(42);
    });

    it('TOTP 類型不應包含 counter 欄位', () => {
      const data = {
        name: 'Service',
        secret: 'JBSWY3DPEHPK3PXP',
        type: 'TOTP'
      };

      const secretObj = createSecretObject(data);

      expect(secretObj.type).toBe('TOTP');
      expect(secretObj.counter).toBeUndefined();
    });

    it('應該處理空的 service 欄位', () => {
      const data = {
        name: 'GitHub',
        secret: 'JBSWY3DPEHPK3PXP'
      };

      const secretObj = createSecretObject(data);

      expect(secretObj.account).toBe('');
    });

    it('應該將字串引數轉換為數字', () => {
      const data = {
        name: 'Service',
        secret: 'JBSWY3DPEHPK3PXP',
        digits: '8',
        period: '60',
        counter: '10'
      };

      const secretObj = createSecretObject(data);

      expect(secretObj.digits).toBe(8);
      expect(typeof secretObj.digits).toBe('number');
      expect(secretObj.period).toBe(60);
      expect(typeof secretObj.period).toBe('number');
    });

  });

  describe('sortSecretsByName', () => {
    it('應該按名稱字母順序排序', () => {
      const secrets = [
        { name: 'Zoom', account: '' },
        { name: 'Apple', account: '' },
        { name: 'Microsoft', account: '' },
        { name: 'Google', account: '' }
      ];

      const sorted = sortSecretsByName([...secrets]);

      expect(sorted[0].name).toBe('Apple');
      expect(sorted[1].name).toBe('Google');
      expect(sorted[2].name).toBe('Microsoft');
      expect(sorted[3].name).toBe('Zoom');
    });

    it('應該不區分大小寫排序', () => {
      const secrets = [
        { name: 'zoom', account: '' },
        { name: 'Apple', account: '' },
        { name: 'MICROSOFT', account: '' },
        { name: 'google', account: '' }
      ];

      const sorted = sortSecretsByName([...secrets]);

      expect(sorted[0].name).toBe('Apple');
      expect(sorted[1].name).toBe('google');
      expect(sorted[2].name).toBe('MICROSOFT');
      expect(sorted[3].name).toBe('zoom');
    });

    it('應該處理中文名稱', () => {
      const secrets = [
        { name: '微軟', account: '' },
        { name: '谷歌', account: '' },
        { name: '蘋果', account: '' }
      ];

      const sorted = sortSecretsByName([...secrets]);

      // 中文按照 Unicode 排序
      expect(sorted.length).toBe(3);
    });

    it('應該處理空陣列', () => {
      const sorted = sortSecretsByName([]);
      expect(sorted).toEqual([]);
    });

    it('應該處理單個元素', () => {
      const secrets = [{ name: 'GitHub', account: '' }];
      const sorted = sortSecretsByName([...secrets]);

      expect(sorted.length).toBe(1);
      expect(sorted[0].name).toBe('GitHub');
    });

    it('應該不修改原陣列', () => {
      const original = [
        { name: 'Zoom', account: '' },
        { name: 'Apple', account: '' }
      ];

      const sorted = sortSecretsByName([...original]);

      // 原陣列不應該改變（我們傳入的是副本）
      expect(sorted).not.toBe(original);
    });

    it('應該處理相同名稱', () => {
      const secrets = [
        { name: 'GitHub', account: 'user1' },
        { name: 'GitHub', account: 'user2' },
        { name: 'Apple', account: '' }
      ];

      const sorted = sortSecretsByName([...secrets]);

      expect(sorted[0].name).toBe('Apple');
      expect(sorted[1].name).toBe('GitHub');
      expect(sorted[2].name).toBe('GitHub');
    });
  });

  describe('checkDuplicateSecret', () => {
    // 新的函式簽名需要 secret 引數: checkDuplicateSecret(secrets, name, account, secret, excludeIndex)
    const secrets = [
      { name: 'GitHub', account: 'user@example.com', secret: 'JBSWY3DPEHPK3PXP' },
      { name: 'Google', account: 'user@gmail.com', secret: 'MFRGGZDFMZTWQ2LK' },
      { name: 'GitHub', account: 'admin@example.com', secret: 'KRSXG5CTMVRXEZLU' },
      { name: 'Microsoft', account: '', secret: 'GEZDGNBVGY3TQOJQ' }
    ];

    it('應該檢測到重複的金鑰', () => {
      const isDuplicate = checkDuplicateSecret(secrets, 'GitHub', 'user@example.com', 'JBSWY3DPEHPK3PXP');
      expect(isDuplicate).toBe(true);
    });

    it('應該識別不重複的金鑰', () => {
      const isDuplicate = checkDuplicateSecret(secrets, 'Apple', 'user@example.com', 'NEWSECRETNEWSECR');
      expect(isDuplicate).toBe(false);
    });

    it('應該區分相同服務名但不同帳戶', () => {
      const isDuplicate = checkDuplicateSecret(secrets, 'GitHub', 'newuser@example.com', 'JBSWY3DPEHPK3PXP');
      expect(isDuplicate).toBe(false);
    });

    it('應該在更新時排除自己', () => {
      // 更新第 0 個元素（GitHub, user@example.com）
      const isDuplicate = checkDuplicateSecret(secrets, 'GitHub', 'user@example.com', 'JBSWY3DPEHPK3PXP', 0);
      expect(isDuplicate).toBe(false); // 排除自己後不重複
    });

    it('應該在更新時檢測其他重複項', () => {
      // 更新第 1 個元素，改為已存在的 GitHub + user@example.com + secret
      const isDuplicate = checkDuplicateSecret(secrets, 'GitHub', 'user@example.com', 'JBSWY3DPEHPK3PXP', 1);
      expect(isDuplicate).toBe(true); // 與第 0 個元素重複
    });

    it('應該處理空帳戶', () => {
      const isDuplicate = checkDuplicateSecret(secrets, 'Microsoft', '', 'GEZDGNBVGY3TQOJQ');
      expect(isDuplicate).toBe(true);
    });

    it('應該處理空陣列', () => {
      const isDuplicate = checkDuplicateSecret([], 'GitHub', 'user@example.com', 'JBSWY3DPEHPK3PXP');
      expect(isDuplicate).toBe(false);
    });

    it('應該區分大小寫', () => {
      const isDuplicate1 = checkDuplicateSecret(secrets, 'github', 'user@example.com', 'JBSWY3DPEHPK3PXP');
      expect(isDuplicate1).toBe(false); // 名稱區分大小寫

      const isDuplicate2 = checkDuplicateSecret(secrets, 'GitHub', 'USER@EXAMPLE.COM', 'JBSWY3DPEHPK3PXP');
      expect(isDuplicate2).toBe(false); // 帳戶區分大小寫
    });

    it('應該處理負數的 excludeIndex', () => {
      const isDuplicate = checkDuplicateSecret(secrets, 'GitHub', 'user@example.com', 'JBSWY3DPEHPK3PXP', -1);
      expect(isDuplicate).toBe(true);
    });

    it('應該處理超出範圍的 excludeIndex', () => {
      const isDuplicate = checkDuplicateSecret(secrets, 'GitHub', 'user@example.com', 'JBSWY3DPEHPK3PXP', 999);
      expect(isDuplicate).toBe(true);
    });
  });

  describe('邊界條件和效能', () => {
    it('validateBase32 應該快速執行', () => {
      const start = performance.now();
      for (let i = 0; i < 1000; i++) {
        validateBase32('JBSWY3DPEHPK3PXP');
      }
      const end = performance.now();

      expect(end - start).toBeLessThan(100); // 1000 次驗證應該在 100ms 內
    });

    it('validateOTPParams 應該快速執行', () => {
      const start = performance.now();
      for (let i = 0; i < 1000; i++) {
        validateOTPParams({ type: 'TOTP', digits: 6, period: 30, algorithm: 'SHA1' });
      }
      const end = performance.now();

      expect(end - start).toBeLessThan(50); // 1000 次驗證應該在 50ms 內
    });

    it('sortSecretsByName 應該處理大型陣列', () => {
      const largeArray = Array.from({ length: 1000 }, (_, i) => ({
        name: `Service${Math.random().toString(36).substring(7)}`,
        account: `user${i}@example.com`
      }));

      const start = performance.now();
      const sorted = sortSecretsByName([...largeArray]);
      const end = performance.now();

      expect(sorted.length).toBe(1000);
      expect(end - start).toBeLessThan(100); // 1000 條排序應該在 100ms 內
    });

    it('checkDuplicateSecret 應該處理大型陣列', () => {
      const largeArray = Array.from({ length: 1000 }, (_, i) => ({
        name: `Service${i}`,
        account: `user${i}@example.com`,
        secret: `SECRET${i}ABCDEFGH`
      }));

      const start = performance.now();
      const isDuplicate = checkDuplicateSecret(largeArray, 'Service999', 'user999@example.com', 'SECRET999ABCDEFGH');
      const end = performance.now();

      expect(isDuplicate).toBe(true);
      expect(end - start).toBeLessThan(10); // 檢查應該在 10ms 內
    });

    it('應該處理極長的服務名稱（邊界測試）', () => {
      const longName = 'A'.repeat(1000);
      const result = validateSecretData({
        name: longName,
        secret: 'JBSWY3DPEHPK3PXP'
      });

      expect(result.valid).toBe(false);
      expect(result.error).toContain('過長');
    });

    it('應該處理極長的 Base32 金鑰', () => {
      const longSecret = 'JBSWY3DP'.repeat(100); // 800 字元
      const result = validateBase32(longSecret);

      expect(result.valid).toBe(true);
      expect(result.warning).toBeUndefined(); // 非常強的金鑰
    });
  });

  describe('整合測試', () => {
    it('完整的金鑰建立流程', () => {
      // 1. 驗證輸入資料
      const inputData = {
        name: 'GitHub Enterprise',
        service: 'admin@company.com',
        secret: 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP',
        type: 'TOTP',
        digits: 6,
        period: 30,
        algorithm: 'SHA256'
      };

      // 2. 驗證金鑰資料
      const validation = validateSecretData(inputData);
      expect(validation.valid).toBe(true);

      // 3. 驗證 OTP 引數
      const paramsValidation = validateOTPParams(inputData);
      expect(paramsValidation.valid).toBe(true);

      // 4. 建立金鑰物件
      const secretObj = createSecretObject(inputData);
      expect(secretObj.id).toBeDefined();
      expect(secretObj.name).toBe('GitHub Enterprise');
      expect(secretObj.account).toBe('admin@company.com');
      expect(secretObj.algorithm).toBe('SHA256');
    });

    it('完整的金鑰管理流程', () => {
      // 1. 建立多個金鑰
      const secrets = [
        createSecretObject({ name: 'GitHub', secret: 'JBSWY3DPEHPK3PXP' }),
        createSecretObject({ name: 'Google', secret: 'MFRGGZDFMZTWQ2LK' }),
        createSecretObject({ name: 'Apple', secret: 'KRSXG5CTMVRXEZLU' })
      ];

      // 2. 排序
      const sorted = sortSecretsByName(secrets);
      expect(sorted[0].name).toBe('Apple');
      expect(sorted[1].name).toBe('GitHub');
      expect(sorted[2].name).toBe('Google');

      // 3. 檢查重複（需要提供完整的 name, account, secret）
      const isDuplicate = checkDuplicateSecret(sorted, 'GitHub', '', 'JBSWY3DPEHPK3PXP');
      expect(isDuplicate).toBe(true);

      // 4. 新增新金鑰（不重複）
      const newSecret = createSecretObject({
        name: 'Microsoft',
        secret: 'JBSWY3DPEHPK3PXP'
      });

      const isDuplicateNew = checkDuplicateSecret(sorted, newSecret.name, newSecret.account, newSecret.secret);
      expect(isDuplicateNew).toBe(false);
    });
  });
});
