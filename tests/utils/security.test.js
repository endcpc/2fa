/**
 * Security 安全設定模組測試
 * 測試 CORS、CSP、預檢請求等安全功能
 */

import { describe, it, expect } from 'vitest';
import {
  getAllowedOrigin,
  getSecurityHeaders,
  getCorsPreflightHeaders,
  isPreflightRequest,
  createPreflightResponse,
  mergeSecurityHeaders,
  getCSPPolicy
} from '../../src/utils/security.js';

// ==================== Mock 工具 ====================

/**
 * 建立 Mock Request
 * @param {Object} options - 設定選項
 * @param {string} options.host - Host header
 * @param {string} options.origin - Origin header
 * @param {string} options.method - HTTP 方法
 * @param {Object} options.headers - 額外的 headers
 */
function createMockRequest({
  host = 'example.com',
  origin = null,
  method = 'GET',
  headers = {}
} = {}) {
  const requestHeaders = new Headers({
    'Host': host,
    ...headers
  });

  if (origin) {
    requestHeaders.set('Origin', origin);
  }

  return {
    method,
    headers: requestHeaders,
    url: `https://${host}/api/test`
  };
}

// ==================== 測試套件 ====================

describe('Security Utils', () => {

  describe('getAllowedOrigin', () => {
    it('同源請求應該返回 Origin', () => {
      const request = createMockRequest({
        host: 'example.com',
        origin: 'https://example.com'
      });

      const result = getAllowedOrigin(request);
      expect(result).toBe('https://example.com');
    });

    it('同源請求（HTTP）應該返回 Origin', () => {
      const request = createMockRequest({
        host: 'localhost:8787',
        origin: 'http://localhost:8787'
      });

      const result = getAllowedOrigin(request);
      expect(result).toBe('http://localhost:8787');
    });

    it('不同源請求應該返回 null', () => {
      const request = createMockRequest({
        host: 'example.com',
        origin: 'https://evil.com'
      });

      const result = getAllowedOrigin(request);
      expect(result).toBeNull();
    });

    it('沒有 Origin header 應該返回 null', () => {
      const request = createMockRequest({
        host: 'example.com',
        origin: null
      });

      const result = getAllowedOrigin(request);
      expect(result).toBeNull();
    });

    it('localhost 不同埠應該允許', () => {
      const request = createMockRequest({
        host: 'localhost:8787',
        origin: 'http://localhost:3000'
      });

      const result = getAllowedOrigin(request);
      expect(result).toBe('http://localhost:3000');
    });

    it('127.0.0.1 不同埠應該允許', () => {
      const request = createMockRequest({
        host: '127.0.0.1:8787',
        origin: 'http://127.0.0.1:3000'
      });

      const result = getAllowedOrigin(request);
      expect(result).toBe('http://127.0.0.1:3000');
    });

    it('localhost 和 127.0.0.1 互相應該允許', () => {
      const request1 = createMockRequest({
        host: 'localhost:8787',
        origin: 'http://127.0.0.1:3000'
      });

      const result1 = getAllowedOrigin(request1);
      expect(result1).toBe('http://127.0.0.1:3000');

      const request2 = createMockRequest({
        host: '127.0.0.1:8787',
        origin: 'http://localhost:3000'
      });

      const result2 = getAllowedOrigin(request2);
      expect(result2).toBe('http://localhost:3000');
    });

    it('子域名應該被拒絕', () => {
      const request = createMockRequest({
        host: 'example.com',
        origin: 'https://sub.example.com'
      });

      const result = getAllowedOrigin(request);
      expect(result).toBeNull();
    });

    it('同 Host 的 HTTP 協議應該被允許（本地開發支援）', () => {
      const request = createMockRequest({
        host: 'example.com',
        origin: 'http://example.com'  // HTTP 也被允許
      });

      const result = getAllowedOrigin(request);
      expect(result).toBe('http://example.com');
    });

    it('沒有 Host header 應該返回 null', () => {
      const request = {
        method: 'GET',
        headers: new Headers({
          'Origin': 'https://example.com'
        })
      };

      const result = getAllowedOrigin(request);
      expect(result).toBeNull();
    });
  });

  describe('getSecurityHeaders', () => {
    it('應該返回完整的安全頭（預設設定）', () => {
      const request = createMockRequest({
        host: 'example.com',
        origin: 'https://example.com'
      });

      const headers = getSecurityHeaders(request);

      // CORS headers
      expect(headers['Access-Control-Allow-Origin']).toBe('https://example.com');
      expect(headers['Access-Control-Allow-Credentials']).toBe('true');
      expect(headers['Vary']).toBe('Origin');

      // CSP header
      expect(headers['Content-Security-Policy']).toBeDefined();
      expect(headers['Content-Security-Policy']).toContain("default-src 'self'");

      // Other security headers
      expect(headers['X-Frame-Options']).toBe('DENY');
      expect(headers['X-Content-Type-Options']).toBe('nosniff');
      expect(headers['X-XSS-Protection']).toBe('1; mode=block');
      expect(headers['Referrer-Policy']).toBe('strict-origin-when-cross-origin');
      expect(headers['Permissions-Policy']).toBe('geolocation=(), microphone=(), camera=()');
    });

    it('不同源請求不應該包含 CORS headers', () => {
      const request = createMockRequest({
        host: 'example.com',
        origin: 'https://evil.com'
      });

      const headers = getSecurityHeaders(request);

      expect(headers['Access-Control-Allow-Origin']).toBeUndefined();
      expect(headers['Access-Control-Allow-Credentials']).toBeUndefined();
      expect(headers['Vary']).toBeUndefined();

      // 其他安全頭應該存在
      expect(headers['X-Frame-Options']).toBe('DENY');
      expect(headers['Content-Security-Policy']).toBeDefined();
    });

    it('沒有 Origin header 不應該包含 CORS headers', () => {
      const request = createMockRequest({
        host: 'example.com',
        origin: null
      });

      const headers = getSecurityHeaders(request);

      expect(headers['Access-Control-Allow-Origin']).toBeUndefined();
      expect(headers['Access-Control-Allow-Credentials']).toBeUndefined();
      expect(headers['Vary']).toBeUndefined();
    });

    it('includeCors: false 不應該包含 CORS headers', () => {
      const request = createMockRequest({
        host: 'example.com',
        origin: 'https://example.com'
      });

      const headers = getSecurityHeaders(request, { includeCors: false });

      expect(headers['Access-Control-Allow-Origin']).toBeUndefined();
      expect(headers['Access-Control-Allow-Credentials']).toBeUndefined();

      // 其他安全頭應該存在
      expect(headers['X-Frame-Options']).toBe('DENY');
    });

    it('includeCredentials: false 不應該包含憑據頭', () => {
      const request = createMockRequest({
        host: 'example.com',
        origin: 'https://example.com'
      });

      const headers = getSecurityHeaders(request, { includeCredentials: false });

      expect(headers['Access-Control-Allow-Origin']).toBe('https://example.com');
      expect(headers['Access-Control-Allow-Credentials']).toBeUndefined();
    });

    it('includeCSP: false 不應該包含 CSP header', () => {
      const request = createMockRequest({
        host: 'example.com',
        origin: 'https://example.com'
      });

      const headers = getSecurityHeaders(request, { includeCSP: false });

      expect(headers['Content-Security-Policy']).toBeUndefined();

      // 其他安全頭應該存在
      expect(headers['X-Frame-Options']).toBe('DENY');
      expect(headers['Access-Control-Allow-Origin']).toBe('https://example.com');
    });

    it('應該支援所有選項組合', () => {
      const request = createMockRequest({
        host: 'example.com',
        origin: 'https://example.com'
      });

      const headers = getSecurityHeaders(request, {
        includeCors: false,
        includeCredentials: false,
        includeCSP: false
      });

      // 只有基礎安全頭
      expect(headers['Access-Control-Allow-Origin']).toBeUndefined();
      expect(headers['Content-Security-Policy']).toBeUndefined();
      expect(headers['X-Frame-Options']).toBe('DENY');
      expect(headers['X-Content-Type-Options']).toBe('nosniff');
    });
  });

  describe('isPreflightRequest', () => {
    it('OPTIONS + Access-Control-Request-Method 應該識別為預檢請求', () => {
      const request = createMockRequest({
        method: 'OPTIONS',
        headers: {
          'Access-Control-Request-Method': 'POST'
        }
      });

      expect(isPreflightRequest(request)).toBe(true);
    });

    it('OPTIONS 但沒有 Access-Control-Request-Method 不是預檢請求', () => {
      const request = createMockRequest({
        method: 'OPTIONS'
      });

      expect(isPreflightRequest(request)).toBe(false);
    });

    it('GET 請求不是預檢請求', () => {
      const request = createMockRequest({
        method: 'GET',
        headers: {
          'Access-Control-Request-Method': 'POST'
        }
      });

      expect(isPreflightRequest(request)).toBe(false);
    });

    it('POST 請求不是預檢請求', () => {
      const request = createMockRequest({
        method: 'POST'
      });

      expect(isPreflightRequest(request)).toBe(false);
    });
  });

  describe('getCorsPreflightHeaders', () => {
    it('同源預檢請求應該返回完整的 CORS 頭', () => {
      const request = createMockRequest({
        host: 'example.com',
        origin: 'https://example.com'
      });

      const headers = getCorsPreflightHeaders(request);

      expect(headers['Access-Control-Allow-Origin']).toBe('https://example.com');
      expect(headers['Access-Control-Allow-Methods']).toBe('GET, POST, PUT, DELETE, OPTIONS');
      expect(headers['Access-Control-Allow-Headers']).toBe('Content-Type, Authorization, X-Requested-With');
      expect(headers['Access-Control-Allow-Credentials']).toBe('true');
      expect(headers['Access-Control-Max-Age']).toBe('86400');
      expect(headers['Vary']).toBe('Origin');
    });

    it('不同源預檢請求應該返回空物件', () => {
      const request = createMockRequest({
        host: 'example.com',
        origin: 'https://evil.com'
      });

      const headers = getCorsPreflightHeaders(request);

      expect(headers).toEqual({});
      expect(Object.keys(headers)).toHaveLength(0);
    });

    it('沒有 Origin 應該返回空物件', () => {
      const request = createMockRequest({
        host: 'example.com',
        origin: null
      });

      const headers = getCorsPreflightHeaders(request);

      expect(headers).toEqual({});
    });
  });

  describe('createPreflightResponse', () => {
    it('有效的預檢請求應該返回 204 回應', () => {
      const request = createMockRequest({
        host: 'example.com',
        origin: 'https://example.com',
        method: 'OPTIONS',
        headers: {
          'Access-Control-Request-Method': 'POST'
        }
      });

      const response = createPreflightResponse(request);

      expect(response).toBeInstanceOf(Response);
      expect(response.status).toBe(204);
      expect(response.headers.get('Access-Control-Allow-Origin')).toBe('https://example.com');
      expect(response.headers.get('Access-Control-Allow-Methods')).toContain('POST');
    });

    it('不同源的預檢請求應該返回 403', () => {
      const request = createMockRequest({
        host: 'example.com',
        origin: 'https://evil.com',
        method: 'OPTIONS',
        headers: {
          'Access-Control-Request-Method': 'POST'
        }
      });

      const response = createPreflightResponse(request);

      expect(response).toBeInstanceOf(Response);
      expect(response.status).toBe(403);
      expect(response.headers.get('Content-Type')).toBe('text/plain');
    });

    it('非預檢請求應該返回 null', () => {
      const request = createMockRequest({
        method: 'GET'
      });

      const response = createPreflightResponse(request);

      expect(response).toBeNull();
    });

    it('OPTIONS 但缺少 Access-Control-Request-Method 應該返回 null', () => {
      const request = createMockRequest({
        method: 'OPTIONS'
      });

      const response = createPreflightResponse(request);

      expect(response).toBeNull();
    });
  });

  describe('mergeSecurityHeaders', () => {
    it('應該正確合併安全頭和現有 headers', () => {
      const request = createMockRequest({
        host: 'example.com',
        origin: 'https://example.com'
      });

      const existingHeaders = {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-cache'
      };

      const merged = mergeSecurityHeaders(request, existingHeaders);

      // 應該包含安全頭
      expect(merged['X-Frame-Options']).toBe('DENY');
      expect(merged['Access-Control-Allow-Origin']).toBe('https://example.com');

      // 應該包含現有 headers
      expect(merged['Content-Type']).toBe('application/json');
      expect(merged['Cache-Control']).toBe('no-cache');
    });

    it('現有 headers 應該優先於安全頭', () => {
      const request = createMockRequest({
        host: 'example.com',
        origin: 'https://example.com'
      });

      const existingHeaders = {
        'X-Frame-Options': 'SAMEORIGIN'  // 覆蓋預設的 'DENY'
      };

      const merged = mergeSecurityHeaders(request, existingHeaders);

      expect(merged['X-Frame-Options']).toBe('SAMEORIGIN');
    });

    it('沒有現有 headers 應該只返回安全頭', () => {
      const request = createMockRequest({
        host: 'example.com',
        origin: 'https://example.com'
      });

      const merged = mergeSecurityHeaders(request);

      expect(merged['X-Frame-Options']).toBe('DENY');
      expect(merged['Access-Control-Allow-Origin']).toBe('https://example.com');
    });

    it('應該支援 options 引數', () => {
      const request = createMockRequest({
        host: 'example.com',
        origin: 'https://example.com'
      });

      const merged = mergeSecurityHeaders(request, {}, { includeCSP: false });

      expect(merged['Content-Security-Policy']).toBeUndefined();
      expect(merged['X-Frame-Options']).toBe('DENY');
    });
  });

  describe('getCSPPolicy', () => {
    it('應該返回完整的 CSP 策略字串', () => {
      const csp = getCSPPolicy();

      expect(typeof csp).toBe('string');
      expect(csp).toBeTruthy();
    });

    it('CSP 策略應該包含必要的指令', () => {
      const csp = getCSPPolicy();

      expect(csp).toContain("default-src 'self'");
      expect(csp).toContain("script-src");
      expect(csp).toContain("style-src");
      expect(csp).toContain("img-src");
      expect(csp).toContain("connect-src");
      expect(csp).toContain("font-src");
      expect(csp).toContain("object-src 'none'");
      expect(csp).toContain("frame-ancestors 'none'");
      expect(csp).toContain("upgrade-insecure-requests");
    });

    it('CSP 策略應該允許必要的 CDN 域名', () => {
      const csp = getCSPPolicy();

      expect(csp).toContain('cdn.jsdelivr.net');
      expect(csp).toContain('cdnjs.cloudflare.com');
    });

    it('CSP 策略應該使用分號分隔', () => {
      const csp = getCSPPolicy();

      // 應該包含至少 10 個分號（有多個指令）
      const semicolonCount = (csp.match(/;/g) || []).length;
      expect(semicolonCount).toBeGreaterThanOrEqual(10);
    });
  });

  describe('整合測試', () => {
    it('完整的同源請求流程', () => {
      const request = createMockRequest({
        host: 'example.com',
        origin: 'https://example.com',
        method: 'POST'
      });

      // 1. 檢查不是預檢請求
      expect(isPreflightRequest(request)).toBe(false);

      // 2. 取得允許的 Origin
      const allowedOrigin = getAllowedOrigin(request);
      expect(allowedOrigin).toBe('https://example.com');

      // 3. 取得安全頭
      const headers = getSecurityHeaders(request);
      expect(headers['Access-Control-Allow-Origin']).toBe('https://example.com');
      expect(headers['X-Frame-Options']).toBe('DENY');
      expect(headers['Content-Security-Policy']).toBeDefined();
    });

    it('完整的預檢請求流程', () => {
      const request = createMockRequest({
        host: 'example.com',
        origin: 'https://example.com',
        method: 'OPTIONS',
        headers: {
          'Access-Control-Request-Method': 'DELETE'
        }
      });

      // 1. 識別為預檢請求
      expect(isPreflightRequest(request)).toBe(true);

      // 2. 建立預檢回應
      const response = createPreflightResponse(request);
      expect(response).toBeInstanceOf(Response);
      expect(response.status).toBe(204);

      // 3. 驗證預檢回應頭
      expect(response.headers.get('Access-Control-Allow-Methods')).toContain('DELETE');
      expect(response.headers.get('Access-Control-Max-Age')).toBe('86400');
    });

    it('完整的跨域拒絕流程', () => {
      const request = createMockRequest({
        host: 'example.com',
        origin: 'https://evil.com',
        method: 'POST'
      });

      // 1. Origin 不被允許
      const allowedOrigin = getAllowedOrigin(request);
      expect(allowedOrigin).toBeNull();

      // 2. 安全頭中不包含 CORS
      const headers = getSecurityHeaders(request);
      expect(headers['Access-Control-Allow-Origin']).toBeUndefined();

      // 3. 但仍包含其他安全頭
      expect(headers['X-Frame-Options']).toBe('DENY');
      expect(headers['Content-Security-Policy']).toBeDefined();
    });
  });

  describe('邊界條件', () => {
    it('應該處理空的 Host', () => {
      const request = {
        method: 'GET',
        headers: new Headers({
          'Origin': 'https://example.com'
        })
      };

      const result = getAllowedOrigin(request);
      expect(result).toBeNull();
    });

    it('應該處理畸形的 Origin URL', () => {
      const request = createMockRequest({
        host: 'localhost:8787',
        origin: 'not-a-valid-url'
      });

      // 畸形 URL 會導致 new URL() 丟擲 TypeError
      // 這是當前實現的行為（在 localhost 特殊處理時解析 URL）
      expect(() => getAllowedOrigin(request)).toThrow(TypeError);
    });

    it('應該處理埠號', () => {
      const request = createMockRequest({
        host: 'example.com:8080',
        origin: 'https://example.com:8080'
      });

      const result = getAllowedOrigin(request);
      expect(result).toBe('https://example.com:8080');
    });

    it('應該處理 IPv6 地址', () => {
      const request = createMockRequest({
        host: '[::1]:8787',
        origin: 'http://[::1]:8787'
      });

      const result = getAllowedOrigin(request);
      expect(result).toBe('http://[::1]:8787');
    });

    it('mergeSecurityHeaders 應該處理 null existingHeaders', () => {
      const request = createMockRequest({
        host: 'example.com',
        origin: 'https://example.com'
      });

      const merged = mergeSecurityHeaders(request, null);

      expect(merged['X-Frame-Options']).toBe('DENY');
    });

    it('getCSPPolicy 不需要引數', () => {
      expect(() => getCSPPolicy()).not.toThrow();
      const csp = getCSPPolicy();
      expect(csp).toBeTruthy();
    });
  });

  describe('效能測試', () => {
    it('getAllowedOrigin 應該快速執行', () => {
      const request = createMockRequest({
        host: 'example.com',
        origin: 'https://example.com'
      });

      const start = performance.now();
      for (let i = 0; i < 1000; i++) {
        getAllowedOrigin(request);
      }
      const end = performance.now();

      expect(end - start).toBeLessThan(50); // 1000 次呼叫 < 50ms
    });

    it('getSecurityHeaders 應該快速執行', () => {
      const request = createMockRequest({
        host: 'example.com',
        origin: 'https://example.com'
      });

      const start = performance.now();
      for (let i = 0; i < 1000; i++) {
        getSecurityHeaders(request);
      }
      const end = performance.now();

      expect(end - start).toBeLessThan(100); // 1000 次呼叫 < 100ms
    });
  });
});
