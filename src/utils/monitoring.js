/**
 * 錯誤監控和追蹤系統
 * 支援 Sentry 整合、自定義錯誤追蹤、效能監控
 */

/* global Sentry */

import { getLogger } from './logger.js';

/**
 * 錯誤嚴重程度級別
 */
export const ErrorSeverity = {
	DEBUG: 'debug',
	INFO: 'info',
	WARNING: 'warning',
	ERROR: 'error',
	FATAL: 'fatal',
};

/**
 * 監控設定類
 */
class MonitoringConfig {
	constructor(options = {}) {
		// Sentry 設定
		this.sentryDsn = options.sentryDsn || null;
		this.sentryEnabled = options.sentryEnabled && this.sentryDsn;
		this.sentryEnvironment = options.sentryEnvironment || 'production';
		this.sentryRelease = options.sentryRelease || null;

		// 取樣率設定
		this.errorSampleRate = options.errorSampleRate || 1.0; // 100% 錯誤取樣
		this.traceSampleRate = options.traceSampleRate || 0.1; // 10% 效能追蹤

		// 效能監控設定
		this.enablePerformanceMonitoring = options.enablePerformanceMonitoring !== false;
		this.slowRequestThreshold = options.slowRequestThreshold || 3000; // 3秒

		// 自定義設定
		this.environment = options.environment || 'production';
		this.serviceName = options.serviceName || '2fa';
		this.version = options.version || '1.5.0';
	}

	/**
	 * 是否應該取樣（基於取樣率）
	 */
	shouldSample(rate = 1.0) {
		return Math.random() < rate;
	}
}

/**
 * 錯誤監控類
 */
class ErrorMonitor {
	constructor(config) {
		this.config = config;
		this.logger = getLogger();
		this.sentryInitialized = false;
	}

	/**
	 * 初始化 Sentry（如果設定）
	 */
	async initSentry() {
		if (!this.config.sentryEnabled || this.sentryInitialized) {
			return;
		}

		try {
			// Sentry for Cloudflare Workers 初始化
			// 注意：需要安裝 @sentry/cloudflare-workers
			if (typeof Sentry !== 'undefined') {
				Sentry.init({
					dsn: this.config.sentryDsn,
					environment: this.config.sentryEnvironment,
					release: this.config.sentryRelease,
					tracesSampleRate: this.config.traceSampleRate,
					beforeSend: (event) => this._beforeSendSentry(event),
				});

				this.sentryInitialized = true;
				this.logger.info('✅ Sentry initialized', {
					environment: this.config.sentryEnvironment,
					release: this.config.sentryRelease,
				});
			} else {
				this.logger.warn('⚠️ Sentry SDK not loaded');
			}
		} catch (error) {
			this.logger.error('Failed to initialize Sentry', {}, error);
		}
	}

	/**
	 * Sentry beforeSend 鉤子（過濾敏感資訊）
	 * @private
	 */
	_beforeSendSentry(event) {
		// 移除敏感資料
		if (event.request) {
			if (event.request.headers) {
				delete event.request.headers['authorization'];
				delete event.request.headers['cookie'];
				delete event.request.headers['x-api-key'];
			}
			if (event.request.cookies) {
				event.request.cookies = {};
			}
		}

		// 取樣檢查
		if (!this.config.shouldSample(this.config.errorSampleRate)) {
			return null; // 丟棄此事件
		}

		return event;
	}

	/**
	 * 捕獲錯誤
	 */
	captureError(error, context = {}, severity = ErrorSeverity.ERROR) {
		// 記錄到日誌
		this.logger.error(
			'Error captured',
			{
				errorName: error.name,
				errorMessage: error.message,
				severity,
				...context,
			},
			error,
		);

		// 傳送到 Sentry
		if (this.config.sentryEnabled && this.sentryInitialized) {
			try {
				if (typeof Sentry !== 'undefined') {
					Sentry.captureException(error, {
						level: severity,
						tags: {
							service: this.config.serviceName,
							version: this.config.version,
							environment: this.config.environment,
						},
						extra: context,
					});
				}
			} catch (sentryError) {
				this.logger.warn('Failed to send error to Sentry', {}, sentryError);
			}
		}

		return {
			errorId: this._generateErrorId(),
			error: {
				name: error.name,
				message: error.message,
				stack: error.stack,
			},
			context,
			severity,
			timestamp: new Date().toISOString(),
		};
	}

	/**
	 * 捕獲異常訊息（非 Error 物件）
	 */
	captureMessage(message, level = ErrorSeverity.INFO, context = {}) {
		this.logger.info('Message captured', {
			message,
			level,
			...context,
		});

		if (this.config.sentryEnabled && this.sentryInitialized) {
			try {
				if (typeof Sentry !== 'undefined') {
					Sentry.captureMessage(message, {
						level,
						tags: {
							service: this.config.serviceName,
							version: this.config.version,
						},
						extra: context,
					});
				}
			} catch (error) {
				this.logger.warn('Failed to send message to Sentry', {}, error);
			}
		}
	}

