/**
 * Favicon 代理 API
 * 在 Worker 層代理 favicon 請求，支援多個上游源
 * 解決中國網路環境無法訪問 Google Favicon API 的問題
 */

import { createErrorResponse } from '../utils/response.js';
import { getLogger } from '../utils/logger.js';
import { checkRateLimit, createRateLimitResponse, getClientIdentifier, scopedRateLimitKey } from '../utils/rateLimit.js';

const MAX_FAVICON_BYTES = 512 * 1024;
const FAVICON_RATE_LIMIT = { maxAttempts: 120, windowSeconds: 60 };

async function readBoundedFaviconBody(response) {
	const contentLength = Number(response.headers.get('content-length'));
	if (Number.isFinite(contentLength) && contentLength > MAX_FAVICON_BYTES) {
		await response.body?.cancel?.().catch(() => {});
		return null;
	}
	if (!response.body || typeof response.body.getReader !== 'function') {
		const buf = await response.arrayBuffer();
		return buf.byteLength <= MAX_FAVICON_BYTES ? buf : null;
	}
	const reader = response.body.getReader();
	const chunks = [];
	let total = 0;
	while (true) {
		const { done, value } = await reader.read();
		if (done) {
			break;
		}
		total += value.byteLength;
		if (total > MAX_FAVICON_BYTES) {
			await reader.cancel().catch(() => {});
			return null;
		}
		chunks.push(value);
	}
	const merged = new Uint8Array(total);
	let offset = 0;
	for (const chunk of chunks) {
		merged.set(chunk, offset);
		offset += chunk.byteLength;
	}
	return merged.buffer;
}

/**
 * Favicon API 上游源配置
 * 按優先順序排序，失敗時自動降級到下一個源
 *
 * 🌐 源選擇說明：
 * 1. Google - 國際使用者首選（中國大陸可能無法訪問）
 * 2. Yandex - 俄羅斯搜尋引擎（全球包括中國通常可訪問）
 * 3. Direct HTTPS - 直接訪問網站標準位置的favicon
 * 4. Direct HTTP - 兜底方案（某些老舊網站仍使用HTTP）
 */
const ALLOWED_IMAGE_MIME_TYPES = new Set([
	'image/png',
	'image/x-icon',
	'image/vnd.microsoft.icon',
	'image/jpeg',
	'image/jpg',
	'image/gif',
	'image/webp',
	'image/avif',
	'image/bmp',
]);

const BLOCKED_TLD_SUFFIXES = ['.local', '.internal', '.localhost', '.localdomain', '.lan', '.home.arpa'];

function getSafeImageContentType(contentTypeHeader) {
	if (!contentTypeHeader || typeof contentTypeHeader !== 'string') {
		return null;
	}
	const mime = contentTypeHeader.split(';')[0].trim().toLowerCase();
	return ALLOWED_IMAGE_MIME_TYPES.has(mime) ? mime : null;
}

const FAVICON_SOURCES = [
	{
		name: 'Google',
		url: (domain) => `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`,
		timeout: 5000,
		allowRedirects: true,
	},
	{
		name: 'Yandex',
		url: (domain) => `https://favicon.yandex.net/favicon/${encodeURIComponent(domain)}`,
		timeout: 5000,
		allowRedirects: true,
	},
	{
		name: 'Direct-HTTPS',
		url: (domain) => `https://${domain}/favicon.ico`,
		timeout: 3000,
		allowRedirects: false,
	},
	{
		name: 'Direct-HTTP',
		url: (domain) => `http://${domain}/favicon.ico`,
		timeout: 3000,
		allowRedirects: false,
	},
];

/**
 * 處理 favicon 代理請求
 * @param {Request} request - HTTP 請求物件
 * @param {Object} env - 環境變數
 * @param {string} domain - 域名
 * @returns {Response} favicon 圖片響應
 */
