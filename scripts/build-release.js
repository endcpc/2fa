/**
 * 建置釋出版本的單檔案 Worker
 *
 * 這個指令碼將所有模組打包成單個 JS 檔案，方便使用者直接部署到 Cloudflare Workers
 *
 * 使用方法：
 * node scripts/build-release.js [--minify] [--output=dist/worker.js]
 */

import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const rootDir = join(__dirname, '..');

// 解析命令列引數
const args = process.argv.slice(2);
const shouldMinify = args.includes('--minify');
const outputArg = args.find(arg => arg.startsWith('--output='));
const outputPath = outputArg
  ? join(rootDir, outputArg.split('=')[1])
  : join(rootDir, 'dist', 'worker.js');

console.log('🚀 開始建置 Release 版本...\n');

async function buildRelease() {
  try {
    // 確保輸出目錄存在
    const outputDir = dirname(outputPath);
    if (!existsSync(outputDir)) {
      mkdirSync(outputDir, { recursive: true });
    }

    // 讀取 package.json 取得版本資訊
    const packageJson = JSON.parse(
      readFileSync(join(rootDir, 'package.json'), 'utf-8')
    );

    // 生成版本資訊
    const buildDate = new Date().toISOString();
    const version = packageJson.version;
    const serviceWorkerVersion = `v${version}-${buildDate.replace(/[^\d]/g, '').slice(0, 14)}`;

    console.log('📦 專案資訊：');
    console.log(`   名稱: ${packageJson.name}`);
    console.log(`   版本: ${version}`);
    console.log(`   建置時間: ${buildDate}\n`);

    // 使用 esbuild 打包
    console.log('⚙️  正在打包模組...');
    const result = await build({
      entryPoints: [join(rootDir, 'src', 'worker.js')],
      bundle: true,
      format: 'esm',
      target: 'es2022',
      platform: 'neutral',
      mainFields: ['browser', 'module', 'main'],
      outfile: outputPath,
      minify: shouldMinify,
      sourcemap: false,
      banner: {
        js: `/**
 * 2FA Manager - Cloudflare Worker (Release Build)
 *
 * @name ${packageJson.name}
 * @version ${version}
 * @author ${packageJson.author}
 * @license ${packageJson.license}
 * @build ${buildDate}
 *
 * This is a bundled release version for easy deployment.
 * For source code, visit: https://github.com/wuzf/2fa
 */
`,
      },
      define: {
        'process.env.VERSION': JSON.stringify(version),
        'process.env.BUILD_DATE': JSON.stringify(buildDate),
        'globalThis.__BUILD_SW_VERSION__': JSON.stringify(serviceWorkerVersion),
      },
      external: [],
      logLevel: 'info',
    });

    // 取得檔案大小
    const outputContent = readFileSync(outputPath, 'utf-8');
    const fileSizeKB = (Buffer.byteLength(outputContent, 'utf-8') / 1024).toFixed(2);

    console.log('\n✅ 建置成功！');
    console.log(`   輸出檔案: ${outputPath}`);
    console.log(`   檔案大小: ${fileSizeKB} KB`);
    console.log(`   壓縮模式: ${shouldMinify ? '已啟用' : '未啟用'}`);

    // 生成後設資料檔案
    const metadataPath = outputPath.replace('.js', '.metadata.json');
    const metadata = {
      name: packageJson.name,
      version: version,
      author: packageJson.author,
      license: packageJson.license,
      buildDate: buildDate,
      minified: shouldMinify,
      fileSizeKB: parseFloat(fileSizeKB),
      repository: packageJson.repository?.url || 'https://github.com/wuzf/2fa',
    };

    writeFileSync(metadataPath, JSON.stringify(metadata, null, 2));
    console.log(`   後設資料檔案: ${metadataPath}`);

    // 生成部署說明
    const readmePath = join(outputDir, 'DEPLOY.md');
    const deployReadme = `# 2FA Manager - 部署說明

## 📦 釋出版本

- **版本**: ${version}
- **建置時間**: ${buildDate}
- **檔案大小**: ${fileSizeKB} KB

## 🚀 部署到 Cloudflare Workers

### 方法 1: 使用 Cloudflare Dashboard (推薦)

1. 登入 [Cloudflare Dashboard](https://dash.cloudflare.com/)
2. 選擇 "Workers & Pages" → "Create application" → "Create Worker"
3. 點選 "Edit Code"
4. 複製 \`worker.js\` 的全部內容
5. 貼上到編輯器中，替換預設程式碼
6. 點選 "Save and Deploy"

### 方法 2: 使用 Wrangler CLI

\`\`\`bash
# 安裝 wrangler (如果還沒安裝)
npm install -g wrangler

# 登入 Cloudflare
wrangler login

# 部署 worker
wrangler deploy worker.js
\`\`\`

## ⚙️ 設定環境變數

部署後需要設定以下環境變數：

### 1. 建立 KV Namespace

\`\`\`bash
wrangler kv:namespace create SECRETS_KV
\`\`\`

或在 Dashboard 中：
- Workers & Pages → KV → Create namespace
- 名稱：SECRETS_KV

### 2. 繫結 KV Namespace

在 Worker 設定中繫結 KV：
- Variable name: \`SECRETS_KV\`
- KV namespace: 選擇剛建立的 namespace

### 3. 設定金鑰（推薦）

\`\`\`bash
# 生成加密金鑰
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"

# 設定金鑰
wrangler secret put ENCRYPTION_KEY
\`\`\`

或在 Dashboard 中：
- Worker 設定 → Variables → Add variable
- Variable name: \`ENCRYPTION_KEY\`
- Type: Secret
- Value: [你的 32 位元組 base64 金鑰]

### 4. 按需設定雲盤 OAuth（可選）

如果你準備啟用 OneDrive / Google Drive 遠端備份，還需要額外設定：

- \`ONEDRIVE_CLIENT_ID\`
- \`ONEDRIVE_CLIENT_SECRET\`
- \`GOOGLE_DRIVE_CLIENT_ID\`
- \`GOOGLE_DRIVE_CLIENT_SECRET\`
- \`OAUTH_REDIRECT_BASE_URL\`（使用自定義域名時推薦顯式設定，例如 \`https://2fa.example.com\`）

完成變數設定後，再參考網盤備份設定指南：

- https://github.com/wuzf/2fa/blob/main/docs/CLOUD_DRIVE_SETUP.md

### 5. Service Worker 版本

當前 release 建置已內嵌 Service Worker 版本回退值：

- \`${serviceWorkerVersion}\`

即使你直接把 \`dist/worker.js\` 貼上到 Cloudflare Dashboard 部署，PWA 快取版本也會隨本次建置一起更新。

## 🔒 安全建議

1. **必須設定加密金鑰**: 使用 \`ENCRYPTION_KEY\` 保護儲存的 2FA 金鑰
2. **設定訪問密碼**: 首次訪問時會提示設定密碼
3. **使用 HTTPS**: Cloudflare Workers 預設使用 HTTPS
4. **定期備份**: 使用應用內的備份功能定期匯出資料
5. **保留原始加密金鑰**: 丟失 \`ENCRYPTION_KEY\` 後無法解密已有金鑰、備份和遠端同步憑據

## 📚 更多資訊

- [專案主頁](https://github.com/wuzf/2fa)
- [完整文件](https://github.com/wuzf/2fa/blob/main/README.md)
- [部署指南](https://github.com/wuzf/2fa/blob/main/docs/DEPLOYMENT.md)
- [網盤備份設定指南](https://github.com/wuzf/2fa/blob/main/docs/CLOUD_DRIVE_SETUP.md)

## 📝 版本資訊

\`\`\`json
${JSON.stringify(metadata, null, 2)}
\`\`\`
`;

    writeFileSync(readmePath, deployReadme);
    console.log(`   部署說明: ${readmePath}`);

    console.log('\n🎉 建置完成！\n');
    console.log('📖 接下來的步驟：');
    console.log('   1. 檢視 dist/DEPLOY.md 瞭解部署說明');
    console.log('   2. 將 dist/worker.js 部署到 Cloudflare Workers');
    console.log('   3. 設定 KV namespace 和環境變數\n');

  } catch (error) {
    console.error('\n❌ 建置失敗：', error);
    process.exit(1);
  }
}

buildRelease();
