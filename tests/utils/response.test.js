/**
 * Response 工具模組測試
 * 測試標準化回應格式和安全頭處理
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  createJsonResponse,
  createErrorResponse,
  createSuccessResponse,
  createHtmlResponse
} from '../../src/utils/response.js';

// Mock security.js module
vi.mock('../../src/utils/security.js', () => ({
  getSecurityHeaders: vi.fn((request) => ({
    'Access-Control-Allow-Origin': 'https://example.com',
    'X-Frame-Options': 'DENY',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Permissions-Policy': 'geolocation=(), microphone=()'
  }))
}));

// 建立 Mock Request
function createMockRequest(origin = 'https://example.com') {
  return {
    headers: new Headers({
      'Origin': origin,
      'User-Agent': 'Mozilla/5.0'
    }),
    url: 'https://api.example.com/test'
  };
}

describe('Response Utils', () => {

  describe('createJsonResponse', () => {
    it('應該建立基本的 JSON 回應', async () => {
      const data = { message: 'Hello World' };
      const response = createJsonResponse(data);

      expect(response).toBeInstanceOf(Response);
      expect(response.status).toBe(200);
      expect(response.headers.get('Content-Type')).toBe('application/json');

      const body = await response.json();
      expect(body).toEqual(data);
    });

    it('應該使用預設的 200 狀態碼', async () => {
      const response = createJsonResponse({ test: 'data' });
      expect(response.status).toBe(200);
    });

    it('應該支援自定義狀態碼', async () => {
      const response = createJsonResponse({ error: 'Not Found' }, 404);
      expect(response.status).toBe(404);
    });

    it('帶 request 引數時應該包含安全頭', async () => {
      const request = createMockRequest();
      const response = createJsonResponse({ test: 'data' }, 200, request);

      expect(response.headers.get('Access-Control-Allow-Origin')).toBe('https://example.com');
      expect(response.headers.get('X-Frame-Options')).toBe('DENY');
      expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
    });

    it('不帶 request 引數時應該使用預設 CORS 設定', async () => {
      // 匯入重置函式（用於測試）
      const { _resetWarningFlag } = await import('../../src/utils/response.js');
      _resetWarningFlag(); // 重置警告標誌，確保此測試能觸發警告

      const consoleWarnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});

      const response = createJsonResponse({ test: 'data' });

      expect(response.headers.get('Access-Control-Allow-Origin')).toBe('*');
      expect(consoleWarnSpy).toHaveBeenCalledWith(
        expect.stringContaining('createJsonResponse 未提供 request 引數')
      );

      consoleWarnSpy.mockRestore();
    });

    it('應該支援額外的回應頭', async () => {
      const additionalHeaders = {
        'X-Custom-Header': 'custom-value',
        'Cache-Control': 'no-cache'
      };

      const response = createJsonResponse(
        { test: 'data' },
        200,
        null,
        additionalHeaders
      );

      expect(response.headers.get('X-Custom-Header')).toBe('custom-value');
      expect(response.headers.get('Cache-Control')).toBe('no-cache');
      expect(response.headers.get('Content-Type')).toBe('application/json');
    });

    it('額外的回應頭應該優先於安全頭', async () => {
      const request = createMockRequest();
      const additionalHeaders = {
        'Access-Control-Allow-Origin': 'https://override.com'
      };

      const response = createJsonResponse(
        { test: 'data' },
        200,
        request,
        additionalHeaders
      );

      // 額外的 headers 優先順序更高，應該覆蓋安全頭
      expect(response.headers.get('Access-Control-Allow-Origin')).toBe('https://override.com');
    });

    it('應該正確序列化複雜物件', async () => {
      const complexData = {
        user: { id: 1, name: 'Test User' },
        items: [1, 2, 3],
        nested: { deep: { value: 'test' } },
        中文: '支援中文',
        emoji: '🚀'
      };

      const response = createJsonResponse(complexData);
      const body = await response.json();

      expect(body).toEqual(complexData);
    });

    it('應該處理 null 和 undefined 資料', async () => {
      const response1 = createJsonResponse(null);
      const body1 = await response1.json();
      expect(body1).toBeNull();

      const response2 = createJsonResponse({ value: undefined });
      const body2 = await response2.json();
      expect(body2).toEqual({}); // JSON.stringify 會移除 undefined 值
    });
  });

  describe('createErrorResponse', () => {
    it('應該建立標準錯誤回應', async () => {
      const response = createErrorResponse(
        '驗證失敗',
        '金鑰格式不正確'
      );

      expect(response.status).toBe(500);
      expect(response.headers.get('Content-Type')).toBe('application/json');

      const body = await response.json();
      expect(body.error).toBe('驗證失敗');
      expect(body.message).toBe('金鑰格式不正確');
      expect(body.timestamp).toBeDefined();
    });

    it('應該使用預設的 500 狀態碼', async () => {
      const response = createErrorResponse('錯誤', '詳細資訊');
      expect(response.status).toBe(500);
    });

    it('應該支援自定義狀態碼', async () => {
      const response = createErrorResponse('未找到', '資源不存在', 404);
      expect(response.status).toBe(404);
    });

    it('timestamp 應該是有效的 ISO 8601 格式', async () => {
      const before = new Date();
      const response = createErrorResponse('錯誤', '詳細資訊');
      const after = new Date();

      const body = await response.json();
      const timestamp = new Date(body.timestamp);

      expect(timestamp).toBeInstanceOf(Date);
      expect(timestamp.getTime()).toBeGreaterThanOrEqual(before.getTime());
      expect(timestamp.getTime()).toBeLessThanOrEqual(after.getTime());
      expect(body.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    });

    it('帶 request 引數時應該包含安全頭', async () => {
      const request = createMockRequest();
      const response = createErrorResponse('錯誤', '詳細資訊', 500, request);

      expect(response.headers.get('X-Frame-Options')).toBe('DENY');
      expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
    });

    it('應該處理中文錯誤訊息', async () => {
      const response = createErrorResponse(
        '伺服器內部錯誤',
        '資料庫連線失敗，請稍後重試'
      );

      const body = await response.json();
      expect(body.error).toBe('伺服器內部錯誤');
      expect(body.message).toBe('資料庫連線失敗，請稍後重試');
    });
  });

  describe('createSuccessResponse', () => {
    it('應該建立標準成功回應', async () => {
      const data = { id: 1, name: 'Test' };
      const response = createSuccessResponse(data, '操作成功');

      expect(response.status).toBe(200);
      expect(response.headers.get('Content-Type')).toBe('application/json');

      const body = await response.json();
      expect(body.success).toBe(true);
      expect(body.message).toBe('操作成功');
      expect(body.data).toEqual(data);
    });

    it('應該固定使用 200 狀態碼', async () => {
      const response = createSuccessResponse({ test: 'data' }, '成功');
      expect(response.status).toBe(200);
    });

    it('帶 request 引數時應該包含安全頭', async () => {
      const request = createMockRequest();
      const response = createSuccessResponse(
        { test: 'data' },
        '成功',
        request
      );

      expect(response.headers.get('Access-Control-Allow-Origin')).toBe('https://example.com');
    });

    it('應該支援空資料物件', async () => {
      const response = createSuccessResponse({}, '操作完成');
      const body = await response.json();

      expect(body.success).toBe(true);
      expect(body.data).toEqual({});
    });

    it('應該支援陣列資料', async () => {
      const data = [1, 2, 3, 4, 5];
      const response = createSuccessResponse(data, '取得列表成功');
      const body = await response.json();

      expect(body.data).toEqual(data);
    });
  });

  describe('createHtmlResponse', () => {
    it('應該建立基本的 HTML 回應', async () => {
      const html = '<html><body>Hello World</body></html>';
      const response = createHtmlResponse(html);

      expect(response).toBeInstanceOf(Response);
      expect(response.status).toBe(200);
      expect(response.headers.get('Content-Type')).toBe('text/html; charset=utf-8');

      const body = await response.text();
      expect(body).toBe(html);
    });

    it('應該使用預設的 200 狀態碼', async () => {
      const response = createHtmlResponse('<html></html>');
      expect(response.status).toBe(200);
    });

    it('應該支援自定義狀態碼', async () => {
      const html = '<html><body>404 Not Found</body></html>';
      const response = createHtmlResponse(html, 404);
      expect(response.status).toBe(404);
    });

    it('帶 request 引數時應該包含安全頭', async () => {
      const request = createMockRequest();
      const html = '<html><body>Test</body></html>';
      const response = createHtmlResponse(html, 200, request);

      expect(response.headers.get('X-Frame-Options')).toBe('DENY');
      expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
      expect(response.headers.get('Referrer-Policy')).toBe('no-referrer');
    });

    it('不帶 request 引數時應該只有 Content-Type 頭', async () => {
      const html = '<html><body>Test</body></html>';
      const response = createHtmlResponse(html);

      expect(response.headers.get('Content-Type')).toBe('text/html; charset=utf-8');
      expect(response.headers.get('X-Frame-Options')).toBeNull();
    });

    it('應該處理包含中文的 HTML', async () => {
      const html = '<html><body><h1>你好世界</h1><p>測試內容🎉</p></body></html>';
      const response = createHtmlResponse(html);
      const body = await response.text();

      expect(body).toBe(html);
    });

    it('應該處理空 HTML 字串', async () => {
      const response = createHtmlResponse('');
      const body = await response.text();
      expect(body).toBe('');
    });
  });

  describe('整合測試', () => {
    it('所有回應函式都應該返回 Response 物件', () => {
      const jsonResp = createJsonResponse({ test: 'data' });
      const errorResp = createErrorResponse('錯誤', '詳情');
      const successResp = createSuccessResponse({ test: 'data' }, '成功');
      const htmlResp = createHtmlResponse('<html></html>');

      expect(jsonResp).toBeInstanceOf(Response);
      expect(errorResp).toBeInstanceOf(Response);
      expect(successResp).toBeInstanceOf(Response);
      expect(htmlResp).toBeInstanceOf(Response);
    });

    it('錯誤回應應該通過 createJsonResponse 實現', async () => {
      const errorResp = createErrorResponse('錯誤', '詳情', 400);

      expect(errorResp.headers.get('Content-Type')).toBe('application/json');

      const body = await errorResp.json();
      expect(body).toHaveProperty('error');
      expect(body).toHaveProperty('message');
      expect(body).toHaveProperty('timestamp');
    });

    it('成功回應應該通過 createJsonResponse 實現', async () => {
      const successResp = createSuccessResponse({ id: 1 }, '完成');

      expect(successResp.headers.get('Content-Type')).toBe('application/json');

      const body = await successResp.json();
      expect(body.success).toBe(true);
    });
  });

  describe('邊界條件', () => {
    it('應該處理極大的資料物件', async () => {
      const largeData = {
        items: Array.from({ length: 1000 }, (_, i) => ({
          id: i,
          name: `Item ${i}`,
          data: 'x'.repeat(100)
        }))
      };

      const response = createJsonResponse(largeData);
      const body = await response.json();

      expect(body.items).toHaveLength(1000);
    });

    it('應該處理極長的錯誤訊息', async () => {
      const longMessage = 'Error: ' + 'x'.repeat(10000);
      const response = createErrorResponse('錯誤', longMessage);
      const body = await response.json();

      expect(body.message).toBe(longMessage);
    });

    it('應該處理特殊字元', async () => {
      const specialData = {
        quote: '"quoted"',
        backslash: 'path\\to\\file',
        newline: 'line1\nline2',
        unicode: '\u0000\u001f',
        emoji: '😀🎉🚀'
      };

      const response = createJsonResponse(specialData);
      const body = await response.json();

      expect(body.quote).toBe('"quoted"');
      expect(body.emoji).toBe('😀🎉🚀');
    });
  });

  describe('效能測試', () => {
    it('建立 JSON 回應應該很快', () => {
      const start = performance.now();

      for (let i = 0; i < 1000; i++) {
        createJsonResponse({ index: i });
      }

      const end = performance.now();
      expect(end - start).toBeLessThan(200); // 1000 次呼叫應該在 200ms 內（允許效能波動）
    });

    it('建立錯誤回應應該很快', () => {
      const start = performance.now();

      for (let i = 0; i < 1000; i++) {
        createErrorResponse('錯誤', `錯誤 ${i}`);
      }

      const end = performance.now();
      expect(end - start).toBeLessThan(200); // 1000 次呼叫應該在 200ms 內（允許效能波動）
    });
  });
});