export async function handleFaviconProxy(request, env, domain) {
	const logger = getLogger(env);

	// 驗證域名格式
	if (!domain || !isValidDomain(domain)) {
		return createErrorResponse('无效域名', '请提供有效的域名', 400, request);
	}

	if (env?.SECRETS_KV && request) {
		const clientIP = getClientIdentifier(request);
		const rateLimitInfo = await checkRateLimit(scopedRateLimitKey('favicon', clientIP), env, FAVICON_RATE_LIMIT);
		if (!rateLimitInfo.allowed) {
			return createRateLimitResponse(rateLimitInfo, request);
		}
	}

	// 嘗試從多個源取得 favicon
	let lastError = null;

	for (const source of FAVICON_SOURCES) {
		try {
			const faviconUrl = source.url(domain);
			logger.debug(`尝试从 ${source.name} 获取 favicon`, { domain, url: faviconUrl });

			// 使用 AbortController 實現超時
			const controller = new AbortController();
			const timeoutId = setTimeout(() => controller.abort(), source.timeout);

			try {
				const response = await fetch(faviconUrl, {
					signal: controller.signal,
					redirect: source.allowRedirects ? 'follow' : 'error',
					headers: {
						'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
						Accept: 'image/avif,image/webp,image/apng,image/png,image/x-icon,image/*;q=0.8',
					},
				});

				// 檢查響應狀態與安全光柵圖片 MIME（拒絕 SVG 以防同源 XSS）
				const safeContentType = response.ok ? getSafeImageContentType(response.headers.get('content-type')) : null;
				if (safeContentType) {
					const faviconBody = await readBoundedFaviconBody(response);
					if (faviconBody) {
						logger.info(`成功从 ${source.name} 获取 favicon`, { domain });

						// 克隆響應並新增快取頭與安全頭
						return new Response(faviconBody, {
							status: response.status,
							statusText: response.statusText,
							headers: {
								'Content-Type': safeContentType,
								'Cache-Control': 'public, max-age=86400', // 快取24小時
								'Content-Security-Policy': "default-src 'none'; sandbox",
								'X-Content-Type-Options': 'nosniff',
								'X-Favicon-Source': source.name,
								'Access-Control-Allow-Origin': '*',
							},
						});
					}
					lastError = new Error(`${source.name} 返回的图标超过大小限制`);
					logger.warn(`${source.name} 图标超过大小限制`, { domain });
					continue;
				}

				await response.body?.cancel?.().catch(() => {});

				// 非圖片響應或錯誤狀態，嘗試下一個源
				lastError = new Error(`${source.name} 返回非成功状态: ${response.status}`);
				logger.warn(`${source.name} 获取失败`, { domain, status: response.status });
			} catch (fetchError) {
				if (fetchError.name === 'AbortError') {
					lastError = new Error(`${source.name} 请求超时`);
					logger.warn(`${source.name} 请求超时`, { domain, timeout: source.timeout });
				} else {
					lastError = fetchError;
					logger.warn(`${source.name} 请求失败`, { domain, error: fetchError.message });
				}
			} finally {
				clearTimeout(timeoutId);
			}
		} catch (error) {
			lastError = error;
			logger.error(`${source.name} 处理失败`, { domain, error: error.message });
		}
	}

	// 所有源都失敗，返回錯誤
	logger.error('所有 favicon 源都失败', { domain, lastError: lastError?.message });

	// 返回 404，但不返回錯誤 JSON（讓客戶端的 img onerror 處理）
	const safeHeaderError =
		String(lastError?.message || '')
			.replace(/[^\x20-\x7E]+/g, ' ')
			.trim()
			.slice(0, 120) || 'All sources failed';

	return new Response('', {
		status: 404,
		statusText: 'Not Found',
		headers: {
			'Content-Type': 'text/plain',
			'Cache-Control': 'no-cache',
			'X-Favicon-Error': safeHeaderError,
		},
	});
}

/**
 * 驗證域名格式
 * @param {string} domain - 域名
 * @returns {boolean} 是否有效
 */
function isValidDomain(domain) {
	if (typeof domain !== 'string' || domain.length === 0 || domain.length > 253) {
		return false;
	}

	const lower = domain.toLowerCase();

	// 檢查是否包含危險字元或內網/保留後綴
	if (lower.includes('..') || lower.includes('//') || lower.includes('@')) {
		return false;
	}
	if (BLOCKED_TLD_SUFFIXES.some((suffix) => lower.endsWith(suffix))) {
		return false;
	}

	// 必須至少包含兩級標籤，且頂級域為字母或 punycode（自動拒絕 localhost 與 IPv4/IPv6 字面量）
	const domainRegex = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/;
	return domainRegex.test(lower);
}
