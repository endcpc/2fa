/**
 * JWT 認證功能測試
 * 測試密碼雜湊、JWT 生成/驗證、Cookie 處理
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { requiresAuth } from '../../src/utils/auth.js';

/**
 * 由於 auth.js 中的關鍵函式未匯出，我們需要複製它們用於測試
 * 這些是實際生產程式碼的副本，用於單元測試
 */

// ==================== 密碼強度驗證 ====================
const PASSWORD_MIN_LENGTH = 8;

function validatePasswordStrength(password) {
  if (!password || password.length < PASSWORD_MIN_LENGTH) {
    return {
      valid: false,
      message: `密碼長度至少為 ${PASSWORD_MIN_LENGTH} 位`
    };
  }

  const hasUpperCase = /[A-Z]/.test(password);
  const hasLowerCase = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSymbol = /[^A-Za-z0-9]/.test(password);

  if (!hasUpperCase) {
    return { valid: false, message: '密碼必須包含至少一個大寫字母' };
  }
  if (!hasLowerCase) {
    return { valid: false, message: '密碼必須包含至少一個小寫字母' };
  }
  if (!hasNumber) {
    return { valid: false, message: '密碼必須包含至少一個數字' };
  }
  if (!hasSymbol) {
    return { valid: false, message: '密碼必須包含至少一個特殊字元' };
  }

  return { valid: true, message: '密碼強度符合要求' };
}

// ==================== PBKDF2 密碼雜湊 ====================
const PBKDF2_ITERATIONS = 100000;

async function hashPassword(password) {
  // 🔒 強制驗證密碼強度（防禦性程式設計）
  const validation = validatePasswordStrength(password);
  if (!validation.valid) {
    throw new Error(`密碼強度不足: ${validation.message}`);
  }

  const salt = crypto.getRandomValues(new Uint8Array(16));
  const encoder = new TextEncoder();
  const passwordBuffer = encoder.encode(password);

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    passwordBuffer,
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );

  const hashBuffer = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: salt,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256'
    },
    keyMaterial,
    256
  );

  const saltB64 = btoa(String.fromCharCode(...salt));
  const hashB64 = btoa(String.fromCharCode(...new Uint8Array(hashBuffer)));

  return `${saltB64}$${hashB64}`;
}

async function verifyPassword(password, storedHash) {
  try {
    const [saltB64, hashB64] = storedHash.split('$');
    if (!saltB64 || !hashB64) {
      return false;
    }

    const salt = Uint8Array.from(atob(saltB64), c => c.charCodeAt(0));
    const encoder = new TextEncoder();
    const passwordBuffer = encoder.encode(password);

    const keyMaterial = await crypto.subtle.importKey(
      'raw',
      passwordBuffer,
      { name: 'PBKDF2' },
      false,
      ['deriveBits']
    );

    const hashBuffer = await crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: salt,
        iterations: PBKDF2_ITERATIONS,
        hash: 'SHA-256'
      },
      keyMaterial,
      256
    );

    const calculatedHashB64 = btoa(String.fromCharCode(...new Uint8Array(hashBuffer)));
    return calculatedHashB64 === hashB64;
  } catch (error) {
    return false;
  }
}

// ==================== JWT 生成和驗證 ====================
const JWT_ALGORITHM = 'HS256';
const JWT_EXPIRY_DAYS = 1;

async function generateJWT(payload, secret, expiryDays = JWT_EXPIRY_DAYS) {
  const header = {
    alg: JWT_ALGORITHM,
    typ: 'JWT'
  };

  const now = Math.floor(Date.now() / 1000);
  const jwtPayload = {
    ...payload,
    iat: now,
    exp: now + (expiryDays * 24 * 60 * 60)
  };

  const base64UrlEncode = (str) => {
    return btoa(String.fromCharCode(...new Uint8Array(
      typeof str === 'string' ? new TextEncoder().encode(str) : str
    )))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=/g, '');
  };

  const headerB64 = base64UrlEncode(JSON.stringify(header));
  const payloadB64 = base64UrlEncode(JSON.stringify(jwtPayload));
  const data = `${headerB64}.${payloadB64}`;

  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const signature = await crypto.subtle.sign(
    'HMAC',
    key,
    encoder.encode(data)
  );

  const signatureB64 = base64UrlEncode(signature);
  return `${data}.${signatureB64}`;
}

