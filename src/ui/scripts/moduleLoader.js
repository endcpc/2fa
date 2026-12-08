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

    function showModuleBuildUpdate() {
      if (document.getElementById('moduleBuildUpdate')) return;
      const banner = document.createElement('div');
      banner.id = 'moduleBuildUpdate';
      banner.className = 'offline-banner show';
      banner.setAttribute('role', 'status');
      const text = document.createElement('span');
      text.textContent = t('moduleBuildChanged');
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'btn btn-secondary';
      button.textContent = t('restoreRefresh');
      button.onclick = async () => {
        if (typeof requestThemeRuntimeReload === 'function') return requestThemeRuntimeReload('update');
        if (typeof window.__2FA_REFRESH_BLOCKED__ === 'function' && window.__2FA_REFRESH_BLOCKED__()) {
          showCenterToast('⚠️', t('moduleRefreshBlocked'));
          return;
        }
        window.location.reload();
      };
      banner.append(text, button);
      document.body.prepend(banner);
      window.dispatchEvent(new CustomEvent('module-build-mismatch'));
    }

    // 模組載入狀態
    let loadingModuleName = null;
    const moduleLoadState = {
      appearance: { loaded: false, loading: false, code: null },
      import: { loaded: false, loading: false, code: null },
      export: { loaded: false, loading: false, code: null },
      backup: { loaded: false, loading: false, code: null },
      qrcode: { loaded: false, loading: false, code: null },
      tools: { loaded: false, loading: false, code: null },
      googleMigration: { loaded: false, loading: false, code: null }
    };

    // One deadline covers both response headers and the entire body. The
    // losing read is side-effect free even when an underlying fetch ignores
    // abort, so it can never inject code or reset a later retry's state.
    async function readHostModuleCode(moduleName, buildId, isCurrent) {
      const controller = new AbortController();
      let expired = false;
      let timer;
      const assertCurrent = () => {
        if (expired) throw new Error(t('moduleLoadTimeout', {module:getModuleDisplayName(moduleName)}));
        if (!isCurrent()) throw new Error('Host module request expired');
      };
      const deadline = new Promise((_, reject) => {
        timer = setTimeout(() => {
          expired = true;
          reject(new Error(t('moduleLoadTimeout', {module:getModuleDisplayName(moduleName)})));
          controller.abort();
        }, 15000);
      });
      try {
        const reading = (async () => {
          assertCurrent();
          const response = await authenticatedFetch(\`/modules/\${moduleName}.js?build=\${encodeURIComponent(buildId)}\`, {signal:controller.signal});
          assertCurrent();
          if (response.status === 409 || (response.ok && buildId && response.headers.get('X-2FA-Build') !== buildId)) {
            showModuleBuildUpdate();
            throw new Error(t('moduleBuildChanged'));
          }
          if (!response.ok) throw new Error(t('moduleHttpError', {status:response.status}));
          const code = await response.text();
          assertCurrent();
          return code;
        })();
        return await Promise.race([reading, deadline]);
      } finally {
        expired = true;
        clearTimeout(timer);
        controller.abort();
      }
    }

    /**
     * 載入模組
     * @param {string} moduleName - 模組名稱
     * @returns {Promise<void>}
     */
    function loadModule(moduleName) {
      const state = moduleLoadState[moduleName];
      if (!state) return Promise.reject(new Error('Unknown host module'));
      if (state.loaded) return Promise.resolve();
      if (state.promise) return state.promise;
      const session = typeof accountStore !== 'undefined' ? accountStore.getSessionGeneration() : null;
      const mountGuard = typeof window.__2FA_APP_MODULE_GUARD__ === 'function' ? window.__2FA_APP_MODULE_GUARD__() : () => true;
      const isCurrent = () => mountGuard() && (session === null || accountStore.isSessionCurrent(session));
      const task = (async () => {
      // 開始載入
      moduleLoadState[moduleName].loading = true;
      console.log(\`📦 开始加载模块: \${moduleName}\`);

      try {
        // 顯示載入提示
        loadingModuleName = moduleName;
        showLoadingToast(t('moduleLoading', { module: getModuleDisplayName(moduleName) }));

        if (!isCurrent()) throw new Error('Host module request expired');
        // 從伺服器取得模組程式碼
        const buildId = window.__2FA_BUILD_ID__ || '';
        const code = await readHostModuleCode(moduleName, buildId, isCurrent);
        if (!isCurrent()) throw new Error('Host module request expired');

        // 執行模組程式碼（注入到全域性作用域）
        const script = document.createElement('script');
        script.textContent = code;
        document.head.appendChild(script);

        // 標記為已載入
        moduleLoadState[moduleName].loaded = true;
        moduleLoadState[moduleName].code = code;

        console.log(\`✅ 模块 \${moduleName} 加载成功\`);
        hideLoadingToast();

      } catch (error) {
        console.error(\`❌ 加载模块 \${moduleName} 失败:\`, error);
        moduleLoadState[moduleName].loading = false;
        hideLoadingToast();
        showCenterToast('❌', t('moduleLoadFailed', { error: error.message }));
        throw error;
      } finally {
        moduleLoadState[moduleName].loading = false;
      }
      })();
      state.promise = task.finally(() => { state.promise = null; });
      return state.promise;
    }

    /**
     * 取得模組顯示名稱
     * @param {string} moduleName - 模組名稱
     * @returns {string} 顯示名稱
     */
    function getModuleDisplayName(moduleName) {
      const displayNames = {
        appearance: 'appearanceTitle',
        import: 'moduleImport',
        export: 'moduleExport',
        backup: 'moduleBackup',
        qrcode: 'moduleQRCode',
        tools: 'moduleTools',
        googleMigration: 'moduleGoogleMigration'
      };
      return displayNames[moduleName] ? t(displayNames[moduleName]) : moduleName;
    }

    /**
     * 顯示載入Toast
     * @param {string} message - 提示消息
     */
    function showLoadingToast(message) {
      let toast = document.getElementById('loadingToast');
      if (!toast) {
        toast = document.createElement('div');
        toast.id = 'loadingToast';
        toast.className = 'dialog-toast';
        toast.setAttribute('role', 'status');
        const spinner = document.createElement('div');
        spinner.className = 'dialog-spinner';
        spinner.setAttribute('aria-hidden', 'true');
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
    function refreshModuleLoaderLanguage() {
      if (loadingModuleName) showLoadingToast(t('moduleLoading', { module: getModuleDisplayName(loadingModuleName) }));
    }

    function hideLoadingToast() {
      loadingModuleName = null;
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
            throw new Error(t('moduleFunctionMissing', { module: getModuleDisplayName(moduleName) }));
          }
        } catch (error) {
          console.error(\`调用 \${functionName} 失败:\`, error);
          showCenterToast('❌', t('moduleLoadFailed', { error: error.message }));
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
    window.createBackupNow = createLazyWrapper('backup', 'createBackupNow');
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

    console.log('📦 模块懒加载系统已初始化');
  `;
}
