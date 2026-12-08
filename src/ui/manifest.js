import { getRequestLanguage } from '../utils/i18n.js';
import { getStandaloneText } from './standalone.js';
import { getPublicAppearanceBackdrop } from './publicAppearance.js';

/**
 * PWA Manifest 生成模組
 * 提供 Web App Manifest 用於支援 PWA 安裝和 WebAPK
 */

/**
 * 生成 Web App Manifest
 * @param {Request} request - HTTP 請求物件（用於取得主機名）
 * @returns {Response} Manifest JSON 響應
 */
export function createManifest(request, appearance = null) {
	const url = new URL(request.url);
	const baseUrl = `${url.protocol}//${url.host}`;
	const language = getRequestLanguage(request, 'en');
	const t = (key) => getStandaloneText(language, key);
	const safeMode = url.searchParams.get('safeMode') === '1' || url.searchParams.get('disableCustomCode') === '1';
	const defaultIcon = (size) => `${baseUrl}/icon-${size}.png${safeMode ? '?safeMode=1' : ''}`;
	// Android colors an installed app's navigation bar with theme_color, one color
	// for light and dark mode alike, and only when the installed app updates.
	// Without it Chrome paints the bar black rather than following the phone's
	// mode. Under an app theme both the bar and the splash screen use the theme's
	// light background; the page's theme-color still colors the status bar.
	const backdrop = safeMode ? null : getPublicAppearanceBackdrop(appearance);

	// 簡化的 Manifest 配置，確保最佳相容性
	const manifest = {
		name: t('manifestName'),
		short_name: '2FA',
		lang: language,
		description: t('manifestDescription'),
		start_url: safeMode ? '/?safeMode=1' : '/',
		display: 'standalone',
		background_color: backdrop || '#ffffff',
		theme_color: backdrop || '#2196F3',
		orientation: 'portrait-primary',
		scope: '/',

		// 使用 SVG 格式圖示（宣告為 any 型別以提高相容性）
		icons: [
			{
				src: defaultIcon(192),
				sizes: '192x192',
				type: 'image/svg+xml',
				purpose: 'any',
			},
			{
				src: defaultIcon(512),
				sizes: '512x512',
				type: 'image/svg+xml',
				purpose: 'any',
			},
			{
				src: defaultIcon(192),
				sizes: '192x192',
				type: 'image/svg+xml',
				purpose: 'maskable',
			},
		],

		categories: ['productivity', 'utilities', 'security'],

		// 移除 screenshots（非必需）

		// 簡化的快捷方式（無圖示）
		shortcuts: [
			{
				name: t('manifestAdd'),
				short_name: t('manifestAddShort'),
				description: t('manifestAddDescription'),
				url: safeMode ? '/?safeMode=1&action=add' : '/?action=add',
			},
			{
				name: t('manifestScan'),
				short_name: t('manifestScanShort'),
				description: t('manifestScanDescription'),
				url: safeMode ? '/?safeMode=1&action=scan' : '/?action=scan',
			},
		],

		related_applications: [],
		prefer_related_applications: false,

		// 顯示模式（從最佳到降級）
		display_override: ['standalone', 'minimal-ui'],

		// 簡化的協議處理器
		protocol_handlers: [
			{
				protocol: 'web+otpauth',
				url: safeMode ? '/?safeMode=1&otpauth=%s' : '/?otpauth=%s',
			},
		],
	};

	return new Response(JSON.stringify(manifest, null, 2), {
		status: 200,
		headers: {
			'Content-Type': 'application/manifest+json',
			'Cache-Control': appearance ? 'no-cache' : 'public, max-age=3600',
			'Access-Control-Allow-Origin': '*',
			'Content-Language': language,
			Vary: 'Accept-Language, X-Language',
		},
	});
}

/**
 * 生成預設圖示（Base64 SVG）
 * 如果沒有實際圖示檔案，可以使用這個作為後備
 * @param {number} size - 圖示大小
 * @returns {Response} PNG 圖示響應
 */
export function createDefaultIcon(size = 192) {
	// 建立一個簡單的 SVG 圖示
	const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="grad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" style="stop-color:#2196F3;stop-opacity:1" />
      <stop offset="100%" style="stop-color:#1976D2;stop-opacity:1" />
    </linearGradient>
  </defs>
  
  <!-- 背景 -->
  <rect width="${size}" height="${size}" rx="${size * 0.15}" fill="url(#grad)"/>
  
  <!-- 锁图标 -->
  <g transform="translate(${size * 0.3}, ${size * 0.25})">
    <!-- 锁身 -->
    <rect x="0" y="${size * 0.2}" width="${size * 0.4}" height="${size * 0.3}"
          rx="${size * 0.05}" fill="white" opacity="0.95"/>

    <!-- 锁扣 -->
    <path d="M ${size * 0.05} ${size * 0.2}
             L ${size * 0.05} ${size * 0.15}
             A ${size * 0.1} ${size * 0.1} 0 0 1 ${size * 0.35} ${size * 0.15}
             L ${size * 0.35} ${size * 0.2}"
          fill="none" stroke="white" stroke-width="${size * 0.04}"
          stroke-linecap="round" opacity="0.95"/>
    
    <!-- 钥匙孔 -->
    <circle cx="${size * 0.2}" cy="${size * 0.32}" r="${size * 0.04}" fill="#2196F3"/>
    <rect x="${size * 0.18}" y="${size * 0.32}" width="${size * 0.04}" height="${size * 0.08}" 
          rx="${size * 0.01}" fill="#2196F3"/>
  </g>
  
  <!-- 2FA 文字 -->
  <text x="${size / 2}" y="${size * 0.85}" 
        font-family="Arial, sans-serif" 
        font-size="${size * 0.12}" 
        font-weight="bold" 
        fill="white" 
        text-anchor="middle" 
        opacity="0.95">2FA</text>
</svg>`;

	return new Response(svg, {
		status: 200,
		headers: {
			'Content-Type': 'image/svg+xml',
			'Cache-Control': 'public, max-age=86400',
			'Access-Control-Allow-Origin': '*',
		},
	});
}