	/**
	 * 生成唯一的錯誤 ID
	 * @private
	 */
	_generateErrorId() {
		return `err_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
	}

	/**
	 * 新增麵包屑（使用者操作軌跡）
	 */
	addBreadcrumb(message, category = 'default', data = {}) {
		this.logger.debug('Breadcrumb', {
			message,
			category,
			...data,
		});

		if (this.config.sentryEnabled && this.sentryInitialized) {
			try {
				if (typeof Sentry !== 'undefined') {
					Sentry.addBreadcrumb({
						message,
						category,
						data,
						timestamp: Date.now() / 1000,
					});
				}
			} catch {
				// 靜默失敗
			}
		}
	}

	/**
	 * 設定使用者上下文
	 */
	setUser(userId, email = null, username = null) {
		if (this.config.sentryEnabled && this.sentryInitialized) {
			try {
				if (typeof Sentry !== 'undefined') {
					Sentry.setUser({
						id: userId,
						email,
						username,
					});
				}
			} catch {
				// 靜默失敗
			}
		}
	}

	/**
	 * 清除使用者上下文
	 */
	clearUser() {
		if (this.config.sentryEnabled && this.sentryInitialized) {
			try {
				if (typeof Sentry !== 'undefined') {
					Sentry.setUser(null);
				}
			} catch {
				// 靜默失敗
			}
		}
	}
}

/**
 * 效能監控類
 */
class PerformanceMonitor {
	constructor(config) {
		this.config = config;
		this.logger = getLogger();
		this.metrics = new Map();
	}

	/**
	 * 開始效能追蹤
	 */
	startTrace(name, context = {}) {
		if (!this.config.enablePerformanceMonitoring) {
			return null;
		}

		const traceId = `${name}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

		const trace = {
			id: traceId,
			name,
			startTime: Date.now(),
			context,
			spans: [],
		};

		this.metrics.set(traceId, trace);

		this.logger.debug('⏱️ Trace started', {
			traceId,
			name,
			...context,
		});

		return traceId;
	}

	/**
	 * 新增 Span（子追蹤）
	 */
	addSpan(traceId, spanName, duration = null) {
		const trace = this.metrics.get(traceId);
		if (!trace) {
			return;
		}

		const span = {
			name: spanName,
			timestamp: Date.now(),
			duration: duration || Date.now() - trace.startTime,
		};

		trace.spans.push(span);

		this.logger.debug('⏱️ Span added', {
			traceId,
			spanName,
			duration: span.duration,
		});
	}

	/**
	 * 結束效能追蹤
	 */
	endTrace(traceId, metadata = {}) {
		const trace = this.metrics.get(traceId);
		if (!trace) {
			return null;
		}

		const duration = Date.now() - trace.startTime;
		const result = {
			...trace,
			duration,
			endTime: Date.now(),
			metadata,
		};

		// 檢查是否為慢請求
		const isSlow = duration > this.config.slowRequestThreshold;

		if (isSlow) {
			this.logger.warn('🐌 Slow trace detected', {
				traceId,
				name: trace.name,
				duration,
				threshold: this.config.slowRequestThreshold,
				spans: trace.spans,
				...metadata,
			});
		} else {
			this.logger.info('⏱️ Trace completed', {
				traceId,
				name: trace.name,
				duration,
				spanCount: trace.spans.length,
				...metadata,
			});
		}

		// 清理
		this.metrics.delete(traceId);

		return result;
	}

	/**
	 * 記錄自定義指標
	 */
	recordMetric(name, value, unit = 'ms', tags = {}) {
		this.logger.info('📊 Metric recorded', {
			name,
			value,
			unit,
			...tags,
		});

		// 可以傳送到監控系統（如 Prometheus、DataDog）
		// 這裡只記錄到日誌
	}

	/**
	 * 取得當前活躍的追蹤數量
	 */
	getActiveTracesCount() {
		return this.metrics.size;
	}
}

/**
 * 統一的監控管理器
 */
class MonitoringManager {
	constructor(config) {
		this.config = config;
		this.errorMonitor = new ErrorMonitor(config);
		this.performanceMonitor = new PerformanceMonitor(config);
		this.logger = getLogger();
	}

	/**
	 * 初始化監控系統
	 */
	async initialize() {
		this.logger.info('🚀 Initializing monitoring system', {
			sentryEnabled: this.config.sentryEnabled,
			performanceEnabled: this.config.enablePerformanceMonitoring,
			environment: this.config.environment,
		});

		if (this.config.sentryEnabled) {
			await this.errorMonitor.initSentry();
		}
	}

