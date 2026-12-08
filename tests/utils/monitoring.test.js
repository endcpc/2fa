/**
 * Monitoring 監控系統測試
 * 測試錯誤追蹤、效能監控、Sentry 整合
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  ErrorSeverity,
  MonitoringConfig,
  MonitoringManager,
  ErrorMonitor,
  PerformanceMonitor,
  getMonitoring,
  resetMonitoring,
  monitoring
} from '../../src/utils/monitoring.js';

// ==================== Mock 設定 ====================

// Mock logger module
vi.mock('../../src/utils/logger.js', () => ({
  getLogger: vi.fn(() => ({
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn()
  }))
}));

// ==================== 測試輔助工具 ====================

/**
 * 建立 Mock Sentry 物件
 */
function createMockSentry() {
  return {
    init: vi.fn(),
    captureException: vi.fn(),
    captureMessage: vi.fn(),
    addBreadcrumb: vi.fn(),
    setUser: vi.fn()
  };
}

/**
 * 建立 Mock 環境變數
 */
function createMockEnv(overrides = {}) {
  return {
    SENTRY_DSN: null,
    ENVIRONMENT: 'test',
    VERSION: '1.0.0',
    ERROR_SAMPLE_RATE: '1.0',
    TRACE_SAMPLE_RATE: '0.1',
    ENABLE_PERFORMANCE_MONITORING: 'true',
    SLOW_REQUEST_THRESHOLD: '3000',
    ...overrides
  };
}

/**
 * 建立 Mock Request
 */
function createMockRequest(method = 'GET', url = 'https://example.com/api/test') {
  return {
    method,
    url,
    headers: new Headers({
      'user-agent': 'Test Agent'
    })
  };
}

// ==================== 測試套件 ====================