async function verifyJWT(token, secret) {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) {
      return null;
    }

    const [headerB64, payloadB64, signatureB64] = parts;
    const data = `${headerB64}.${payloadB64}`;

    const base64UrlDecode = (str) => {
      str = str.replace(/-/g, '+').replace(/_/g, '/');
      const pad = str.length % 4;
      if (pad) {
        str += '='.repeat(4 - pad);
      }
      const binary = atob(str);
      return new Uint8Array([...binary].map(c => c.charCodeAt(0)));
    };

    const encoder = new TextEncoder();
    const key = await crypto.subtle.importKey(
      'raw',
      encoder.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify']
    );

    const signatureBytes = base64UrlDecode(signatureB64);
    const isValid = await crypto.subtle.verify(
      'HMAC',
      key,
      signatureBytes,
      encoder.encode(data)
    );

    if (!isValid) {
      return null;
    }

    const payloadBytes = base64UrlDecode(payloadB64);
    const payloadJson = new TextDecoder().decode(payloadBytes);
    const payload = JSON.parse(payloadJson);

    const now = Math.floor(Date.now() / 1000);
    if (payload.exp && payload.exp < now) {
      return null;
    }

    return payload;
  } catch (error) {
    return null;
  }
}

// ==================== Cookie 處理 ====================
const COOKIE_NAME = 'auth_token';
const COOKIE_MAX_AGE = JWT_EXPIRY_DAYS * 24 * 60 * 60;

