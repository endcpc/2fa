/**
 * 匯入UI互動模組
 * 包含模態框、拖拽、檔案處理等UI相關功能
 */

/**
 * 取得匯入UI互動程式碼
 * @returns {string} JavaScript 程式碼
 */
export function getImportUICode() {
	return `
    // ========== 匯入UI互動 ==========

    // 匯入預覽資料
    let importPreviewData = [];
    let lastImportStats = [0, 0, 0];
    let importPreviewRenderers = [];
    function formatImportPreviewName(name, type = 'totp', digits = 6, period = 30, algorithm = 'SHA1') {
      let label = name || t('transferUnknownService');
      if (String(type).toLowerCase() !== 'totp') label += ' [' + String(type).toUpperCase() + ']';
      if (digits !== 6) label += t('transferDigitBadge', { digits });
      if (period !== 30 && String(type).toLowerCase() === 'totp') label += ' [' + period + 's]';
      if (algorithm !== 'SHA1') label += ' [' + algorithm + ']';
      return label;
    }
    function setImportPreviewRenderer(element, render) {
      const refresh = () => { element.innerHTML = render(); };
      importPreviewRenderers.push(refresh);
      refresh();
    }
    let lastImportProgress = null;
    let pendingImportRetryItems = null;
    // 續傳累計狀態：上一次分片匯入中已完成部分的成功/失敗計數及失敗明細，
    // 讓使用者在多輪續傳後仍能看到整批匯入的真實彙總（含早先分片裡服務端返回的失敗項）
    let pendingImportPriorSuccessCount = 0;
    let pendingImportPriorFailCount = 0;
    let pendingImportPriorFailures = [];
    // 之前各輪離線時只進了本機佇列的條數，續傳完成後仍要提示它們待同步
    let pendingImportPriorQueuedCount = 0;
    // 進度面板用：首輪進入時記錄整批原始總數 + 每輪結束時累加的"已處理"計數，
    // 這樣續傳時 totalItems/processedItems 與 successCount/failCount 同處一個座標系，
    // 不再出現 "20 / 20 成功 120 失敗 3" 這種本輪分母 + 累計計數的混顯
    let pendingImportOriginalTotalItems = 0;
    let pendingImportPriorProcessedItems = 0;

    // 自動預覽防抖計時器
    let autoPreviewTimer = null;

    // 同步清理匯入預覽 DOM、在途解密狀態與敏感密碼輸入值
    function clearImportPreviewAndSensitiveInputs() {
      ['encryptedJsonPassword', 'mpoPassword', 'freeotpPassword', 'totpAuthPassword'].forEach(id => {
        const input = document.getElementById(id);
        if (input) input.value = '';
      });
      const previewList = document.getElementById('importPreviewList');
      if (previewList) {
        previewList.innerHTML = '';
      }
      importPreviewRenderers = [];
      importPreviewData = [];
      if (typeof resetMpoPending === 'function') resetMpoPending();
      if (typeof resetEncryptedJsonPending === 'function') resetEncryptedJsonPending();
    }

    // 自動預覽匯入（帶防抖；入口處立即作廢舊解密載荷，消除防抖視窗內的舊明文操作）
    function autoPreviewImport() {
      // 清除之前的計時器
      if (autoPreviewTimer) {
        clearTimeout(autoPreviewTimer);
      }

      const previewDiv = document.getElementById('importPreview');
      const executeBtn = document.getElementById('executeImportBtn');
      if (previewDiv) previewDiv.style.display = 'none';
      if (executeBtn) executeBtn.disabled = true;
      clearImportPreviewAndSensitiveInputs();
      resetImportRetryState();
      resetImportProgress();

      // 設定新的計時器，500ms 後觸發預覽
      autoPreviewTimer = setTimeout(() => {
        const text = document.getElementById('importText').value.trim();
        if (text) {
          previewImport();
        }
      }, 500);
    }

    // ========== 智慧輸入區拖拽功能 ==========

    // 處理拖拽懸停
    function handleDragOver(event) {
      event.preventDefault();
      event.stopPropagation();
      const textarea = document.getElementById('importText');
      if (textarea) {
        textarea.classList.add('drag-over');
      }
    }

    // 處理拖拽離開
    function handleDragLeave(event) {
      event.preventDefault();
      event.stopPropagation();
      const textarea = document.getElementById('importText');
      if (textarea) {
        textarea.classList.remove('drag-over');
      }
    }

    // 處理檔案拖放
    function handleFileDrop(event) {
      event.preventDefault();
      event.stopPropagation();

      const textarea = document.getElementById('importText');
      if (textarea) {
        textarea.classList.remove('drag-over');
      }

      const files = event.dataTransfer.files;
      if (files.length > 0) {
        processImportFile(files[0]);
      }
    }

    // 清除已選檔案
    function clearSelectedFile(event) {
      event.stopPropagation();

      // 重置檔案輸入
      const fileInput = document.getElementById('importFileInput');
      if (fileInput) fileInput.value = '';

      // 隱藏檔案資訊徽章
      const badge = document.getElementById('fileInfoBadge');
      if (badge) badge.style.display = 'none';

      // 重置文本區域狀態
      const textarea = document.getElementById('importText');
      if (textarea) {
        textarea.value = '';
        textarea.classList.remove('has-content');
      }

      // 隱藏預覽並停用匯入按鈕，同時同步清零密碼框與在途解密狀態
      document.getElementById('importPreview').style.display = 'none';
      document.getElementById('executeImportBtn').disabled = true;
      clearImportPreviewAndSensitiveInputs();
      resetImportRetryState();
      resetImportProgress();
    }

    // 更新檔案資訊徽章顯示
    function updateFileInfo(file) {
      const badge = document.getElementById('fileInfoBadge');
      const nameEl = document.getElementById('selectedFileName');
      const sizeEl = document.getElementById('selectedFileSize');
      const textarea = document.getElementById('importText');

      if (nameEl) nameEl.textContent = file.name;
      if (sizeEl) sizeEl.textContent = '(' + (file.size / 1024).toFixed(1) + 'KB)';
      if (badge) badge.style.display = 'flex';
      if (textarea) textarea.classList.add('has-content');
    }

    // 處理匯入檔案（統一處理拖拽和選擇）
    function processImportFile(file) {
      if (!file) return;

      // 切換新檔案時立即同步作廢舊的解密載荷與預覽，防止檔案讀取期間誤操作舊明文
      if (autoPreviewTimer) {
        clearTimeout(autoPreviewTimer);
        autoPreviewTimer = null;
      }
      const previewDiv = document.getElementById('importPreview');
      const executeBtn = document.getElementById('executeImportBtn');
      if (previewDiv) previewDiv.style.display = 'none';
      if (executeBtn) executeBtn.disabled = true;
      clearImportPreviewAndSensitiveInputs();
      resetImportRetryState();
      resetImportProgress();

      // 檢查檔案型別
      // 支援 .html.txt (Ente Auth 匯出格式)、.mafile/.mafiles/.mpo (Watt Toolkit / Steam++)
      const validExtensions = ['.txt', '.csv', '.json', '.html', '.htm', '.2fas', '.xml', '.html.txt', '.authpro', '.encrypt', '.mafile', '.mafiles', '.mpo'];
      const fileName = file.name.toLowerCase();
      const isValidType = validExtensions.some(ext => fileName.endsWith(ext));

      if (!isValidType) {
        showCenterToast('❌', t('transferUnsupportedFile'));
        return;
      }

      // 更新文件信息徽章
      updateFileInfo(file);

      if (fileName.endsWith('.mpo')) {
        const mpoReader = new FileReader();
        mpoReader.onload = function(e) {
          previewMpoBackup(new Uint8Array(e.target.result));
        };
        mpoReader.onerror = function() {
          showCenterToast('❌', t('transferReadFileFailed'));
        };
        mpoReader.readAsArrayBuffer(file);
        return;
      }

      const reader = new FileReader();
      reader.onload = function(e) {
        const content = decodeImportFileContent(file.name, e.target.result);
        document.getElementById('importText').value = content;

        // 自動預覽
        setTimeout(() => {
          previewImport();
        }, 100);
      };
      reader.onerror = function() {
        showCenterToast('❌', t('transferReadFileFailed'));
      };
      reader.readAsArrayBuffer(file);
    }

    // 更新匯入統計資訊（新的內聯統計）
    function updateImportStats(validCount, invalidCount, skippedCount) {
      lastImportStats = [validCount, invalidCount, skippedCount];
      const statValid = document.getElementById('statValid');
      const statInvalid = document.getElementById('statInvalid');
      const statTotal = document.getElementById('statTotal');

      if (statValid) setTranslatedText(statValid, 'transferValidCount', { count: validCount });
      if (statInvalid) setTranslatedText(statInvalid, 'transferInvalidCount', { count: invalidCount });
      if (statTotal) {
        const total = validCount + invalidCount + (skippedCount || 0);
        setTranslatedText(statTotal, 'transferTotalCount', { count: total });
      }
    }

    // 清空續傳累計狀態（pendingImportRetryItems 要同步清空時一起呼叫，保證不殘留舊的失敗明細）
    function resetImportRetryState() {
      pendingImportRetryItems = null;
      pendingImportPriorSuccessCount = 0;
      pendingImportPriorFailCount = 0;
      pendingImportPriorFailures = [];
      pendingImportPriorQueuedCount = 0;
      pendingImportOriginalTotalItems = 0;
      pendingImportPriorProcessedItems = 0;
    }

    // 顯示匯入模態框
    function setImportProgressVisible(visible) {
      const progressPanel = document.getElementById('importProgress');
      if (progressPanel) {
        progressPanel.style.display = visible ? 'block' : 'none';
      }
    }

    function resetImportProgress() {
      lastImportProgress = null;
      setImportProgressVisible(false);

      const defaults = {
        importProgressTitle: t('transferImportProgress'),
        importProgressPercent: '0%',
        importProgressStatus: t('transferPreparing'),
        importProgressDetail: '0 / 0',
        importProgressChunk: t('transferChunk', { index: 0, count: 0 }),
        importProgressSuccess: t('transferSuccessCount', { count: 0 }),
        importProgressFail: t('transferFailCount', { count: 0 })
      };

      Object.keys(defaults).forEach(function(id) {
        const element = document.getElementById(id);
        if (element) {
          element.textContent = defaults[id];
        }
      });

      const progressFill = document.getElementById('importProgressFill');
      if (progressFill) {
        progressFill.style.width = '0%';
      }
    }

    function showImportProgress(state) {
      setImportProgressVisible(true);
      updateImportProgress(state);
    }

    function updateImportProgress(state) {
      lastImportProgress = state;
      const totalItems = Math.max(Number(state && state.totalItems) || 0, 0);
      const processedItems = Math.min(Math.max(Number(state && state.processedItems) || 0, 0), totalItems || 0);
      const successCount = Math.max(Number(state && state.successCount) || 0, 0);
      const failCount = Math.max(Number(state && state.failCount) || 0, 0);
      const chunkCount = Math.max(Number(state && state.chunkCount) || 0, 0);
      const chunkIndex = Math.min(Math.max(Number(state && state.chunkIndex) || 0, 0), chunkCount || 0);
      const percent = totalItems > 0 ? Math.round((processedItems / totalItems) * 100) : 0;

      setImportProgressVisible(true);

      const title = document.getElementById('importProgressTitle');
      const percentEl = document.getElementById('importProgressPercent');
      const status = document.getElementById('importProgressStatus');
      const detail = document.getElementById('importProgressDetail');
      const chunk = document.getElementById('importProgressChunk');
      const success = document.getElementById('importProgressSuccess');
      const fail = document.getElementById('importProgressFail');
      const progressFill = document.getElementById('importProgressFill');

      if (title) setTranslatedText(title, state?.titleKey || 'transferImportProgress');
      if (percentEl) percentEl.textContent = percent + '%';
      if (status) setTranslatedText(status, state?.messageKey || 'transferImporting', state?.messageParams || {});
      if (detail) detail.textContent = processedItems + ' / ' + totalItems;
      if (chunk) setTranslatedText(chunk, 'transferChunk', { index: chunkIndex, count: chunkCount });
      if (success) setTranslatedText(success, 'transferSuccessCount', { count: successCount });
      if (fail) setTranslatedText(fail, 'transferFailCount', { count: failCount });
      if (progressFill) progressFill.style.width = percent + '%';
    }

    function refreshImportTranslations() {
      importPreviewRenderers.forEach(render => render());
      updateImportStats(...lastImportStats);
      if (lastImportProgress) updateImportProgress(lastImportProgress);
      else resetImportProgress();
    }

    function showImportModal() {
      showModal('importModal', () => {
        // 清空文本輸入框
        const textarea = document.getElementById('importText');
        if (textarea) {
          textarea.value = '';
          textarea.classList.remove('has-content', 'drag-over');
        }
        // 隱藏預覽區域
        document.getElementById('importPreview').style.display = 'none';
        // 重置匯入按鈕
        const executeBtn = document.getElementById('executeImportBtn');
        executeBtn.disabled = true;
        setTranslatedText(executeBtn, 'transferImport');
        // 隱藏檔案資訊徽章
        const badge = document.getElementById('fileInfoBadge');
        if (badge) badge.style.display = 'none';
        // 重置檔案輸入框
        const fileInput = document.getElementById('importFileInput');
        if (fileInput) fileInput.value = '';
        // 重置統計資訊
        updateImportStats(0, 0, 0);
        resetImportProgress();
        // 清空預覽資料、預覽 DOM 及敏感密碼輸入
        clearImportPreviewAndSensitiveInputs();
        resetImportRetryState();
      });
    }

    // 隱藏匯入模態框
    function hideImportModal() {
      // 清除自動預覽計時器
      if (autoPreviewTimer) {
        clearTimeout(autoPreviewTimer);
        autoPreviewTimer = null;
      }

      // 立即同步作廢在途解密並清零敏感密碼輸入框，避免等待 300ms 動畫回撥
      clearImportPreviewAndSensitiveInputs();

      hideModal('importModal', () => {
        // 清空文本輸入框並重置狀態
        const textarea = document.getElementById('importText');
        if (textarea) {
          textarea.value = '';
          textarea.classList.remove('has-content', 'drag-over');
        }
        // 隱藏預覽區域
        document.getElementById('importPreview').style.display = 'none';
        // 重置匯入按鈕
        const executeBtn = document.getElementById('executeImportBtn');
        executeBtn.disabled = true;
        setTranslatedText(executeBtn, 'transferImport');
        clearImportPreviewAndSensitiveInputs();
        resetImportRetryState();
        // 重置檔案輸入框，確保下次可以選擇同一個檔案
        const fileInput = document.getElementById('importFileInput');
        if (fileInput) {
          fileInput.value = '';
        }
        // 隱藏檔案資訊徽章
        const badge = document.getElementById('fileInfoBadge');
        if (badge) {
          badge.style.display = 'none';
        }
        resetImportProgress();
      });
    }

    // 處理匯入檔案（選擇檔案）
    function handleImportFile(event) {
      const file = event.target.files[0];
      processImportFile(file);
    }
`;
}