	/**
	 * 取得錯誤監控器
	 */
	getErrorMonitor() {
		return this.errorMonitor;
	}

	/**
	 * 取得效能監控器
	 */
	getPerformanceMonitor() {
		return this.performanceMonitor;
	}

	/**
	 * 建立監控中介軟體（用於 Worker）
	 */
	createMiddleware() {
		return async (request, env, ctx, next) => {
			const traceId = this.performanceMonitor.startTrace(`${request.method} ${new URL(request.url).pathname}`, {
				method: request.method,
				url: request.url,
			});

			try {
				// 執行請求處理
				const response = await next(request, env, ctx);

				// 記錄效能
				this.performanceMonitor.endTrace(traceId, {
					status: response?.status,
					success: true,
				});

				return response;
			} catch (error) {
				// 捕獲錯誤
				const errorInfo = this.errorMonitor.captureError(
					error,
					{
						method: request.method,
						url: request.url,
						traceId,
					},
					ErrorSeverity.ERROR,
				);

				// 記錄失敗的追蹤
				this.performanceMonitor.endTrace(traceId, {
					success: false,
					errorId: errorInfo.errorId,
				});

				// 重新丟擲錯誤
				throw error;
			}
		};
	}
}

/**
 * 預設監控例項
 */
let defaultMonitoring = null;

/**
 * 取得預設監控例項
 */
export function getMonitoring(env = null) {
	if (!defaultMonitoring) {
		const config = new MonitoringConfig({
			sentryDsn: env?.SENTRY_DSN || null,
			sentryEnabled: !!env?.SENTRY_DSN,
			sentryEnvironment: env?.ENVIRONMENT || 'production',
			sentryRelease: env?.VERSION || '1.5.0',
			errorSampleRate: parseFloat(env?.ERROR_SAMPLE_RATE || '1.0'),
			traceSampleRate: parseFloat(env?.TRACE_SAMPLE_RATE || '0.1'),
			enablePerformanceMonitoring: env?.ENABLE_PERFORMANCE_MONITORING !== 'false',
			slowRequestThreshold: parseInt(env?.SLOW_REQUEST_THRESHOLD || '3000'),
			environment: env?.ENVIRONMENT || 'production',
			serviceName: '2fa',
			version: env?.VERSION || '1.5.0',
		});

		defaultMonitoring = new MonitoringManager(config);
	}

	return defaultMonitoring;
}

/**
 * 重置預設監控例項（主要用於測試）
 */
export function resetMonitoring() {
	defaultMonitoring = null;
}

/**
 * 快捷方法
 */
export const monitoring = {
	/**
	 * 捕獲錯誤
	 */
	captureError: (error, context, severity) => {
		return getMonitoring().getErrorMonitor().captureError(error, context, severity);
	},

	/**
	 * 捕獲訊息
	 */
	captureMessage: (message, level, context) => {
		return getMonitoring().getErrorMonitor().captureMessage(message, level, context);
	},

	/**
	 * 新增麵包屑
	 */
	addBreadcrumb: (message, category, data) => {
		return getMonitoring().getErrorMonitor().addBreadcrumb(message, category, data);
	},

	/**
	 * 開始效能追蹤
	 */
	startTrace: (name, context) => {
		return getMonitoring().getPerformanceMonitor().startTrace(name, context);
	},

	/**
	 * 結束效能追蹤
	 */
	endTrace: (traceId, metadata) => {
		return getMonitoring().getPerformanceMonitor().endTrace(traceId, metadata);
	},

	/**
	 * 記錄指標
	 */
	recordMetric: (name, value, unit, tags) => {
		return getMonitoring().getPerformanceMonitor().recordMetric(name, value, unit, tags);
	},
};

/**
 * 匯出類和設定
 */
export { MonitoringConfig, MonitoringManager, ErrorMonitor, PerformanceMonitor };

/**
 * 使用示例：
 *
 * // 初始化監控
 * const monitoring = getMonitoring(env);
 * await monitoring.initialize();
 *
 * // 捕獲錯誤
 * try {
 *   // ... 操作 ...
 * } catch (error) {
 *   monitoring.getErrorMonitor().captureError(error, {
 *     operation: 'addSecret',
 *     userId: '123'
 *   });
 * }
 *
 * // 效能追蹤
 * const traceId = monitoring.getPerformanceMonitor().startTrace('DatabaseQuery');
 * // ... 執行查詢 ...
 * monitoring.getPerformanceMonitor().endTrace(traceId, { rows: 10 });
 *
 * // 麵包屑
 * monitoring.getErrorMonitor().addBreadcrumb('User clicked button', 'user-action', {
 *   buttonId: 'add-secret'
 * });
 */
