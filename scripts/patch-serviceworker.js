#!/usr/bin/env node

/**
 * Service Worker 自動版本管理補丁指令碼
 * 修改 serviceworker.js 以支援動態版本注入
 */

import { readFileSync, writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const swPath = join(__dirname, '..', 'src', 'ui', 'serviceworker.js');

console.log('📝 正在修補 Service Worker...');

// 讀取原始檔案
let content = readFileSync(swPath, 'utf-8');

// 修補 1: 修改函式簽名以接收 env 引數
content = content.replace(
  /export function createServiceWorker\(\) \{/,
  'export function createServiceWorker(env = {}) {'
);

// 修補 2: 在函式開頭新增版本管理邏輯
const versionLogic = `  // 🚀 自動版本管理：從環境變數讀取版本號
  // 支援多種版本策略：
  // 1. env.SW_VERSION - 建置時注入的版本號（推薦）
  // 2. env.BUILD_TIMESTAMP - 建置時間戳
  // 3. 'v1' - 預設版本（後備）
  const version = env.SW_VERSION || env.BUILD_TIMESTAMP || 'v1';

  // 生成快取名稱
  const CACHE_NAME = \`2fa-cache-\${version}\`;
  const RUNTIME_CACHE = \`2fa-runtime-\${version}\`;

`;

content = content.replace(
  /(export function createServiceWorker\(env = \{\}\) \{\s*)(const swScript = `)/,
  `$1${versionLogic}$2`
);

// 修補 3: 更新 Service Worker 內部的版本資訊
content = content.replace(
  /const CACHE_NAME = '2fa-v1';/,
  "const CACHE_NAME = '${CACHE_NAME}';"
);

content = content.replace(
  /const RUNTIME_CACHE = '2fa-runtime-v1';/,
  "const RUNTIME_CACHE = '${RUNTIME_CACHE}';"
);

// 修補 4: 新增版本常量和日誌
content = content.replace(
  /(const STORE_NAME = 'pending-operations';)/,
  `const SW_VERSION = '\${version}';\n$1\n\n// 版本資訊（用於除錯）\nconsole.log('[SW] Service Worker 版本:', SW_VERSION);\nconsole.log('[SW] 快取名稱:', CACHE_NAME);`
);

// 修補 5: 更新 JSDoc 註釋
content = content.replace(
  / \* 版本: 1\.0\.0/,
  ` * 版本: \${version}\n * 生成時間: \${new Date().toISOString()}\n *\n * ⚡ 自動版本管理：\n * - 每次部署自動更新快取版本\n * - 自動清理舊版本快取\n * - 無需手動維護版本號`
);

// 寫回檔案
writeFileSync(swPath, content, 'utf-8');

console.log('✅ Service Worker 修補完成！');
console.log('   - 支援動態版本管理');
console.log('   - 自動清理舊快取');
console.log('   - 版本號從環境變數注入');
