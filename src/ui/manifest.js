/**
 * PWA Manifest 生成模組
 * 提供 Web App Manifest 用於支援 PWA 安裝和 WebAPK
 */

/**
 * 生成 Web App Manifest
 * @param {Request} request - HTTP 請求物件（用於取得主機名）
 * @returns {Response} Manifest JSON 回應
 */
export function createManifest(request) {
	const url = new URL(request.url);
	const baseUrl = `${url.protocol}//${url.host}`;

	// 簡化的 Manifest 設定，確保最佳相容性
	const manifest = {
		name: '2FA - 兩步驗證金鑰管理器',
		short_name: '2FA',
		description: '安全的兩步驗證金鑰管理器，支援 TOTP、HOTP 驗證碼生成',
		start_url: '/',
		display: 'standalone',
		background_color: '#ffffff',
		theme_color: '#2196F3',
		orientation: 'portrait-primary',
		scope: '/',

		// 使用 SVG 格式圖示（宣告為 any 類型以提高相容性）
		icons: [
			{
				src: `${baseUrl}/icon-192.png`,
				sizes: '192x192',
				type: 'image/svg+xml',
				purpose: 'any',
			},
			{
				src: `${baseUrl}/icon-512.png`,
				sizes: '512x512',
				type: 'image/svg+xml',
				purpose: 'any',
			},
			{
				src: `${baseUrl}/icon-192.png`,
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
				name: '新增金鑰',
				short_name: '新增',
				description: '快速新增新的 2FA 金鑰',
				url: '/?action=add',
			},
			{
				name: '掃描QR 碼',
				short_name: '掃描',
				description: '掃描QR 碼新增金鑰',
				url: '/?action=scan',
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
				url: '/?otpauth=%s',
			},
		],
	};

	return new Response(JSON.stringify(manifest, null, 2), {
		status: 200,
		headers: {
			'Content-Type': 'application/manifest+json',
			'Cache-Control': 'public, max-age=3600',
			'Access-Control-Allow-Origin': '*',
		},
	});
}

/**
 * 生成預設圖示（Base64 SVG）
 * 如果沒有實際圖示檔案，可以使用這個作為後備
 * @param {number} size - 圖示大小
 * @returns {Response} PNG 圖示回應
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
  
  <!-- 鎖圖示 -->
  <g transform="translate(${size * 0.3}, ${size * 0.25})">
    <!-- 鎖身 -->
    <rect x="0" y="${size * 0.2}" width="${size * 0.4}" height="${size * 0.3}"
          rx="${size * 0.05}" fill="white" opacity="0.95"/>

    <!-- 鎖釦 -->
    <path d="M ${size * 0.05} ${size * 0.2}
             L ${size * 0.05} ${size * 0.15}
             A ${size * 0.1} ${size * 0.1} 0 0 1 ${size * 0.35} ${size * 0.15}
             L ${size * 0.35} ${size * 0.2}"
          fill="none" stroke="white" stroke-width="${size * 0.04}"
          stroke-linecap="round" opacity="0.95"/>
    
    <!-- 鑰匙孔 -->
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