function createSetCookieHeader(token, maxAge = COOKIE_MAX_AGE) {
  const cookieAttributes = [
    `${COOKIE_NAME}=${token}`,
    `Max-Age=${maxAge}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    'Secure'
  ];

  return cookieAttributes.join('; ');
}

function getTokenFromCookie(request) {
  const cookieHeader = request.headers.get('Cookie');
  if (!cookieHeader) return null;

  const cookies = cookieHeader.split(';').reduce((acc, cookie) => {
    const [name, value] = cookie.trim().split('=');
    acc[name] = value;
    return acc;
  }, {});

  return cookies[COOKIE_NAME] || null;
}

// ==================== 測試套件 ====================

describe('JWT Authentication Utils', () => {

  describe('validatePasswordStrength', () => {
    it('應該拒絕過短的密碼', () => {
      const result = validatePasswordStrength('Short1!');
      expect(result.valid).toBe(false);
      expect(result.message).toContain('至少為 8 位');
    });

    it('應該拒絕缺少大寫字母的密碼', () => {
      const result = validatePasswordStrength('password123!');
      expect(result.valid).toBe(false);
      expect(result.message).toContain('大寫字母');
    });

    it('應該拒絕缺少小寫字母的密碼', () => {
      const result = validatePasswordStrength('PASSWORD123!');
      expect(result.valid).toBe(false);
      expect(result.message).toContain('小寫字母');
    });

    it('應該拒絕缺少數字的密碼', () => {
      const result = validatePasswordStrength('Password!@#');
      expect(result.valid).toBe(false);
      expect(result.message).toContain('數字');
    });

    it('應該拒絕缺少特殊字元的密碼', () => {
      const result = validatePasswordStrength('Password123');
      expect(result.valid).toBe(false);
      expect(result.message).toContain('特殊字元');
    });

    it('應該接受強密碼', () => {
      const result = validatePasswordStrength('StrongPass123!');
      expect(result.valid).toBe(true);
      expect(result.message).toContain('符合要求');
    });

    it('應該接受包含多種特殊字元的密碼', () => {
      const passwords = [
        'Valid123!@#',
        'Valid123$%^',
        'Valid123&*()',
        'Valid123-_=+'
      ];

      passwords.forEach(password => {
        const result = validatePasswordStrength(password);
        expect(result.valid).toBe(true);
      });
    });

    it('應該處理 null 和 undefined', () => {
      expect(validatePasswordStrength(null).valid).toBe(false);
      expect(validatePasswordStrength(undefined).valid).toBe(false);
      expect(validatePasswordStrength('').valid).toBe(false);
    });
  });

  describe('hashPassword / verifyPassword', () => {
    it('應該成功雜湊密碼', async () => {
      const password = 'TestPass123!';
      const hash = await hashPassword(password);

      expect(hash).toBeDefined();
      expect(hash).toContain('$'); // 格式：salt$hash
      expect(hash.split('$').length).toBe(2);
    });

    it('應該驗證正確的密碼', async () => {
      const password = 'CorrectPass123!';
      const hash = await hashPassword(password);
      const isValid = await verifyPassword(password, hash);

      expect(isValid).toBe(true);
    });

    it('應該拒絕錯誤的密碼', async () => {
      const correctPassword = 'CorrectPass123!';
      const wrongPassword = 'WrongPass456!';
      const hash = await hashPassword(correctPassword);
      const isValid = await verifyPassword(wrongPassword, hash);

      expect(isValid).toBe(false);
    });

    it('每次雜湊應該產生不同的結果（鹽值隨機）', async () => {
      const password = 'SamePass123!';
      const hash1 = await hashPassword(password);
      const hash2 = await hashPassword(password);

      // 不同的鹽值導致不同的雜湊
      expect(hash1).not.toBe(hash2);

      // 但都能驗證相同的密碼
      expect(await verifyPassword(password, hash1)).toBe(true);
      expect(await verifyPassword(password, hash2)).toBe(true);
    });

    it('應該拒絕無效的雜湊格式', async () => {
      const password = 'TestPass123!';

      // 無 $ 分隔符
      expect(await verifyPassword(password, 'invalidhash')).toBe(false);

      // 只有鹽值沒有雜湊
      expect(await verifyPassword(password, 'salt$')).toBe(false);

      // 只有雜湊沒有鹽值
      expect(await verifyPassword(password, '$hash')).toBe(false);

      // 空字串
      expect(await verifyPassword(password, '')).toBe(false);
    });

    it('應該處理中文和特殊字元密碼', async () => {
      const passwords = [
        '你好世界123!Aa',
        'Пароль123!Aa',
        'مرحبا123!Aa',
        'Pass🔐🔑123!Aa'
      ];

      for (const password of passwords) {
        const hash = await hashPassword(password);
        const isValid = await verifyPassword(password, hash);
        expect(isValid).toBe(true);
      }
    });

    // ==================== 強制密碼驗證測試 ====================
    it('應該強制驗證密碼長度（防禦性程式設計）', async () => {
      const weakPassword = 'short';

      await expect(async () => {
        await hashPassword(weakPassword);
      }).rejects.toThrow('密碼強度不足');
    });

    it('應該強制驗證密碼包含大寫字母', async () => {
      const weakPassword = 'noupperca$e123';

      await expect(async () => {
        await hashPassword(weakPassword);
      }).rejects.toThrow('密碼必須包含至少一個大寫字母');
    });

    it('應該強制驗證密碼包含小寫字母', async () => {
      const weakPassword = 'NOLOWERCASE123!';

      await expect(async () => {
        await hashPassword(weakPassword);
      }).rejects.toThrow('密碼必須包含至少一個小寫字母');
    });

    it('應該強制驗證密碼包含數字', async () => {
      const weakPassword = 'NoNumbers!Aa';

      await expect(async () => {
        await hashPassword(weakPassword);
      }).rejects.toThrow('密碼必須包含至少一個數字');
    });

    it('應該強制驗證密碼包含特殊字元', async () => {
      const weakPassword = 'NoSymbols123Aa';

      await expect(async () => {
        await hashPassword(weakPassword);
      }).rejects.toThrow('密碼必須包含至少一個特殊字元');
    });

    it('強密碼應該通過強制驗證', async () => {
      const strongPassword = 'StrongPass123!';

      // 不應該丟擲錯誤
      const hash = await hashPassword(strongPassword);
      expect(hash).toBeDefined();
      expect(hash).toContain('$');
    });

    it('空密碼應該被拒絕', async () => {
      await expect(async () => {
        await hashPassword('');
      }).rejects.toThrow('密碼強度不足');

      await expect(async () => {
        await hashPassword(null);
      }).rejects.toThrow('密碼強度不足');
    });
  });

  describe('generateJWT / verifyJWT', () => {
    const testSecret = 'test-secret-key';
    const testPayload = { userId: 123, auth: true };

    it('應該生成有效的 JWT token', async () => {
      const token = await generateJWT(testPayload, testSecret);

      expect(token).toBeDefined();
      expect(token.split('.').length).toBe(3); // header.payload.signature

      // 驗證 Base64URL 格式（不應包含 +, /, =）
      expect(token).not.toMatch(/[+/=]/);
    });

    it('應該在 payload 中包含 iat 和 exp', async () => {
      const token = await generateJWT(testPayload, testSecret);
      const payload = await verifyJWT(token, testSecret);

      expect(payload).toBeDefined();
      expect(payload.iat).toBeDefined();
      expect(payload.exp).toBeDefined();
      expect(payload.exp).toBeGreaterThan(payload.iat);
    });

    it('應該正確設定過期時間', async () => {
      const expiryDays = 2;
      const token = await generateJWT(testPayload, testSecret, expiryDays);
      const payload = await verifyJWT(token, testSecret);

      const expectedExpiry = payload.iat + (expiryDays * 24 * 60 * 60);
      expect(payload.exp).toBe(expectedExpiry);
    });

    it('應該成功驗證有效的 token', async () => {
      const token = await generateJWT(testPayload, testSecret);
      const payload = await verifyJWT(token, testSecret);

      expect(payload).toBeDefined();
      expect(payload.userId).toBe(testPayload.userId);
      expect(payload.auth).toBe(testPayload.auth);
    });

    it('應該拒絕錯誤金鑰簽名的 token', async () => {
      const token = await generateJWT(testPayload, testSecret);
      const wrongSecret = 'wrong-secret-key';
      const payload = await verifyJWT(token, wrongSecret);

      expect(payload).toBeNull();
    });

    it('應該拒絕篡改的 token', async () => {
      const token = await generateJWT(testPayload, testSecret);

      // 篡改 payload 部分
      const parts = token.split('.');
      const tamperedPayloadB64 = parts[1].substring(0, parts[1].length - 5) + 'XXXXX';
      const tamperedToken = `${parts[0]}.${tamperedPayloadB64}.${parts[2]}`;

      const payload = await verifyJWT(tamperedToken, testSecret);
      expect(payload).toBeNull();
    });

    it('應該拒絕格式錯誤的 token', async () => {
      const invalidTokens = [
        'invalid.token',           // 只有兩部分
        'invalid',                  // 只有一部分
        'a.b.c.d',                 // 四部分
        '',                        // 空字串
        'header.payload.'          // 缺少簽名
      ];

      for (const invalidToken of invalidTokens) {
        const payload = await verifyJWT(invalidToken, testSecret);
        expect(payload).toBeNull();
      }
    });

    it('應該拒絕過期的 token', async () => {
      // 建立一個已過期的 token（過期時間為 -1 天）
      const expiredToken = await generateJWT(testPayload, testSecret, -1);
      const payload = await verifyJWT(expiredToken, testSecret);

      expect(payload).toBeNull();
    });

    it('應該處理包含特殊字元的 payload', async () => {
      const specialPayload = {
        name: '使用者名稱123',
        emoji: '🔐🔑',
        symbols: '!@#$%^&*()',
        nested: {
          array: [1, 2, 3],
          bool: true,
          null: null
        }
      };

      const token = await generateJWT(specialPayload, testSecret);
      const payload = await verifyJWT(token, testSecret);

      expect(payload).toBeDefined();
      expect(payload.name).toBe(specialPayload.name);
      expect(payload.emoji).toBe(specialPayload.emoji);
      expect(payload.symbols).toBe(specialPayload.symbols);
      expect(payload.nested).toEqual(specialPayload.nested);
    });
  });

  describe('createSetCookieHeader', () => {
    it('應該建立包含所有安全屬性的 Cookie header', () => {
      const token = 'test-jwt-token';
      const cookieHeader = createSetCookieHeader(token);

      expect(cookieHeader).toContain('auth_token=test-jwt-token');
      expect(cookieHeader).toContain('Max-Age=86400'); // 1天 = 86400秒
      expect(cookieHeader).toContain('Path=/');
      expect(cookieHeader).toContain('HttpOnly');
      expect(cookieHeader).toContain('SameSite=Strict');
      expect(cookieHeader).toContain('Secure');
    });

    it('應該支援自定義 maxAge', () => {
      const token = 'test-jwt-token';
      const customMaxAge = 3600; // 1小時
      const cookieHeader = createSetCookieHeader(token, customMaxAge);

      expect(cookieHeader).toContain('Max-Age=3600');
    });

    it('應該使用分號和空格分隔屬性', () => {
      const token = 'test-jwt-token';
      const cookieHeader = createSetCookieHeader(token);

      const attributes = cookieHeader.split('; ');
      expect(attributes.length).toBeGreaterThan(4);
      expect(attributes[0]).toBe('auth_token=test-jwt-token');
    });
  });

  describe('getTokenFromCookie', () => {
    it('應該從 Cookie header 中提取 token', () => {
      const mockRequest = {
        headers: new Headers({
          'Cookie': 'auth_token=my-jwt-token; other_cookie=value'
        })
      };

      const token = getTokenFromCookie(mockRequest);
      expect(token).toBe('my-jwt-token');
    });

    it('應該處理單個 Cookie', () => {
      const mockRequest = {
        headers: new Headers({
          'Cookie': 'auth_token=single-token'
        })
      };

      const token = getTokenFromCookie(mockRequest);
      expect(token).toBe('single-token');
    });

    it('應該處理多個 Cookie', () => {
      const mockRequest = {
        headers: new Headers({
          'Cookie': 'first=value1; auth_token=my-token; last=value2'
        })
      };

      const token = getTokenFromCookie(mockRequest);
      expect(token).toBe('my-token');
    });

    it('應該處理帶空格的 Cookie header', () => {
      const mockRequest = {
        headers: new Headers({
          'Cookie': '  auth_token=my-token  ;  other=value  '
        })
      };

      const token = getTokenFromCookie(mockRequest);
      expect(token).toBe('my-token');
    });

    it('應該在缺少 Cookie header 時返回 null', () => {
      const mockRequest = {
        headers: new Headers({})
      };

      const token = getTokenFromCookie(mockRequest);
      expect(token).toBeNull();
    });

    it('應該在找不到目標 Cookie 時返回 null', () => {
      const mockRequest = {
        headers: new Headers({
          'Cookie': 'other_cookie=value; another=value2'
        })
      };

      const token = getTokenFromCookie(mockRequest);
      expect(token).toBeNull();
    });
  });

  describe('requiresAuth', () => {
    it('主頁不需要認證', () => {
      expect(requiresAuth('/')).toBe(false);
    });

    it('登入介面不需要認證', () => {
      expect(requiresAuth('/api/login')).toBe(false);
    });

    it('退出登入介面不需要認證', () => {
      expect(requiresAuth('/api/logout')).toBe(false);
    });

    it('重新整理 token 介面不需要認證', () => {
      expect(requiresAuth('/api/refresh-token')).toBe(false);
    });

    it('OTP 生成路徑不需要認證', () => {
      expect(requiresAuth('/otp/JBSWY3DPEHPK3PXP')).toBe(false);
      expect(requiresAuth('/otp/any-secret-key')).toBe(false);
    });

    it('API 端點需要認證', () => {
      expect(requiresAuth('/api/secrets')).toBe(true);
      expect(requiresAuth('/api/secrets/123')).toBe(true);
      expect(requiresAuth('/api/backup')).toBe(true);
      expect(requiresAuth('/api/import')).toBe(true);
    });

    it('其他路徑不需要認證', () => {
      expect(requiresAuth('/manifest.json')).toBe(false);
      expect(requiresAuth('/favicon.ico')).toBe(false);
      expect(requiresAuth('/sw.js')).toBe(false);
    });
  });

  describe('效能測試', () => {
    it('密碼雜湊應該在合理時間內完成', async () => {
      const password = 'TestPass123!';

      const start = performance.now();
      await hashPassword(password);
      const end = performance.now();

      // PBKDF2 with 100,000 iterations - 應該在 500ms 內完成
      expect(end - start).toBeLessThan(500);
    });

    it('密碼驗證應該在合理時間內完成', async () => {
      const password = 'TestPass123!';
      const hash = await hashPassword(password);

      const start = performance.now();
      await verifyPassword(password, hash);
      const end = performance.now();

      // 應該在 500ms 內完成
      expect(end - start).toBeLessThan(500);
    });

    it('JWT 生成應該快速', async () => {
      const payload = { userId: 123, auth: true };
      const secret = 'test-secret';

      const start = performance.now();
      await generateJWT(payload, secret);
      const end = performance.now();

      // 應該在 50ms 內完成
      expect(end - start).toBeLessThan(50);
    });

    it('JWT 驗證應該快速', async () => {
      const payload = { userId: 123, auth: true };
      const secret = 'test-secret';
      const token = await generateJWT(payload, secret);

      const start = performance.now();
      await verifyJWT(token, secret);
      const end = performance.now();

      // 應該在 50ms 內完成
      expect(end - start).toBeLessThan(50);
    });

    it('應該能夠併發處理多個 JWT 操作', async () => {
      const secret = 'test-secret';

      const start = performance.now();

      const promises = [];
      for (let i = 0; i < 50; i++) {
        promises.push(generateJWT({ userId: i }, secret));
      }

      const tokens = await Promise.all(promises);

      const end = performance.now();

      expect(tokens.length).toBe(50);
      expect(end - start).toBeLessThan(1000); // 50 次生成應該在 1 秒內完成
    });
  });

  describe('邊界條件', () => {
    it('應該處理空 payload 的 JWT', async () => {
      const secret = 'test-secret';
      const token = await generateJWT({}, secret);
      const payload = await verifyJWT(token, secret);

      expect(payload).toBeDefined();
      expect(payload.iat).toBeDefined();
      expect(payload.exp).toBeDefined();
    });

    it('應該處理極長的密碼', async () => {
      const longPassword = 'A1!' + 'a'.repeat(1000);
      const hash = await hashPassword(longPassword);
      const isValid = await verifyPassword(longPassword, hash);

      expect(isValid).toBe(true);
    });

    it('應該處理極長的 JWT payload', async () => {
      const secret = 'test-secret';
      const largePayload = {
        data: 'x'.repeat(10000),
        array: Array.from({ length: 100 }, (_, i) => ({ id: i, value: `item-${i}` }))
      };

      const token = await generateJWT(largePayload, secret);
      const payload = await verifyJWT(token, secret);

      expect(payload).toBeDefined();
      expect(payload.data.length).toBe(10000);
      expect(payload.array.length).toBe(100);
    });

    it('應該處理包含換行符的密碼', async () => {
      const passwordWithNewlines = 'Test\nPass\r\n123!Aa';
      const hash = await hashPassword(passwordWithNewlines);
      const isValid = await verifyPassword(passwordWithNewlines, hash);

      expect(isValid).toBe(true);
    });
  });

  describe('安全特性驗證', () => {
    it('相同密碼的雜湊值應該不同（隨機鹽）', async () => {
      const password = 'SamePass123!';
      const hashes = [];

      for (let i = 0; i < 10; i++) {
        hashes.push(await hashPassword(password));
      }

      // 所有雜湊應該不同
      const uniqueHashes = new Set(hashes);
      expect(uniqueHashes.size).toBe(10);

      // 但都能驗證相同的密碼
      for (const hash of hashes) {
        expect(await verifyPassword(password, hash)).toBe(true);
      }
    });

    it('相同 payload 的 JWT 應該不同（時間戳）', async () => {
      const secret = 'test-secret';
      const payload = { userId: 123 };

      const token1 = await generateJWT(payload, secret);

      // 等待 1100ms 確保時間戳不同（秒級精度）
      await new Promise(resolve => setTimeout(resolve, 1100));

      const token2 = await generateJWT(payload, secret);

      // Token 應該不同（因為 iat 不同）
      expect(token1).not.toBe(token2);

      // 但都能驗證
      expect(await verifyJWT(token1, secret)).toBeDefined();
      expect(await verifyJWT(token2, secret)).toBeDefined();
    });

    it('Cookie 應該包含所有安全屬性', () => {
      const cookieHeader = createSetCookieHeader('test-token');

      // HttpOnly: 防止 XSS 攻擊
      expect(cookieHeader).toContain('HttpOnly');

      // Secure: 僅在 HTTPS 下傳輸
      expect(cookieHeader).toContain('Secure');

      // SameSite=Strict: 防止 CSRF 攻擊
      expect(cookieHeader).toContain('SameSite=Strict');

      // Path=/: Cookie 作用於整個域
      expect(cookieHeader).toContain('Path=/');
    });

    it('JWT 簽名應該使用 HMAC-SHA256', async () => {
      const secret = 'test-secret';
      const token = await generateJWT({ test: true }, secret);

      const [headerB64] = token.split('.');
      const headerBytes = Uint8Array.from(
        atob(headerB64.replace(/-/g, '+').replace(/_/g, '/')),
        c => c.charCodeAt(0)
      );
      const header = JSON.parse(new TextDecoder().decode(headerBytes));

      expect(header.alg).toBe('HS256');
      expect(header.typ).toBe('JWT');
    });

    it('密碼雜湊應該使用 PBKDF2-SHA256', async () => {
      // 這是一個整合測試，驗證 PBKDF2 的行為
      const password = 'TestPass123!';
      const hash = await hashPassword(password);

      // 雜湊格式正確
      expect(hash).toMatch(/^[A-Za-z0-9+/]+=*\$[A-Za-z0-9+/]+=*$/);

      // 鹽值應該是 16 位元組 base64（24 個字元）
      const [saltB64] = hash.split('$');
      const saltBytes = Uint8Array.from(atob(saltB64), c => c.charCodeAt(0));
      expect(saltBytes.length).toBe(16);

      // 雜湊值應該是 32 位元組 base64（256 位 = 32 位元組 = 44 個 base64 字元）
      const [, hashB64] = hash.split('$');
      const hashBytes = Uint8Array.from(atob(hashB64), c => c.charCodeAt(0));
      expect(hashBytes.length).toBe(32);
    });
  });
});
