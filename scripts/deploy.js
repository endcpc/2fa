#!/usr/bin/env node

/**
 * 自動化部署指令碼
 *
 * 功能：
 * 1. 自動生成 Service Worker 版本號
 * 2. 注入版本到環境變數
 * 3. 執行 wrangler 部署
 *
 * 使用方式：
 *   node scripts/deploy.js                  # 使用時間戳版本
 *   node scripts/deploy.js --git            # 使用 git commit 版本
 *   node scripts/deploy.js --package        # 使用 package.json 版本
 *   node scripts/deploy.js --env production # 部署到生產環境
 */

import { execSync } from 'child_process';
import { readFileSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

import { extractWorkerName, injectKvNamespaceId, injectWorkerVersion } from './deploy-config.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const args = process.argv.slice(2);
const versionStrategy = args.includes('--git') ? '--git' :
  args.includes('--package') ? '--package' :
    '';

const envIndex = args.indexOf('--env');
const envArg = envIndex !== -1 && args[envIndex + 1] ? `--env ${args[envIndex + 1]}` : '';

console.log('');
console.log('🚀 ========================================');
console.log('   2FA Manager 自動化部署');
console.log('========================================');
console.log('');

try {
  const version = generateVersion(versionStrategy);
  const wranglerPath = join(__dirname, '..', 'wrangler.toml');
  const originalConfig = readFileSync(wranglerPath, 'utf-8');

  console.log(`   ✅ 版本號: ${version}`);
  console.log('');

  console.log('📝 Step 2: 注入版本到設定...');

  let modifiedConfig = injectWorkerVersion(originalConfig, version);

  console.log(`   ✅ 已注入版本: ${version}`);
  console.log('');

  // Step 2.5: 自動檢測並繫結已有 KV namespace，防止重複建立
  console.log('🔍 Step 2.5: 檢測已有 KV namespace...');
  const existingKv = findExistingKvId(extractWorkerName(modifiedConfig));
  if (existingKv) {
    modifiedConfig = injectKvNamespaceId(modifiedConfig, existingKv.id);
    console.log(`   ✅ 複用已有 KV: ${existingKv.title} (${existingKv.id})`);
  } else {
    console.log('   ℹ️ 未檢測到已有 KV，將由 Wrangler 自動建立');
  }
  console.log('');

  writeFileSync(wranglerPath, modifiedConfig, 'utf-8');

  console.log('🚀 Step 3: 部署到 Cloudflare Workers...');
  console.log(`   命令: npx wrangler deploy ${envArg}`.trim());
  console.log('');

  try {
    execSync(`npx wrangler deploy ${envArg}`.trim(), {
      stdio: 'inherit',
      encoding: 'utf-8',
    });

    console.log('');
    console.log('✅ ========================================');
    console.log('   部署成功！');
    console.log('========================================');
    console.log('');
    console.log(`📦 版本: ${version}`);
    console.log(`🌐 環境: ${envArg || '生產環境 (production)'}`);
    console.log('');
  } catch (deployError) {
    console.error('');
    console.error('❌ ========================================');
    console.error('   部署失敗');
    console.error('========================================');
    console.error('');
    throw deployError;
  } finally {
    console.log('🔄 Step 4: 恢復設定檔案...');
    writeFileSync(wranglerPath, originalConfig, 'utf-8');
    console.log('   ✅ 設定已恢復');
    console.log('');
  }
} catch (error) {
  console.error('');
  console.error('❌ 部署流程失敗:');
  console.error('   ', error.message);
  console.error('');
  process.exit(1);
}

function generateVersion(versionStrategyArg) {
  console.log('📦 Step 1: 生成 Service Worker 版本號...');
  const versionCmd = `node ${join(__dirname, 'generate-version.js')} ${versionStrategyArg} --verbose`;
  return execSync(versionCmd, { encoding: 'utf-8' }).trim().split('\n')[0];
}

function findExistingKvId(workerName) {
  try {
    const output = execSync('npx wrangler kv namespace list', {
      encoding: 'utf-8',
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    const namespaces = JSON.parse(output);
    if (!namespaces.length) return null;

    // 按優先順序匹配，覆蓋 wrangler auto-provision、Dashboard 建立、老版本等命名格式
    const match =
      namespaces.find(ns => ns.title === `${workerName}-SECRETS_KV`) ||
      namespaces.find(ns => ns.title === `${workerName}-secrets-kv`) ||
      namespaces.find(ns => ns.title === 'SECRETS_KV') ||
      namespaces.find(ns => ns.title === workerName) ||
      namespaces.find(ns => ns.title.includes('SECRETS_KV')) ||
      namespaces.find(ns => ns.title.includes('secrets-kv')) ||
      (namespaces.length === 1 ? namespaces[0] : null);

    return match ? { id: match.id, title: match.title } : null;
  } catch {
    return null;
  }
}
