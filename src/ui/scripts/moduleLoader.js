/**
 * 模組懶載入器
 * 實現按需載入大型功能模組，最佳化首次載入效能
 *
 * 可延遲載入的模組：
 * - import 模組（src/ui/scripts/import/index.js 入口）- 匯入功能
 * - export.js - 匯出功能
 * - backup.js - 備份管理
 * - qrcode.js - QR 碼生成
 * - tools.js + 工具模組 - 工具集
 */

/**
 * 取得模組載入器程式碼
 * @returns {string} JavaScript 程式碼
 */
export function getModuleLoaderCode() {
	return `
    // ========== 模組懶載入系統 ==========

    // 模組載入狀態
    const moduleLoadState = {
      import: { loaded: false, loading: false, code: null },
      export: { loaded: false, loading: false, code: null },
      backup: { loaded: false, loading: false, code: null },
      qrcode: { loaded: false, loading: false, code: null },
      tools: { loaded: false, loading: false, code: null },
      googleMigration: { loaded: false, loading: false, code: null }
    };

    /**
     * 載入模組
     * @param {string} moduleName - 模組名稱
     * @returns {Promise<void>}
     */
    async function loadModule(moduleName) {
      // 如果已載入，直接返回
      if (moduleLoadState[moduleName].loaded) {
        console.log(\`✅ 模組 \${moduleName} 已載入\`);
        return;
      }

      // 如果正在載入，等待載入完成
      if (moduleLoadState[moduleName].loading) {
        console.log(\`⏳ 模組 \${moduleName} 正在載入中...\`);
        // 輪詢等待載入完成（最多5秒）
        const startTime = Date.now();
        while (moduleLoadState[moduleName].loading && Date.now() - startTime < 5000) {
          await new Promise(resolve => setTimeout(resolve, 100));
        }

        if (moduleLoadState[moduleName].loaded) {
          return;
        } else {
          throw new Error(\`模組 \${moduleName} 載入超時\`);
        }
      }

      // 開始載入
      moduleLoadState[moduleName].loading = true;
      console.log(\`📦 開始載入模組: \${moduleName}\`);

      try {
        // 顯示載入提示
        showLoadingToast(\`正在載入 \${getModuleDisplayName(moduleName)}...\`);

        // 從伺服器取得模組程式碼
        const response = await authenticatedFetch(\`/modules/\${moduleName}.js\`);

        if (!response.ok) {
          throw new Error(\`載入模組失敗: \${response.statusText}\`);
        }

        const code = await response.text();

        // 執行模組程式碼（注入到全域性作用域）
        const script = document.createElement('script');
        script.textContent = code;
        document.head.appendChild(script);

        // 標記為已載入
        moduleLoadState[moduleName].loaded = true;
        moduleLoadState[moduleName].code = code;

        console.log(\`✅ 模組 \${moduleName} 載入成功\`);
        hideLoadingToast();

      } catch (error) {
        console.error(\`❌ 載入模組 \${moduleName} 失敗:\`, error);
        moduleLoadState[moduleName].loading = false;
        hideLoadingToast();
        showCenterToast('❌', \`載入功能失敗: \${error.message}\`);
        throw error;
      } finally {
        moduleLoadState[moduleName].loading = false;
      }
    }

    /**
     * 取得模組顯示名稱
     * @param {string} moduleName - 模組名稱
     * @returns {string} 顯示名稱
     */
    function getModuleDisplayName(moduleName) {
      const displayNames = {
        import: '匯入功能',
        export: '匯出功能',
        backup: '備份管理',
        qrcode: 'QR 碼功能',
        tools: '工具集',
        googleMigration: 'Google遷移'
      };
      return displayNames[moduleName] || moduleName;
    }

    /**
     * 顯示載入Toast
     * @param {string} message - 提示訊息
     */
    function showLoadingToast(message) {
      let toast = document.getElementById('loadingToast');
      if (!toast) {
        toast = document.createElement('div');
        toast.id = 'loadingToast';
        toast.style.cssText = \`
          position: fixed;
          top: 20px;
          left: 50%;
          transform: translateX(-50%);
          background: #2196F3;
          color: white;
          padding: 12px 24px;
          border-radius: 8px;
          font-size: 14px;
          z-index: 10001;
          display: flex;
          align-items: center;
          gap: 10px;
          box-shadow: 0 4px 12px rgba(0,0,0,0.15);
        \`;

        const spinner = document.createElement('div');
        spinner.style.cssText = \`
          width: 16px;
          height: 16px;
          border: 2px solid rgba(255,255,255,0.3);
          border-top-color: white;
          border-radius: 50%;
          animation: spin 0.8s linear infinite;
        \`;
        toast.appendChild(spinner);

        const text = document.createElement('span');
        text.textContent = message;
        toast.appendChild(text);

        document.body.appendChild(toast);
      } else {
        toast.querySelector('span').textContent = message;
        toast.style.display = 'flex';
      }
    }

    /**
     * 隱藏載入Toast
     */
    function hideLoadingToast() {
      const toast = document.getElementById('loadingToast');
      if (toast) {
        toast.style.display = 'none';
      }
    }

    // ========== 懶載入包裝函式 ==========

    /**
     * 建立懶載入包裝函式
     * @param {string} moduleName - 模組名稱
     * @param {string} functionName - 函式名稱
     * @param {boolean} returnsValue - 是否返回值
     * @returns {Function} 包裝後的函式
     */
    function createLazyWrapper(moduleName, functionName, returnsValue = false) {
      // 建立包裝函式
      const wrapper = async function(...args) {
        try {
          // 首次呼叫時載入模組
          await loadModule(moduleName);

          // 檢查函式是否已載入
          if (typeof window[functionName] === 'function' && window[functionName] !== wrapper) {
            // 呼叫實際的函式
            const result = window[functionName](...args);
            if (returnsValue) {
              return result;
            }
          } else {
            throw new Error(\`函式 \${functionName} 在模組 \${moduleName} 中未找到\`);
          }
        } catch (error) {
          console.error(\`呼叫 \${functionName} 失敗:\`, error);
          showCenterToast('❌', \`功能載入失敗: \${error.message}\`);
        }
      };

      return wrapper;
    }

    // 匯入功能懶載入
    window.showImportModal = createLazyWrapper('import', 'showImportModal');
    window.hideImportModal = createLazyWrapper('import', 'hideImportModal');
    window.handleImportFile = createLazyWrapper('import', 'handleImportFile');
    window.autoPreviewImport = createLazyWrapper('import', 'autoPreviewImport');
    window.previewImport = createLazyWrapper('import', 'previewImport');
    window.executeImport = createLazyWrapper('import', 'executeImport');

    // 匯出功能懶載入
    window.exportAllSecrets = createLazyWrapper('export', 'exportAllSecrets');
    window.selectExportFormat = createLazyWrapper('export', 'selectExportFormat');
    window.showExportFormatModal = createLazyWrapper('export', 'showExportFormatModal');
    window.hideExportFormatModal = createLazyWrapper('export', 'hideExportFormatModal');

    // 備份管理懶載入
    window.loadBackupList = createLazyWrapper('backup', 'loadBackupList');
    window.loadMoreBackupList = createLazyWrapper('backup', 'loadMoreBackupList');
    window.showRestoreModal = createLazyWrapper('backup', 'showRestoreModal');
    window.hideRestoreModal = createLazyWrapper('backup', 'hideRestoreModal');
    window.selectBackupFromDropdown = createLazyWrapper('backup', 'selectBackupFromDropdown');
    window.exportSelectedBackup = createLazyWrapper('backup', 'exportSelectedBackup');
    window.selectBackupExportFormat = createLazyWrapper('backup', 'selectBackupExportFormat');
    window.showBackupExportFormatModal = createLazyWrapper('backup', 'showBackupExportFormatModal');
    window.hideBackupExportFormatModal = createLazyWrapper('backup', 'hideBackupExportFormatModal');

    // 工具集懶載入
    // 注意：showToolsModal 和 hideToolsModal 在 ui.js 核心模組中，不需要懶載入
    // 只有具體的工具函式需要懶載入
    window.showQRScanAndDecode = createLazyWrapper('tools', 'showQRScanAndDecode');
    window.showQRGenerateTool = createLazyWrapper('tools', 'showQRGenerateTool');
    window.showBase32Tool = createLazyWrapper('tools', 'showBase32Tool');
    window.showTimestampTool = createLazyWrapper('tools', 'showTimestampTool');
    window.showKeyCheckTool = createLazyWrapper('tools', 'showKeyCheckTool');
    window.showKeyGeneratorTool = createLazyWrapper('tools', 'showKeyGeneratorTool');
    window.showWebdavTool = createLazyWrapper('tools', 'showWebdavTool');
    window.showS3Tool = createLazyWrapper('tools', 'showS3Tool');
    window.showOneDriveTool = createLazyWrapper('tools', 'showOneDriveTool');
    window.showGoogleDriveTool = createLazyWrapper('tools', 'showGoogleDriveTool');
    window.showWebdavModal = createLazyWrapper('tools', 'showWebdavModal');
    window.showS3Modal = createLazyWrapper('tools', 'showS3Modal');
    window.showOneDriveModal = createLazyWrapper('tools', 'showOneDriveModal');
    window.showGoogleDriveModal = createLazyWrapper('tools', 'showGoogleDriveModal');

    // QR 碼功能懶載入
    window.showSecretQRCode = createLazyWrapper('qrcode', 'showSecretQRCode');
    window.showQRScanner = createLazyWrapper('qrcode', 'showQRScanner');
    window.hideQRScanner = createLazyWrapper('qrcode', 'hideQRScanner');
    window.stopQRScanner = createLazyWrapper('qrcode', 'stopQRScanner');
    window.showQRCode = createLazyWrapper('qrcode', 'showQRCode');

    // Google 遷移功能懶載入
    window.processGoogleMigration = createLazyWrapper('googleMigration', 'processGoogleMigration');
    window.showExportToGoogleModal = createLazyWrapper('googleMigration', 'showExportToGoogleModal');
    window.closeExportToGoogleModal = createLazyWrapper('googleMigration', 'closeExportToGoogleModal');
    window.selectAllExportSecrets = createLazyWrapper('googleMigration', 'selectAllExportSecrets');
    window.generateExportQRCodes = createLazyWrapper('googleMigration', 'generateExportQRCodes');
    window.showExportQRCodePage = createLazyWrapper('googleMigration', 'showExportQRCodePage');
    window.closeExportQRCodeModal = createLazyWrapper('googleMigration', 'closeExportQRCodeModal');
    window.showGoogleMigrationPreview = createLazyWrapper('googleMigration', 'showGoogleMigrationPreview');
    window.closeMigrationPreview = createLazyWrapper('googleMigration', 'closeMigrationPreview');
    window.confirmGoogleMigration = createLazyWrapper('googleMigration', 'confirmGoogleMigration');
    window.showImportResultModal = createLazyWrapper('googleMigration', 'showImportResultModal');
    window.closeImportResultModal = createLazyWrapper('googleMigration', 'closeImportResultModal');

    console.log('📦 模組懶載入系統已初始化');
  `;
}
