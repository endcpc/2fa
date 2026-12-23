// Run with node scripts/deploy.js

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
 *   node scripts/deploy.js --env development # 部署到 wrangler.toml 中的 [env.development] 環境
 *   不帶 --env 時部署頂層配置，即生產環境；也可以用 CLOUDFLARE_ENV 選擇環境，--env 優先
 *
 * wrangler.toml 全程只讀：注入版本和補全 KV id 後的配置寫入專案根目錄的臨時檔案
 * （wrangler.deploy.<pid>.tmp.toml，已被 .gitignore 忽略），通過 --config 交給 Wrangler，結束後刪除。
 * 臨時檔案與 wrangler.toml 同目錄，main、assets 等相對路徑的基準不變。部署中途按 Ctrl+C 或程序被殺時，
 * 最多殘留這個被忽略的臨時檔案，wrangler.toml 不會停在改過的狀態。
 */

import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync, writeFileSync } from 'fs';
import { basename, dirname, join } from 'path';
import { fileURLToPath } from 'url';

import { injectWorkerVersion, useBuiltRuntime } from './deploy-config.js';
import { buildRuntime, writeRuntime } from './build-runtime.js';
import { applyKvBinding, parseDeploymentArgs, parseNamespaceList, readWorkerNameOverride, resolveKvBinding } from './deploy-namespace.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const args = process.argv.slice(2);
const { versionStrategy, envName: explicitEnvName } = parseDeploymentArgs(args);
// Match Wrangler's environment selection before resolving any storage binding.
const envName = explicitEnvName || process.env.CLOUDFLARE_ENV || null;
const envArg = envName ? `--env ${envName}` : '';
const wranglerCli = fileURLToPath(import.meta.resolve('wrangler'));

console.log('');
console.log('🚀 ========================================');
console.log('   2FA Manager 自动化部署');
console.log('========================================');
console.log('');

try {
	const version = generateVersion(versionStrategy);
	const projectRoot = join(__dirname, '..');
	const wranglerPath = join(projectRoot, 'wrangler.toml');
	// 每個程序獨立的檔名，避免同時部署兩個環境時互相覆蓋
	const deployConfigPath = join(projectRoot, `wrangler.deploy.${process.pid}.tmp.toml`);
	const originalConfig = readFileSync(wranglerPath, 'utf-8');

	console.log(`   ✅ 版本号: ${version}`);
	console.log('');

	console.log('📝 Step 2: 注入版本到配置...');

	let modifiedConfig = injectWorkerVersion(originalConfig, version);

	console.log(`   ✅ 已注入版本: ${version}`);
	console.log('');

	// Step 2.5: 自動檢測並繫結已有 KV namespace，防止重複建立
	console.log('🔍 Step 2.5: 检测已有 KV namespace...');
	// Cloudflare Workers Builds 部署到所連線的 Worker，其名稱可能與配置檔案中的 name 不同
	const workerNameOverride = readWorkerNameOverride();
	if (workerNameOverride !== undefined) {
		console.log(`   ℹ️ 按 Cloudflare 提供的实际 Worker 名称查找: ${workerNameOverride}`);
	}
	const binding = await resolveKvBinding(
		modifiedConfig,
		envName,
		() =>
			parseNamespaceList(
				execFileSync(
					process.execPath,
					[wranglerCli, 'kv', 'namespace', 'list', '--config', wranglerPath, ...(envName ? ['--env', envName] : [])],
					{ encoding: 'utf-8', cwd: projectRoot, stdio: ['pipe', 'pipe', 'pipe'] },
				),
			),
		{ workerNameOverride },
	);
	if (binding.kind === 'configured') {
		console.log('   ✅ 保留配置中明确指定的 SECRETS_KV');
	} else if (binding.kind === 'existing') {
		modifiedConfig = applyKvBinding(modifiedConfig, envName, binding);
		console.log(`   ✅ 复用唯一匹配的 KV: ${binding.title}`);
	} else {
		console.log('   ℹ️ 未找到当前 Worker 的明确匹配 KV，将由 Wrangler 按绑定创建');
	}
	console.log('');

	const runtime = await buildRuntime({ rootDir: projectRoot });
	const runtimeDir = join(projectRoot, '.wrangler', `runtime-deploy-${process.pid}`);
	const runtimePath = join(runtimeDir, 'worker.js');
	console.log(`   内容构建: ${runtime.buildId}`);
	console.log('🚀 Step 3: 部署到 Cloudflare Workers...');
	console.log(`   命令: npx wrangler deploy --config ${basename(deployConfigPath)} ${envArg}`.trim());
	console.log('   （wrangler.toml 保持不变，修改后的配置只写入上述临时文件）');
	console.log('');

	try {
		// 寫入放在 try 內：寫入失敗留下的半截檔案同樣會在 finally 中刪除
		writeRuntime(runtimePath, runtime.code);
		modifiedConfig = useBuiltRuntime(modifiedConfig, `.wrangler/runtime-deploy-${process.pid}/worker.js`);
		writeFileSync(deployConfigPath, modifiedConfig, 'utf-8');
		execFileSync(process.execPath, [wranglerCli, 'deploy', '--config', deployConfigPath, ...(envName ? ['--env', envName] : [])], {
			stdio: 'inherit',
			encoding: 'utf-8',
			cwd: projectRoot,
		});

		console.log('');
		console.log('✅ ========================================');
		console.log('   部署成功！');
		console.log('========================================');
		console.log('');
		console.log(`📦 版本: ${version}`);
		console.log(`🌐 环境: ${envArg || '生产环境 (production)'}`);
		console.log('');
	} catch (deployError) {
		console.error('');
		console.error('❌ ========================================');
		console.error('   部署失败');
		console.error('========================================');
		console.error('');
		throw deployError;
	} finally {
		console.log('🧹 Step 4: 删除临时部署配置...');
		rmSync(deployConfigPath, { force: true });
		rmSync(runtimeDir, { recursive: true, force: true });
		console.log('   ✅ 已删除，wrangler.toml 未被修改');
		console.log('');
	}
} catch (error) {
	console.error('');
	console.error('❌ 部署流程失败:');
	console.error('   ', error.message);
	console.error('');
	process.exit(1);
}

function generateVersion(versionStrategyArg) {
	console.log('📦 Step 1: 生成 Service Worker 版本号...');
	return execFileSync(
		process.execPath,
		[join(__dirname, 'generate-version.js'), ...(versionStrategyArg ? [versionStrategyArg] : []), '--verbose'],
		{ encoding: 'utf-8', cwd: join(__dirname, '..') },
	)
		.trim()
		.split('\n')[0];
}