describe('Monitoring System', () => {

  beforeEach(() => {
    resetMonitoring();
    vi.clearAllMocks();
    vi.restoreAllMocks();
    // 清除全域性 Sentry
    global.Sentry = undefined;
  });

  afterEach(() => {
    resetMonitoring();
  });

  // ==================== ErrorSeverity 列舉 ====================

  describe('ErrorSeverity 列舉', () => {
    it('應該定義所有嚴重度級別', () => {
      expect(ErrorSeverity.DEBUG).toBe('debug');
      expect(ErrorSeverity.INFO).toBe('info');
      expect(ErrorSeverity.WARNING).toBe('warning');
      expect(ErrorSeverity.ERROR).toBe('error');
      expect(ErrorSeverity.FATAL).toBe('fatal');
    });
  });

  // ==================== MonitoringConfig ====================

  describe('MonitoringConfig', () => {
    it('應該使用預設設定建立', () => {
      const config = new MonitoringConfig();

      expect(config.sentryDsn).toBeNull();
      expect(config.sentryEnabled).toBeFalsy(); // undefined when no DSN
      expect(config.sentryEnvironment).toBe('production');
      expect(config.sentryRelease).toBeNull();
      expect(config.errorSampleRate).toBe(1.0);
      expect(config.traceSampleRate).toBe(0.1);
      expect(config.enablePerformanceMonitoring).toBe(true);
      expect(config.slowRequestThreshold).toBe(3000);
      expect(config.environment).toBe('production');
      expect(config.serviceName).toBe('2fa');
      expect(config.version).toBe('1.5.0');
    });

    it('應該使用自定義設定建立', () => {
      const config = new MonitoringConfig({
        sentryDsn: 'https://example.com/sentry',
        sentryEnabled: true,
        sentryEnvironment: 'staging',
        sentryRelease: '1.2.3',
        errorSampleRate: 0.5,
        traceSampleRate: 0.2,
        enablePerformanceMonitoring: false,
        slowRequestThreshold: 5000,
        environment: 'development',
        serviceName: 'test-service',
        version: '3.0.0'
      });

      expect(config.sentryDsn).toBe('https://example.com/sentry');
      expect(config.sentryEnabled).toBeTruthy(); // Truthy (DSN string) when both provided
      expect(config.sentryEnvironment).toBe('staging');
      expect(config.sentryRelease).toBe('1.2.3');
      expect(config.errorSampleRate).toBe(0.5);
      expect(config.traceSampleRate).toBe(0.2);
      expect(config.enablePerformanceMonitoring).toBe(false);
      expect(config.slowRequestThreshold).toBe(5000);
      expect(config.environment).toBe('development');
      expect(config.serviceName).toBe('test-service');
      expect(config.version).toBe('3.0.0');
    });

    it('sentryEnabled 應該依賴 sentryDsn', () => {
      const config1 = new MonitoringConfig({ sentryEnabled: true });
      expect(config1.sentryEnabled).toBeFalsy(); // No DSN → falsy

      const config2 = new MonitoringConfig({
        sentryDsn: 'https://example.com',
        sentryEnabled: true
      });
      expect(config2.sentryEnabled).toBeTruthy(); // Has DSN → truthy
    });

    it('enablePerformanceMonitoring 預設為 true', () => {
      const config = new MonitoringConfig({ enablePerformanceMonitoring: undefined });
      expect(config.enablePerformanceMonitoring).toBe(true);
    });

    describe('shouldSample', () => {
      it('取樣率 1.0 應該總是返回 true', () => {
        const config = new MonitoringConfig();
        vi.spyOn(Math, 'random').mockReturnValue(0.5);

        expect(config.shouldSample(1.0)).toBe(true);
      });

      it('取樣率 0.0 應該總是返回 false', () => {
        const config = new MonitoringConfig();
        vi.spyOn(Math, 'random').mockReturnValue(0.5);

        expect(config.shouldSample(0.0)).toBe(false);
      });

      it('應該根據隨機數取樣', () => {
        const config = new MonitoringConfig();

        // random() < 0.5 → true
        vi.spyOn(Math, 'random').mockReturnValue(0.3);
        expect(config.shouldSample(0.5)).toBe(true);

        // random() >= 0.5 → false
        vi.spyOn(Math, 'random').mockReturnValue(0.6);
        expect(config.shouldSample(0.5)).toBe(false);
      });
    });
  });

  // ==================== ErrorMonitor ====================

  describe('ErrorMonitor', () => {
    let config;
    let monitor;

    beforeEach(() => {
      config = new MonitoringConfig();
      monitor = new ErrorMonitor(config);
    });

    describe('建構函式', () => {
      it('應該建立 ErrorMonitor 例項', () => {
        expect(monitor.config).toBe(config);
        expect(monitor.logger).toBeDefined();
        expect(monitor.sentryInitialized).toBe(false);
      });
    });

    describe('initSentry', () => {
      it('sentryEnabled=false 時應該不初始化', async () => {
        const mockSentry = createMockSentry();
        global.Sentry = mockSentry;

        await monitor.initSentry();

        expect(mockSentry.init).not.toHaveBeenCalled();
        expect(monitor.sentryInitialized).toBe(false);
      });

      it('已初始化時應該不重複初始化', async () => {
        const enabledConfig = new MonitoringConfig({
          sentryDsn: 'https://example.com',
          sentryEnabled: true
        });
        const enabledMonitor = new ErrorMonitor(enabledConfig);
        const mockSentry = createMockSentry();
        global.Sentry = mockSentry;

        await enabledMonitor.initSentry();
        await enabledMonitor.initSentry(); // 第二次呼叫

        expect(mockSentry.init).toHaveBeenCalledTimes(1);
      });

      it('Sentry SDK 可用時應該初始化', async () => {
        const enabledConfig = new MonitoringConfig({
          sentryDsn: 'https://example.com/sentry',
          sentryEnabled: true,
          sentryEnvironment: 'staging',
          sentryRelease: '1.0.0',
          traceSampleRate: 0.2
        });
        const enabledMonitor = new ErrorMonitor(enabledConfig);
        const mockSentry = createMockSentry();
        global.Sentry = mockSentry;

        await enabledMonitor.initSentry();

        expect(mockSentry.init).toHaveBeenCalledWith({
          dsn: 'https://example.com/sentry',
          environment: 'staging',
          release: '1.0.0',
          tracesSampleRate: 0.2,
          beforeSend: expect.any(Function)
        });
        expect(enabledMonitor.sentryInitialized).toBe(true);
        expect(enabledMonitor.logger.info).toHaveBeenCalledWith(
          expect.stringContaining('Sentry initialized'),
          expect.any(Object)
        );
      });

      it('Sentry SDK 不可用時應該記錄警告', async () => {
        const enabledConfig = new MonitoringConfig({
          sentryDsn: 'https://example.com',
          sentryEnabled: true
        });
        const enabledMonitor = new ErrorMonitor(enabledConfig);
        // 不設定 global.Sentry

        await enabledMonitor.initSentry();

        expect(enabledMonitor.sentryInitialized).toBe(false);
        expect(enabledMonitor.logger.warn).toHaveBeenCalledWith(
          expect.stringContaining('Sentry SDK not loaded')
        );
      });

      it('Sentry 初始化失敗應該記錄錯誤', async () => {
        const enabledConfig = new MonitoringConfig({
          sentryDsn: 'https://example.com',
          sentryEnabled: true
        });
        const enabledMonitor = new ErrorMonitor(enabledConfig);
        const mockSentry = createMockSentry();
        mockSentry.init.mockImplementation(() => {
          throw new Error('Init failed');
        });
        global.Sentry = mockSentry;

        await enabledMonitor.initSentry();

        expect(enabledMonitor.logger.error).toHaveBeenCalledWith(
          'Failed to initialize Sentry',
          {},
          expect.any(Error)
        );
      });
    });

    describe('_beforeSendSentry', () => {
      it('應該移除敏感請求頭', () => {
        const event = {
          request: {
            headers: {
              'authorization': 'Bearer token',
              'cookie': 'session=abc',
              'x-api-key': 'secret',
              'content-type': 'application/json'
            }
          }
        };

        vi.spyOn(Math, 'random').mockReturnValue(0.5); // 取樣通過
        const result = monitor._beforeSendSentry(event);

        expect(result.request.headers).not.toHaveProperty('authorization');
        expect(result.request.headers).not.toHaveProperty('cookie');
        expect(result.request.headers).not.toHaveProperty('x-api-key');
        expect(result.request.headers).toHaveProperty('content-type');
      });

      it('應該清空 cookies', () => {
        const event = {
          request: {
            cookies: { session: 'abc', auth: 'xyz' }
          }
        };

        vi.spyOn(Math, 'random').mockReturnValue(0.5);
        const result = monitor._beforeSendSentry(event);

        expect(result.request.cookies).toEqual({});
      });

      it('取樣失敗應該返回 null', () => {
        config.errorSampleRate = 0.5;
        vi.spyOn(Math, 'random').mockReturnValue(0.6); // > 0.5, 取樣失敗

        const event = { request: {} };
        const result = monitor._beforeSendSentry(event);

        expect(result).toBeNull();
      });

      it('取樣成功應該返回事件', () => {
        config.errorSampleRate = 0.5;
        vi.spyOn(Math, 'random').mockReturnValue(0.3); // < 0.5, 取樣成功

        const event = { request: {} };
        const result = monitor._beforeSendSentry(event);

        expect(result).toBe(event);
      });
    });

    describe('captureError', () => {
      it('應該記錄錯誤到日誌', () => {
        const error = new Error('Test error');
        const context = { userId: '123', operation: 'test' };

        monitor.captureError(error, context, ErrorSeverity.ERROR);

        expect(monitor.logger.error).toHaveBeenCalledWith(
          'Error captured',
          {
            errorName: 'Error',
            errorMessage: 'Test error',
            severity: ErrorSeverity.ERROR,
            userId: '123',
            operation: 'test'
          },
          error
        );
      });

      it('應該返回錯誤資訊', () => {
        const error = new Error('Test error');
        error.stack = 'Error stack';
        const context = { foo: 'bar' };

        const result = monitor.captureError(error, context, ErrorSeverity.WARNING);

        expect(result).toMatchObject({
          errorId: expect.stringMatching(/^err_\d+_[a-z0-9]+$/),
          error: {
            name: 'Error',
            message: 'Test error',
            stack: 'Error stack'
          },
          context: { foo: 'bar' },
          severity: ErrorSeverity.WARNING,
          timestamp: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/)
        });
      });

      it('Sentry 已啟用時應該傳送到 Sentry', async () => {
        const enabledConfig = new MonitoringConfig({
          sentryDsn: 'https://example.com',
          sentryEnabled: true,
          serviceName: 'test-service',
          version: '1.0.0',
          environment: 'staging'
        });
        const enabledMonitor = new ErrorMonitor(enabledConfig);
        const mockSentry = createMockSentry();
        global.Sentry = mockSentry;

        await enabledMonitor.initSentry();

        const error = new Error('Test error');
        const context = { userId: '123' };
        enabledMonitor.captureError(error, context, ErrorSeverity.ERROR);

        expect(mockSentry.captureException).toHaveBeenCalledWith(error, {
          level: ErrorSeverity.ERROR,
          tags: {
            service: 'test-service',
            version: '1.0.0',
            environment: 'staging'
          },
          extra: { userId: '123' }
        });
      });

      it('Sentry 未初始化時不應該傳送', () => {
        const enabledConfig = new MonitoringConfig({
          sentryDsn: 'https://example.com',
          sentryEnabled: true
        });
        const enabledMonitor = new ErrorMonitor(enabledConfig);
        const mockSentry = createMockSentry();
        global.Sentry = mockSentry;

        // 不呼叫 initSentry()

        const error = new Error('Test');
        enabledMonitor.captureError(error, {});

        expect(mockSentry.captureException).not.toHaveBeenCalled();
      });

      it('Sentry 傳送失敗應該記錄警告', async () => {
        const enabledConfig = new MonitoringConfig({
          sentryDsn: 'https://example.com',
          sentryEnabled: true
        });
        const enabledMonitor = new ErrorMonitor(enabledConfig);
        const mockSentry = createMockSentry();
        mockSentry.captureException.mockImplementation(() => {
          throw new Error('Sentry error');
        });
        global.Sentry = mockSentry;

        await enabledMonitor.initSentry();

        const error = new Error('Test');
        enabledMonitor.captureError(error, {});

        expect(enabledMonitor.logger.warn).toHaveBeenCalledWith(
          'Failed to send error to Sentry',
          {},
          expect.any(Error)
        );
      });
    });

    describe('captureMessage', () => {
      it('應該記錄訊息到日誌', () => {
        monitor.captureMessage('Test message', ErrorSeverity.INFO, { foo: 'bar' });

        expect(monitor.logger.info).toHaveBeenCalledWith(
          'Message captured',
          {
            message: 'Test message',
            level: ErrorSeverity.INFO,
            foo: 'bar'
          }
        );
      });

      it('Sentry 已啟用時應該傳送到 Sentry', async () => {
        const enabledConfig = new MonitoringConfig({
          sentryDsn: 'https://example.com',
          sentryEnabled: true,
          serviceName: 'test-service',
          version: '1.0.0'
        });
        const enabledMonitor = new ErrorMonitor(enabledConfig);
        const mockSentry = createMockSentry();
        global.Sentry = mockSentry;

        await enabledMonitor.initSentry();

        enabledMonitor.captureMessage('Test message', ErrorSeverity.WARNING, { userId: '456' });

        expect(mockSentry.captureMessage).toHaveBeenCalledWith('Test message', {
          level: ErrorSeverity.WARNING,
          tags: {
            service: 'test-service',
            version: '1.0.0'
          },
          extra: { userId: '456' }
        });
      });

      it('Sentry 傳送失敗應該記錄警告', async () => {
        const enabledConfig = new MonitoringConfig({
          sentryDsn: 'https://example.com',
          sentryEnabled: true
        });
        const enabledMonitor = new ErrorMonitor(enabledConfig);
        const mockSentry = createMockSentry();
        mockSentry.captureMessage.mockImplementation(() => {
          throw new Error('Sentry error');
        });
        global.Sentry = mockSentry;

        await enabledMonitor.initSentry();

        enabledMonitor.captureMessage('Test message');

        expect(enabledMonitor.logger.warn).toHaveBeenCalledWith(
          'Failed to send message to Sentry',
          {},
          expect.any(Error)
        );
      });
    });

    describe('_generateErrorId', () => {
      it('應該生成唯一的錯誤 ID', () => {
        const id1 = monitor._generateErrorId();
        const id2 = monitor._generateErrorId();

        expect(id1).toMatch(/^err_\d+_[a-z0-9]+$/);
        expect(id2).toMatch(/^err_\d+_[a-z0-9]+$/);
        expect(id1).not.toBe(id2);
      });
    });

    describe('addBreadcrumb', () => {
      it('應該記錄麵包屑到日誌', () => {
        monitor.addBreadcrumb('User clicked button', 'user-action', { buttonId: 'add' });

        expect(monitor.logger.debug).toHaveBeenCalledWith(
          'Breadcrumb',
          {
            message: 'User clicked button',
            category: 'user-action',
            buttonId: 'add'
          }
        );
      });

      it('Sentry 已啟用時應該新增到 Sentry', async () => {
        const enabledConfig = new MonitoringConfig({
          sentryDsn: 'https://example.com',
          sentryEnabled: true
        });
        const enabledMonitor = new ErrorMonitor(enabledConfig);
        const mockSentry = createMockSentry();
        global.Sentry = mockSentry;

        await enabledMonitor.initSentry();

        enabledMonitor.addBreadcrumb('Navigation', 'navigation', { to: '/settings' });

        expect(mockSentry.addBreadcrumb).toHaveBeenCalledWith({
          message: 'Navigation',
          category: 'navigation',
          data: { to: '/settings' },
          timestamp: expect.any(Number)
        });
      });

      it('Sentry 失敗應該靜默處理', async () => {
        const enabledConfig = new MonitoringConfig({
          sentryDsn: 'https://example.com',
          sentryEnabled: true
        });
        const enabledMonitor = new ErrorMonitor(enabledConfig);
        const mockSentry = createMockSentry();
        mockSentry.addBreadcrumb.mockImplementation(() => {
          throw new Error('Sentry error');
        });
        global.Sentry = mockSentry;

        await enabledMonitor.initSentry();

        // 不應該丟擲錯誤
        expect(() => {
          enabledMonitor.addBreadcrumb('Test');
        }).not.toThrow();
      });
    });

    describe('setUser', () => {
      it('Sentry 已啟用時應該設定使用者', async () => {
        const enabledConfig = new MonitoringConfig({
          sentryDsn: 'https://example.com',
          sentryEnabled: true
        });
        const enabledMonitor = new ErrorMonitor(enabledConfig);
        const mockSentry = createMockSentry();
        global.Sentry = mockSentry;

        await enabledMonitor.initSentry();

        enabledMonitor.setUser('user123', 'user@example.com', 'testuser');

        expect(mockSentry.setUser).toHaveBeenCalledWith({
          id: 'user123',
          email: 'user@example.com',
          username: 'testuser'
        });
      });

      it('Sentry 失敗應該靜默處理', async () => {
        const enabledConfig = new MonitoringConfig({
          sentryDsn: 'https://example.com',
          sentryEnabled: true
        });
        const enabledMonitor = new ErrorMonitor(enabledConfig);
        const mockSentry = createMockSentry();
        mockSentry.setUser.mockImplementation(() => {
          throw new Error('Sentry error');
        });
        global.Sentry = mockSentry;

        await enabledMonitor.initSentry();

        expect(() => {
          enabledMonitor.setUser('user123');
        }).not.toThrow();
      });
    });

    describe('clearUser', () => {
      it('Sentry 已啟用時應該清除使用者', async () => {
        const enabledConfig = new MonitoringConfig({
          sentryDsn: 'https://example.com',
          sentryEnabled: true
        });
        const enabledMonitor = new ErrorMonitor(enabledConfig);
        const mockSentry = createMockSentry();
        global.Sentry = mockSentry;

        await enabledMonitor.initSentry();

        enabledMonitor.clearUser();

        expect(mockSentry.setUser).toHaveBeenCalledWith(null);
      });

      it('Sentry 失敗應該靜默處理', async () => {
        const enabledConfig = new MonitoringConfig({
          sentryDsn: 'https://example.com',
          sentryEnabled: true
        });
        const enabledMonitor = new ErrorMonitor(enabledConfig);
        const mockSentry = createMockSentry();
        mockSentry.setUser.mockImplementation(() => {
          throw new Error('Sentry error');
        });
        global.Sentry = mockSentry;

        await enabledMonitor.initSentry();

        expect(() => {
          enabledMonitor.clearUser();
        }).not.toThrow();
      });
    });
  });

  // ==================== PerformanceMonitor ====================

  describe('PerformanceMonitor', () => {
    let config;
    let monitor;

    beforeEach(() => {
      config = new MonitoringConfig();
      monitor = new PerformanceMonitor(config);
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    describe('建構函式', () => {
      it('應該建立 PerformanceMonitor 例項', () => {
        expect(monitor.config).toBe(config);
        expect(monitor.logger).toBeDefined();
        expect(monitor.metrics).toBeInstanceOf(Map);
        expect(monitor.metrics.size).toBe(0);
      });
    });

    describe('startTrace', () => {
      it('效能監控停用時應該返回 null', () => {
        const disabledConfig = new MonitoringConfig({ enablePerformanceMonitoring: false });
        const disabledMonitor = new PerformanceMonitor(disabledConfig);

        const traceId = disabledMonitor.startTrace('Test');

        expect(traceId).toBeNull();
      });

      it('應該建立追蹤並返回 traceId', () => {
        const traceId = monitor.startTrace('Test Operation', { userId: '123' });

        expect(traceId).toBeDefined();
        expect(traceId).toMatch(/^Test Operation_\d+_[a-z0-9]+$/);
        expect(monitor.metrics.has(traceId)).toBe(true);

        const trace = monitor.metrics.get(traceId);
        expect(trace).toMatchObject({
          id: traceId,
          name: 'Test Operation',
          startTime: expect.any(Number),
          context: { userId: '123' },
          spans: []
        });
      });

      it('應該記錄除錯日誌', () => {
        monitor.startTrace('Test', { foo: 'bar' });

        expect(monitor.logger.debug).toHaveBeenCalledWith(
          expect.stringContaining('Trace started'),
          expect.objectContaining({
            traceId: expect.any(String),
            name: 'Test',
            foo: 'bar'
          })
        );
      });
    });

    describe('addSpan', () => {
      it('應該新增 span 到追蹤', () => {
        const traceId = monitor.startTrace('Test');

        vi.advanceTimersByTime(100);
        monitor.addSpan(traceId, 'Database Query');

        vi.advanceTimersByTime(50);
        monitor.addSpan(traceId, 'API Call', 75);

        const trace = monitor.metrics.get(traceId);
        expect(trace.spans).toHaveLength(2);
        expect(trace.spans[0]).toMatchObject({
          name: 'Database Query',
          timestamp: expect.any(Number),
          duration: expect.any(Number)
        });
        expect(trace.spans[1]).toMatchObject({
          name: 'API Call',
          timestamp: expect.any(Number),
          duration: 75
        });
      });

      it('追蹤不存在時應該靜默處理', () => {
        expect(() => {
          monitor.addSpan('invalid-trace-id', 'Test Span');
        }).not.toThrow();
      });

      it('應該記錄除錯日誌', () => {
        const traceId = monitor.startTrace('Test');

        monitor.addSpan(traceId, 'Test Span', 100);

        expect(monitor.logger.debug).toHaveBeenCalledWith(
          expect.stringContaining('Span added'),
          expect.objectContaining({
            traceId,
            spanName: 'Test Span',
            duration: 100
          })
        );
      });
    });

    describe('endTrace', () => {
      it('追蹤不存在時應該返回 null', () => {
        const result = monitor.endTrace('invalid-trace-id');

        expect(result).toBeNull();
      });

      it('應該結束追蹤並返回結果', () => {
        const traceId = monitor.startTrace('Test');

        vi.advanceTimersByTime(200);
        monitor.addSpan(traceId, 'Span 1', 100);

        vi.advanceTimersByTime(100);
        const result = monitor.endTrace(traceId, { status: 'success' });

        expect(result).toMatchObject({
          id: traceId,
          name: 'Test',
          duration: expect.any(Number),
          startTime: expect.any(Number),
          endTime: expect.any(Number),
          spans: [
            expect.objectContaining({ name: 'Span 1' })
          ],
          metadata: { status: 'success' }
        });
      });

      it('應該清理追蹤', () => {
        const traceId = monitor.startTrace('Test');

        monitor.endTrace(traceId);

        expect(monitor.metrics.has(traceId)).toBe(false);
      });

      it('慢請求應該記錄警告日誌', () => {
        const traceId = monitor.startTrace('Slow Operation');

        vi.advanceTimersByTime(4000); // > slowRequestThreshold (3000ms)
        monitor.endTrace(traceId, { route: '/api/slow' });

        expect(monitor.logger.warn).toHaveBeenCalledWith(
          expect.stringContaining('Slow trace detected'),
          expect.objectContaining({
            traceId,
            name: 'Slow Operation',
            duration: expect.any(Number),
            threshold: 3000,
            route: '/api/slow'
          })
        );
      });

      it('正常請求應該記錄資訊日誌', () => {
        const traceId = monitor.startTrace('Fast Operation');

        vi.advanceTimersByTime(500); // < slowRequestThreshold
        monitor.endTrace(traceId);

        expect(monitor.logger.info).toHaveBeenCalledWith(
          expect.stringContaining('Trace completed'),
          expect.objectContaining({
            traceId,
            name: 'Fast Operation',
            duration: expect.any(Number),
            spanCount: 0
          })
        );
      });
    });

    describe('recordMetric', () => {
      it('應該記錄指標到日誌', () => {
        monitor.recordMetric('response_time', 123, 'ms', { endpoint: '/api/test' });

        expect(monitor.logger.info).toHaveBeenCalledWith(
          expect.stringContaining('Metric recorded'),
          {
            name: 'response_time',
            value: 123,
            unit: 'ms',
            endpoint: '/api/test'
          }
        );
      });

      it('預設單位應該為 ms', () => {
        monitor.recordMetric('count', 10);

        expect(monitor.logger.info).toHaveBeenCalledWith(
          expect.any(String),
          expect.objectContaining({
            unit: 'ms'
          })
        );
      });
    });

    describe('getActiveTracesCount', () => {
      it('沒有追蹤時應該返回 0', () => {
        expect(monitor.getActiveTracesCount()).toBe(0);
      });

      it('應該返回活躍追蹤數量', () => {
        monitor.startTrace('Trace 1');
        monitor.startTrace('Trace 2');
        monitor.startTrace('Trace 3');

        expect(monitor.getActiveTracesCount()).toBe(3);
      });

      it('結束追蹤後應該減少計數', () => {
        const traceId1 = monitor.startTrace('Trace 1');
        const traceId2 = monitor.startTrace('Trace 2');

        expect(monitor.getActiveTracesCount()).toBe(2);

        monitor.endTrace(traceId1);

        expect(monitor.getActiveTracesCount()).toBe(1);

        monitor.endTrace(traceId2);

        expect(monitor.getActiveTracesCount()).toBe(0);
      });
    });
  });

  // ==================== MonitoringManager ====================

  describe('MonitoringManager', () => {
    let config;
    let manager;

    beforeEach(() => {
      config = new MonitoringConfig();
      manager = new MonitoringManager(config);
    });

    describe('建構函式', () => {
      it('應該建立 MonitoringManager 例項', () => {
        expect(manager.config).toBe(config);
        expect(manager.errorMonitor).toBeInstanceOf(ErrorMonitor);
        expect(manager.performanceMonitor).toBeInstanceOf(PerformanceMonitor);
        expect(manager.logger).toBeDefined();
      });
    });

    describe('initialize', () => {
      it('應該記錄初始化日誌', async () => {
        await manager.initialize();

        expect(manager.logger.info).toHaveBeenCalledWith(
          expect.stringContaining('Initializing monitoring system'),
          {
            sentryEnabled: undefined, // undefined when no DSN provided
            performanceEnabled: true,
            environment: 'production'
          }
        );
      });

      it('Sentry 已啟用時應該初始化 Sentry', async () => {
        const enabledConfig = new MonitoringConfig({
          sentryDsn: 'https://example.com',
          sentryEnabled: true
        });
        const enabledManager = new MonitoringManager(enabledConfig);
        const mockSentry = createMockSentry();
        global.Sentry = mockSentry;

        await enabledManager.initialize();

        expect(mockSentry.init).toHaveBeenCalled();
      });
    });

    describe('getErrorMonitor', () => {
      it('應該返回錯誤監控器', () => {
        const errorMonitor = manager.getErrorMonitor();

        expect(errorMonitor).toBeInstanceOf(ErrorMonitor);
        expect(errorMonitor).toBe(manager.errorMonitor);
      });
    });

    describe('getPerformanceMonitor', () => {
      it('應該返回效能監控器', () => {
        const perfMonitor = manager.getPerformanceMonitor();

        expect(perfMonitor).toBeInstanceOf(PerformanceMonitor);
        expect(perfMonitor).toBe(manager.performanceMonitor);
      });
    });

    describe('createMiddleware', () => {
      beforeEach(() => {
        vi.useFakeTimers();
      });

      afterEach(() => {
        vi.useRealTimers();
      });

      it('應該建立中介軟體函式', () => {
        const middleware = manager.createMiddleware();

        expect(middleware).toBeInstanceOf(Function);
      });

      it('成功請求應該記錄效能', async () => {
        const middleware = manager.createMiddleware();
        const request = createMockRequest('POST', 'https://example.com/api/secrets');
        const mockResponse = { status: 201 };
        const mockNext = vi.fn(async () => mockResponse);

        const result = await middleware(request, {}, {}, mockNext);

        expect(result).toBe(mockResponse);
        // Check performance monitor's logger (not manager's logger)
        expect(manager.performanceMonitor.logger.info).toHaveBeenCalledWith(
          expect.stringContaining('Trace completed'),
          expect.objectContaining({
            status: 201,
            success: true
          })
        );
      });

      it('失敗請求應該捕獲錯誤並記錄', async () => {
        const middleware = manager.createMiddleware();
        const request = createMockRequest();
        const error = new Error('Request failed');
        const mockNext = vi.fn(async () => {
          throw error;
        });

        await expect(middleware(request, {}, {}, mockNext)).rejects.toThrow('Request failed');

        // Check error monitor's logger (not manager's logger)
        expect(manager.errorMonitor.logger.error).toHaveBeenCalledWith(
          'Error captured',
          expect.objectContaining({
            method: 'GET',
            url: 'https://example.com/api/test'
          }),
          error
        );
      });

      it('失敗請求應該記錄失敗的追蹤', async () => {
        const middleware = manager.createMiddleware();
        const request = createMockRequest();
        const mockNext = vi.fn(async () => {
          throw new Error('Test error');
        });

        await expect(middleware(request, {}, {}, mockNext)).rejects.toThrow();

        // 驗證 endTrace 被呼叫，且 success=false
        // Check performance monitor's logger (not manager's logger)
        expect(manager.performanceMonitor.logger.info).toHaveBeenCalledWith(
          expect.stringContaining('Trace completed'),
          expect.objectContaining({
            success: false,
            errorId: expect.stringMatching(/^err_/)
          })
        );
      });
    });
  });

  // ==================== 工廠函式 ====================

  describe('getMonitoring', () => {
    it('應該返回單例例項', () => {
      const monitoring1 = getMonitoring();
      const monitoring2 = getMonitoring();

      expect(monitoring1).toBe(monitoring2);
    });

    it('應該使用環境變數設定', () => {
      const env = createMockEnv({
        SENTRY_DSN: 'https://sentry.example.com',
        ENVIRONMENT: 'staging',
        VERSION: '2.5.0',
        ERROR_SAMPLE_RATE: '0.8',
        TRACE_SAMPLE_RATE: '0.3',
        ENABLE_PERFORMANCE_MONITORING: 'false',
        SLOW_REQUEST_THRESHOLD: '5000'
      });

      const monitoring = getMonitoring(env);

      expect(monitoring.config.sentryDsn).toBe('https://sentry.example.com');
      expect(monitoring.config.sentryEnabled).toBeTruthy(); // Truthy (DSN string) when configured
      expect(monitoring.config.sentryEnvironment).toBe('staging');
      expect(monitoring.config.sentryRelease).toBe('2.5.0');
      expect(monitoring.config.errorSampleRate).toBe(0.8);
      expect(monitoring.config.traceSampleRate).toBe(0.3);
      expect(monitoring.config.enablePerformanceMonitoring).toBe(false);
      expect(monitoring.config.slowRequestThreshold).toBe(5000);
    });

    it('應該使用預設設定', () => {
      const monitoring = getMonitoring();

      expect(monitoring.config.sentryEnabled).toBe(false);
      expect(monitoring.config.environment).toBe('production');
      expect(monitoring.config.serviceName).toBe('2fa');
      expect(monitoring.config.version).toBe('1.5.0');
      expect(monitoring.config.errorSampleRate).toBe(1.0);
      expect(monitoring.config.traceSampleRate).toBe(0.1);
      expect(monitoring.config.enablePerformanceMonitoring).toBe(true);
      expect(monitoring.config.slowRequestThreshold).toBe(3000);
    });
  });

  describe('resetMonitoring', () => {
    it('應該重置全域性例項', () => {
      const monitoring1 = getMonitoring();
      resetMonitoring();
      const monitoring2 = getMonitoring();

      expect(monitoring1).not.toBe(monitoring2);
    });
  });

  // ==================== 快捷方法物件 ====================

  describe('monitoring 快捷方法', () => {
    it('captureError 應該呼叫 ErrorMonitor.captureError', () => {
      const monitoringInstance = getMonitoring();
      vi.spyOn(monitoringInstance.getErrorMonitor(), 'captureError');

      const error = new Error('Test');
      monitoring.captureError(error, { foo: 'bar' }, ErrorSeverity.ERROR);

      expect(monitoringInstance.getErrorMonitor().captureError).toHaveBeenCalledWith(
        error,
        { foo: 'bar' },
        ErrorSeverity.ERROR
      );
    });

    it('captureMessage 應該呼叫 ErrorMonitor.captureMessage', () => {
      const monitoringInstance = getMonitoring();
      vi.spyOn(monitoringInstance.getErrorMonitor(), 'captureMessage');

      monitoring.captureMessage('Test message', ErrorSeverity.INFO, { foo: 'bar' });

      expect(monitoringInstance.getErrorMonitor().captureMessage).toHaveBeenCalledWith(
        'Test message',
        ErrorSeverity.INFO,
        { foo: 'bar' }
      );
    });

    it('addBreadcrumb 應該呼叫 ErrorMonitor.addBreadcrumb', () => {
      const monitoringInstance = getMonitoring();
      vi.spyOn(monitoringInstance.getErrorMonitor(), 'addBreadcrumb');

      monitoring.addBreadcrumb('Test', 'category', { data: 'value' });

      expect(monitoringInstance.getErrorMonitor().addBreadcrumb).toHaveBeenCalledWith(
        'Test',
        'category',
        { data: 'value' }
      );
    });

    it('startTrace 應該呼叫 PerformanceMonitor.startTrace', () => {
      const monitoringInstance = getMonitoring();
      vi.spyOn(monitoringInstance.getPerformanceMonitor(), 'startTrace');

      monitoring.startTrace('Test Trace', { foo: 'bar' });

      expect(monitoringInstance.getPerformanceMonitor().startTrace).toHaveBeenCalledWith(
        'Test Trace',
        { foo: 'bar' }
      );
    });

    it('endTrace 應該呼叫 PerformanceMonitor.endTrace', () => {
      const monitoringInstance = getMonitoring();
      vi.spyOn(monitoringInstance.getPerformanceMonitor(), 'endTrace');

      monitoring.endTrace('trace-id', { metadata: 'value' });

      expect(monitoringInstance.getPerformanceMonitor().endTrace).toHaveBeenCalledWith(
        'trace-id',
        { metadata: 'value' }
      );
    });

    it('recordMetric 應該呼叫 PerformanceMonitor.recordMetric', () => {
      const monitoringInstance = getMonitoring();
      vi.spyOn(monitoringInstance.getPerformanceMonitor(), 'recordMetric');

      monitoring.recordMetric('metric_name', 123, 'ms', { tag: 'value' });

      expect(monitoringInstance.getPerformanceMonitor().recordMetric).toHaveBeenCalledWith(
        'metric_name',
        123,
        'ms',
        { tag: 'value' }
      );
    });
  });

  // ==================== 整合測試 ====================

  describe('整合測試', () => {
    it('完整的錯誤監控流程', async () => {
      const env = createMockEnv({
        SENTRY_DSN: 'https://sentry.example.com'
      });
      const monitoring = getMonitoring(env);
      const mockSentry = createMockSentry();
      global.Sentry = mockSentry;

      // 初始化
      await monitoring.initialize();
      expect(mockSentry.init).toHaveBeenCalled();

      // 設定使用者
      monitoring.getErrorMonitor().setUser('user123', 'user@example.com');
      expect(mockSentry.setUser).toHaveBeenCalledWith({
        id: 'user123',
        email: 'user@example.com',
        username: null
      });

      // 新增麵包屑
      monitoring.getErrorMonitor().addBreadcrumb('User action', 'navigation');
      expect(mockSentry.addBreadcrumb).toHaveBeenCalled();

      // 捕獲錯誤
      const error = new Error('Test error');
      monitoring.getErrorMonitor().captureError(error);
      expect(mockSentry.captureException).toHaveBeenCalledWith(
        error,
        expect.any(Object)
      );

      // 清除使用者
      monitoring.getErrorMonitor().clearUser();
      expect(mockSentry.setUser).toHaveBeenCalledWith(null);
    });

    it('完整的效能監控流程', () => {
      vi.useFakeTimers();
      const monitoring = getMonitoring();
      const perfMonitor = monitoring.getPerformanceMonitor();

      // 開始追蹤
      const traceId = perfMonitor.startTrace('API Request', { endpoint: '/api/test' });
      expect(traceId).toBeDefined();

      // 新增 spans
      vi.advanceTimersByTime(50);
      perfMonitor.addSpan(traceId, 'Database Query', 45);

      vi.advanceTimersByTime(30);
      perfMonitor.addSpan(traceId, 'External API', 25);

      // 結束追蹤
      vi.advanceTimersByTime(20);
      const result = perfMonitor.endTrace(traceId, { status: 200 });

      expect(result).toMatchObject({
        name: 'API Request',
        spans: [
          expect.objectContaining({ name: 'Database Query' }),
          expect.objectContaining({ name: 'External API' })
        ],
        metadata: { status: 200 }
      });

      vi.useRealTimers();
    });

    it('中介軟體應該整合錯誤和效能監控', async () => {
      vi.useFakeTimers();
      const monitoring = getMonitoring();
      const middleware = monitoring.createMiddleware();

      // 成功請求
      const request = createMockRequest('POST', 'https://example.com/api/test');
      const mockResponse = { status: 200 };
      const mockNext = vi.fn(async () => mockResponse);

      const result = await middleware(request, {}, {}, mockNext);

      expect(result).toBe(mockResponse);
      // Check performance monitor's logger (not monitoring's logger)
      expect(monitoring.performanceMonitor.logger.info).toHaveBeenCalledWith(
        expect.stringContaining('Trace completed'),
        expect.objectContaining({
          status: 200,
          success: true
        })
      );

      vi.useRealTimers();
    });
  });

  // ==================== 邊界條件 ====================

  describe('邊界條件', () => {
    it('應該處理空上下文', () => {
      const config = new MonitoringConfig();
      const monitor = new ErrorMonitor(config);

      const error = new Error('Test');
      const result = monitor.captureError(error);

      expect(result.context).toEqual({});
    });

    it('應該處理極長的錯誤訊息', () => {
      const config = new MonitoringConfig();
      const monitor = new ErrorMonitor(config);

      const longMessage = 'A'.repeat(10000);
      const error = new Error(longMessage);

      const result = monitor.captureError(error);

      expect(result.error.message).toHaveLength(10000);
    });

    it('應該處理特殊字元', () => {
      const config = new MonitoringConfig();
      const monitor = new ErrorMonitor(config);

      const error = new Error('測試錯誤 🎉 <script>alert(1)</script>');
      const result = monitor.captureError(error);

      expect(result.error.message).toContain('測試錯誤');
      expect(result.error.message).toContain('🎉');
    });

    it('應該處理迴圈引用（captureError context）', () => {
      const config = new MonitoringConfig();
      const monitor = new ErrorMonitor(config);

      const context = { name: 'test' };
      context.self = context;

      const error = new Error('Test');
      // 不應該崩潰
      expect(() => {
        monitor.captureError(error, context);
      }).not.toThrow();
    });

    it('效能監控停用時不應該建立追蹤', () => {
      const config = new MonitoringConfig({ enablePerformanceMonitoring: false });
      const monitor = new PerformanceMonitor(config);

      const traceId = monitor.startTrace('Test');

      expect(traceId).toBeNull();
      expect(monitor.metrics.size).toBe(0);
    });

    it('應該處理極大數量的活躍追蹤', () => {
      vi.useFakeTimers();
      const config = new MonitoringConfig();
      const monitor = new PerformanceMonitor(config);

      for (let i = 0; i < 1000; i++) {
        monitor.startTrace(`Trace ${i}`);
      }

      expect(monitor.getActiveTracesCount()).toBe(1000);

      vi.useRealTimers();
    });

    it('無效取樣率應該處理', () => {
      const config = new MonitoringConfig();

      // 負數取樣率
      expect(config.shouldSample(-0.5)).toBe(false);

      // 超過 1.0 的取樣率
      vi.spyOn(Math, 'random').mockReturnValue(0.5);
      expect(config.shouldSample(1.5)).toBe(true);
    });
  });

  // ==================== 效能測試 ====================

  describe('效能測試', () => {
    it('捕獲 1000 個錯誤應該很快', () => {
      vi.useRealTimers();
      const config = new MonitoringConfig();
      const monitor = new ErrorMonitor(config);

      const start = performance.now();
      for (let i = 0; i < 1000; i++) {
        const error = new Error(`Error ${i}`);
        monitor.captureError(error, { index: i });
      }
      const end = performance.now();

      expect(end - start).toBeLessThan(1000); // < 1秒

      vi.useFakeTimers();
    });

    it('建立 100 個追蹤應該很快', () => {
      vi.useRealTimers();
      const config = new MonitoringConfig();
      const monitor = new PerformanceMonitor(config);

      const start = performance.now();
      for (let i = 0; i < 100; i++) {
        monitor.startTrace(`Trace ${i}`, { index: i });
      }
      const end = performance.now();

      expect(end - start).toBeLessThan(100); // < 100ms

      vi.useFakeTimers();
    });
  });
});
