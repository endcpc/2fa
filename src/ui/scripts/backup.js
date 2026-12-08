import { LIMITS } from '../../utils/constants.js';

/**
 * 備份模組
 * 包含所有備份/恢復功能，用於管理金鑰備份
 */

/**
 * 取得備份相關程式碼
 * @returns {string} 備份 JavaScript 程式碼
 */
export function getBackupCode() {
	return `    // ========== 備份恢復功能模組 ==========

    function getSavedDefaultBackupExportFormat() {
      return getCachedDefaultExportFormat();
    }

    function getBackupExportFormatLabel(format) {
      const labels = {
        txt: 'TXT',
        json: 'JSON',
        csv: 'CSV',
        html: 'HTML'
      };
      return labels[format] || format.toUpperCase();
    }

    function getBackupStoredFormat(backup) {
      const format = backup && backup.format ? String(backup.format).trim().toLowerCase() : 'json';
      return ['txt', 'json', 'csv', 'html'].includes(format) ? format : 'json';
    }

    function updateBackupDefaultExportButton(format = getSavedDefaultBackupExportFormat()) {
      const defaultBtn = document.getElementById('backupUseDefaultBtn');
      if (!defaultBtn) {
        return;
      }

      defaultBtn.textContent = '按預設格式匯出 (' + getBackupExportFormatLabel(format) + ')';
      defaultBtn.disabled = false;
    }

    // 還原設定相關函式
    async function syncBackupDefaultExportButton() {
      updateBackupDefaultExportButton();
      const format = await getServerDefaultExportFormat({ forceRefresh: true });
      updateBackupDefaultExportButton(format);
      return format;
    }

    let selectedBackup = null;
    let backupList = [];
    let backupListCursor = null;
    let backupListHasMore = false;
    let backupListLoading = false;
    let backupPreviewRequestToken = 0;
    const BACKUP_LIST_PAGE_SIZE = 50;
    const BACKUP_UPLOAD_MAX_BYTES = ${LIMITS.MAX_EXPORT_SIZE};
    const BACKUP_UPLOAD_FILE_REGEX = /^backup_\\d{4}-\\d{2}-\\d{2}(?:_[\\w-]+)?\\.(?:json|txt|csv|html)$/i;
    let backupExportFormat = 'txt'; // 備份匯出格式

    function isActiveBackupPreviewRequest(backup, requestToken) {
      return requestToken === backupPreviewRequestToken && selectedBackup && selectedBackup.key === backup.key;
    }

    function formatBackupUploadSize(bytes) {
      if (!Number.isFinite(bytes) || bytes <= 0) {
        return '0 B';
      }
      if (bytes >= 1024 * 1024) {
        return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
      }
      if (bytes >= 1024) {
        return Math.ceil(bytes / 1024) + ' KB';
      }
      return bytes + ' B';
    }

    function getBackupFormatFromFileName(fileName) {
      const match = String(fileName || '').match(/\\.(json|txt|csv|html)$/i);
      return match ? match[1].toLowerCase() : 'json';
    }

    function setRestoreUploadStatus(message, isError) {
      const status = document.getElementById('restoreUploadStatus');
      if (!status) {
        return;
      }
      status.style.display = message ? 'block' : 'none';
      status.textContent = message || '';
      status.style.color = isError ? '#dc2626' : 'var(--text-secondary)';
    }

    function resetRestoreUploadInput() {
      const fileInput = document.getElementById('restoreBackupFileInput');
      if (fileInput) {
        fileInput.value = '';
      }
      setRestoreUploadStatus('', false);
    }

    function readRestoreBackupFile(file) {
      if (file && typeof file.text === 'function') {
        return file.text();
      }

      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(reader.error || new Error('讀取檔案失敗'));
        reader.readAsText(file);
      });
    }

    function showRestorePreviewMessage(message, className) {
      const previewElement = document.getElementById('restorePreview');
      const previewContent = document.getElementById('backupPreviewContent');
      if (!previewElement || !previewContent) {
        return;
      }
      previewElement.style.display = 'block';
      previewContent.innerHTML = '<div class="' + (className || 'loading-backup') + '">' + escapeHTML(message) + '</div>';
    }

    function resetBackupSelection() {
      backupPreviewRequestToken += 1;
      selectedBackup = null;
      resetRestoreUploadInput();

      const confirmRestoreBtn = document.getElementById('confirmRestoreBtn');
      if (confirmRestoreBtn) {
        confirmRestoreBtn.disabled = true;
        confirmRestoreBtn.title = '';
      }

      const exportBackupBtn = document.getElementById('exportBackupBtn');
      if (exportBackupBtn) {
        exportBackupBtn.disabled = true;
        exportBackupBtn.title = '';
      }

      const previewElement = document.getElementById('restorePreview');
      if (previewElement) {
        previewElement.style.display = 'none';
      }
    }

    function updateBackupListPagination() {
      const statusElement = document.getElementById('backupListStatus');
      const loadMoreBtn = document.getElementById('backupLoadMoreBtn');

      if (statusElement) {
        if (backupList.length === 0) {
          statusElement.textContent = '';
        } else if (backupListHasMore) {
          statusElement.textContent = '已載入 ' + backupList.length + ' 條備份，可繼續載入更早記錄';
        } else {
          statusElement.textContent = '已載入全部 ' + backupList.length + ' 條備份';
        }
      }

      if (loadMoreBtn) {
        const shouldShow = backupList.length > 0 && (backupListHasMore || backupListLoading);
        loadMoreBtn.style.display = shouldShow ? '' : 'none';
        loadMoreBtn.disabled = backupListLoading || !backupListHasMore;
        loadMoreBtn.textContent = backupListLoading ? '載入中...' : '載入更多';
      }
    }

    function showRestoreModal() {
      showModal('restoreModal', () => {
        loadBackupList();
      });
    }

    function hideRestoreModal() {
      hideModal('restoreModal', () => {
        backupListCursor = null;
        backupListHasMore = false;
        backupListLoading = false;
        resetBackupSelection();
        updateBackupListPagination();
      });
    }

    async function loadBackupList() {
      return loadBackupListPage();
    }

    async function loadMoreBackupList() {
      if (!backupListHasMore || !backupListCursor || backupListLoading) {
        return;
      }

      return loadBackupListPage({ append: true });
    }

    async function loadBackupListPage(options = {}) {
      const append = options.append === true;
      const backupSelectElement = document.getElementById('backupSelect');
      const selectedBackupKey = selectedBackup ? selectedBackup.key : '';

      if (!backupSelectElement || backupListLoading) {
        return;
      }

      if (!append) {
        backupList = [];
        backupListCursor = null;
        backupListHasMore = false;
        backupSelectElement.innerHTML = '<option value="">正在載入備份列表...</option>';
        backupSelectElement.disabled = true;
      }

      backupListLoading = true;
      updateBackupListPagination();

      try {
        const params = new URLSearchParams({ limit: String(BACKUP_LIST_PAGE_SIZE) });
        if (append && backupListCursor) {
          params.set('cursor', backupListCursor);
        }

        const response = await authenticatedFetch('/api/backup?' + params.toString());
        if (!response.ok) {
          throw new Error('取得備份列表失敗');
        }

        const data = await response.json();
        const nextBackups = data.backups || [];
        backupList = append ? backupList.concat(nextBackups) : nextBackups;
        backupListCursor = data.pagination && data.pagination.hasMore ? data.pagination.cursor : null;
        backupListHasMore = Boolean(data.pagination && data.pagination.hasMore && data.pagination.cursor);

        if (backupList.length === 0) {
          backupSelectElement.innerHTML = '<option value="">暫無備份檔案</option>';
          backupSelectElement.disabled = true;
          resetBackupSelection();
          updateBackupListPagination();
          return;
        }

        renderBackupSelect(backupList, selectedBackupKey);
        backupSelectElement.disabled = false;

        if (selectedBackupKey) {
          const refreshedSelectedBackup = backupList.find(item => item.key === selectedBackupKey);
          if (refreshedSelectedBackup) {
            selectedBackup = refreshedSelectedBackup;
          } else if (!append) {
            resetBackupSelection();
          }
        }

        updateBackupListPagination();
      } catch (error) {
        console.error('載入備份列表失敗:', error);

        if (!append) {
          backupSelectElement.innerHTML = '<option value="">載入備份列表失敗: ' + error.message + '</option>';
          backupSelectElement.disabled = true;
          resetBackupSelection();
        } else {
          showCenterToast('❌', '載入更多備份失敗: ' + error.message);
        }
      } finally {
        backupListLoading = false;
        updateBackupListPagination();
      }
    }

    function renderBackupSelect(backups, selectedBackupKey = '') {
      const backupSelectElement = document.getElementById('backupSelect');
      backupSelectElement.innerHTML = '<option value="">請選擇備份檔案...</option>';

      backups.forEach((backup, index) => {
        // 格式化日期為簡潔格式，適配移動裝置
        const date = new Date(backup.created);
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        const hours = String(date.getHours()).padStart(2, '0');
        const minutes = String(date.getMinutes()).padStart(2, '0');
        
        // 移動端最佳化：格式 "年-月-日 時:分 | 數量個"
        // 例如：2025-11-24 19:50 | 117個
        const backupTime = year + '-' + month + '-' + day + ' ' + hours + ':' + minutes;
        const formatLabel = getBackupExportFormatLabel(getBackupStoredFormat(backup));
        const optionText = backupTime + ' | ' + formatLabel + ' | ' + (backup.count || 0) + '個';

        const option = document.createElement('option');
        option.value = index;
        option.textContent = optionText;
        option.dataset.backupKey = backup.key;
        // 儲存完整時間資訊在 title 屬性中，用於懸停提示
        option.title = new Date(backup.created).toLocaleString('zh-TW') + ' | ' + formatLabel;
        option.selected = selectedBackupKey === backup.key;

        backupSelectElement.appendChild(option);
      });
    }

    function selectBackupFromDropdown() {
      const backupSelectElement = document.getElementById('backupSelect');
      const selectedIndex = backupSelectElement.value;

      if (selectedIndex === '' || selectedIndex === null) {
        resetBackupSelection();
        return;
      }

      const backup = backupList[parseInt(selectedIndex)];
      if (backup) {
        resetRestoreUploadInput();
        selectBackup(backup, parseInt(selectedIndex));
      }
    }

    async function handleRestoreBackupFile(event) {
      const file = event && event.target && event.target.files ? event.target.files[0] : null;
      if (!file) {
        return;
      }

      const fileName = file.name || '';
      const requestToken = ++backupPreviewRequestToken;
      const backupSelectElement = document.getElementById('backupSelect');
      const confirmRestoreBtn = document.getElementById('confirmRestoreBtn');
      const exportBackupBtn = document.getElementById('exportBackupBtn');

      selectedBackup = null;
      if (backupSelectElement) {
        backupSelectElement.value = '';
      }
      if (confirmRestoreBtn) {
        confirmRestoreBtn.disabled = true;
        confirmRestoreBtn.title = '正在讀取上傳的備份檔案';
      }
      if (exportBackupBtn) {
        exportBackupBtn.disabled = true;
        exportBackupBtn.title = '上傳的備份檔案無需再次匯出';
      }

      if (!BACKUP_UPLOAD_FILE_REGEX.test(fileName)) {
        setRestoreUploadStatus('備份檔名格式不正確，請選擇 backup_*.(json|txt|csv|html) 檔案。', true);
        showRestorePreviewMessage('無法讀取上傳檔案：備份檔名格式不正確', 'no-backups');
        return;
      }

      if (file.size > BACKUP_UPLOAD_MAX_BYTES) {
        const maxLabel = formatBackupUploadSize(BACKUP_UPLOAD_MAX_BYTES);
        setRestoreUploadStatus('備份檔案過大，最大支援 ' + maxLabel + '。', true);
        showRestorePreviewMessage('無法讀取上傳檔案：檔案大小超過 ' + maxLabel, 'no-backups');
        return;
      }

      setRestoreUploadStatus('正在讀取上傳檔案：' + fileName + '（' + formatBackupUploadSize(file.size) + '）', false);
      showRestorePreviewMessage('正在讀取上傳的備份檔案...', 'loading-backup');

      try {
        const content = await readRestoreBackupFile(file);
        if (requestToken !== backupPreviewRequestToken) {
          return;
        }
        if (!content) {
          throw new Error('備份檔案內容為空');
        }

        const uploadedBackup = {
          key: fileName,
          created: new Date().toISOString(),
          count: 0,
          format: getBackupFormatFromFileName(fileName),
          uploaded: true,
          content
        };
        selectedBackup = uploadedBackup;
        setRestoreUploadStatus('已選擇上傳檔案：' + fileName + '（' + formatBackupUploadSize(file.size) + '）', false);
        await showBackupPreview(uploadedBackup, requestToken);
      } catch (error) {
        if (requestToken !== backupPreviewRequestToken) {
          return;
        }
        console.error('讀取上傳備份檔案失敗:', error);
        selectedBackup = null;
        if (confirmRestoreBtn) {
          confirmRestoreBtn.disabled = true;
          confirmRestoreBtn.title = '上傳檔案讀取失敗，無法恢復';
        }
        setRestoreUploadStatus('讀取上傳備份檔案失敗：' + error.message, true);
        showRestorePreviewMessage('讀取上傳備份檔案失敗: ' + error.message, 'no-backups');
      }
    }

    async function selectBackup(backup, index) {
      selectedBackup = backup;
      const requestToken = ++backupPreviewRequestToken;
      const confirmRestoreBtn = document.getElementById('confirmRestoreBtn');
      const exportBackupBtn = document.getElementById('exportBackupBtn');

      if (confirmRestoreBtn) {
        confirmRestoreBtn.disabled = true;
        confirmRestoreBtn.title = '正在載入備份預覽';
      }
      if (exportBackupBtn) {
        exportBackupBtn.disabled = true;
        exportBackupBtn.title = '正在載入備份預覽';
      }

      // 顯示備份預覽
      await showBackupPreview(backup, requestToken);
    }

    async function showBackupPreview(backup, requestToken) {
      const previewElement = document.getElementById('restorePreview');
      const previewContent = document.getElementById('backupPreviewContent');
      const confirmRestoreBtn = document.getElementById('confirmRestoreBtn');
      const exportBackupBtn = document.getElementById('exportBackupBtn');

      previewElement.style.display = 'block';
      previewContent.innerHTML = '<div class="loading-backup">正在載入備份內容...</div>';

      try {
        const isUploadedBackup = backup && backup.uploaded === true;
        const requestBody = isUploadedBackup
          ? { backupFileName: backup.key, backupContent: backup.content, preview: true }
          : { backupKey: backup.key, preview: true };
        const response = await authenticatedFetch('/api/backup/restore', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(requestBody)
        });

        if (!isActiveBackupPreviewRequest(backup, requestToken)) {
          return;
        }

        if (!response.ok) {
          const errorData = await response.json();
          if (!isActiveBackupPreviewRequest(backup, requestToken)) {
            return;
          }
          throw new Error(errorData.message || errorData.error || '取得備份內容失敗');
        }

        const responseData = await response.json();
        if (!isActiveBackupPreviewRequest(backup, requestToken)) {
          return;
        }
        const data = responseData.data || responseData; // 相容不同的回應格式

        const formatLabel = getBackupExportFormatLabel(getBackupStoredFormat({ format: data.format || backup.format }));
        const sourceLabel = isUploadedBackup ? '上傳檔案' : 'KV 備份';
        const encryptedLabel = data.encrypted ? '已加密' : '明文';
        const skippedInvalidCount = Number(data.skippedInvalidCount || 0);
        const isPartialBackup = data.partial === true || skippedInvalidCount > 0;
        const hasSecrets = Array.isArray(data.secrets) && data.secrets.length > 0;
        const isEmptyBackup = !isPartialBackup && !hasSecrets && Number(data.count || 0) === 0;
        const warningMessage =
          Array.isArray(data.warnings) && data.warnings.length > 0
            ? data.warnings[0]
            : (isPartialBackup ? '該備份不完整，無法保證資料完整性。' : '');
        const emptyBackupMessage = isEmptyBackup ? '該備份不包含可恢復的金鑰，已禁止恢復當前資料。' : '';
        const previewSummary =
          '<div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 10px; margin-bottom: 14px;">' +
            '<div style="padding: 10px 12px; border-radius: 8px; background: var(--bg-secondary);">' +
              '<div style="font-size: 12px; color: var(--text-secondary); margin-bottom: 4px;">備份格式</div>' +
              '<div style="font-weight: 600; color: var(--text-primary);">' + escapeHTML(formatLabel) + '</div>' +
            '</div>' +
            '<div style="padding: 10px 12px; border-radius: 8px; background: var(--bg-secondary);">' +
              '<div style="font-size: 12px; color: var(--text-secondary); margin-bottom: 4px;">備份條目</div>' +
              '<div style="font-weight: 600; color: var(--text-primary);">' + (data.count || 0) + ' 個</div>' +
            '</div>' +
            '<div style="padding: 10px 12px; border-radius: 8px; background: var(--bg-secondary);">' +
              '<div style="font-size: 12px; color: var(--text-secondary); margin-bottom: 4px;">儲存狀態</div>' +
              '<div style="font-weight: 600; color: var(--text-primary);">' + encryptedLabel + '</div>' +
            '</div>' +
            '<div style="padding: 10px 12px; border-radius: 8px; background: var(--bg-secondary);">' +
              '<div style="font-size: 12px; color: var(--text-secondary); margin-bottom: 4px;">恢復來源</div>' +
              '<div style="font-weight: 600; color: var(--text-primary);">' + escapeHTML(sourceLabel) + '</div>' +
            '</div>' +
          '</div>';
        const previewWarning = isPartialBackup
          ? '<div style="margin-bottom: 14px; padding: 12px 14px; border-radius: 8px; border: 1px solid #f59e0b; background: #fff7ed; color: #9a3412;">' +
              '⚠️ ' + escapeHTML(warningMessage) +
            '</div>'
          : '';
        const previewEmptyWarning = isEmptyBackup
          ? '<div style="margin-bottom: 14px; padding: 12px 14px; border-radius: 8px; border: 1px solid #f97316; background: #fff7ed; color: #9a3412;">' +
              '⚠️ ' + escapeHTML(emptyBackupMessage) +
            '</div>'
          : '';

        if (confirmRestoreBtn) {
          confirmRestoreBtn.disabled = isPartialBackup || isEmptyBackup;
          confirmRestoreBtn.title = isPartialBackup ? warningMessage : (isEmptyBackup ? emptyBackupMessage : '');
        }
        if (exportBackupBtn) {
          exportBackupBtn.disabled = isUploadedBackup || isPartialBackup;
          exportBackupBtn.title = isUploadedBackup ? '上傳的備份檔案無需再次匯出' : (isPartialBackup ? warningMessage : '');
        }

        if (hasSecrets) {
          previewContent.innerHTML =
            previewSummary +
            previewWarning +
            previewEmptyWarning +
            '<div class="backup-table-container">' +
              '<table class="backup-table">' +
                '<thead>' +
                  '<tr>' +
                    '<th>🔐 服務名稱</th>' +
                    '<th>👤 帳戶資訊</th>' +
                    '<th>🔢 類型</th>' +
                  '</tr>' +
                '</thead>' +
                '<tbody>' +
                  data.secrets.map(secret =>
                    '<tr class="backup-table-row">' +
                      '<td class="service-name">' + escapeHTML(secret.name || '') + '</td>' +
                      '<td class="account-info">' + escapeHTML(secret.account || secret.service || '無帳戶資訊') + '</td>' +
                      '<td class="secret-type">' + escapeHTML(secret.type || 'TOTP') + '</td>' +
                    '</tr>'
                  ).join('') +
                '</tbody>' +
              '</table>' +
            '</div>';
        } else {
          previewContent.innerHTML = previewSummary + previewWarning + previewEmptyWarning + '<div class="no-backups">此備份中沒有金鑰</div>';
        }
      } catch (error) {
        if (!isActiveBackupPreviewRequest(backup, requestToken)) {
          return;
        }
        console.error('載入備份預覽失敗:', error);
        if (confirmRestoreBtn) {
          confirmRestoreBtn.disabled = true;
          confirmRestoreBtn.title = '當前備份預覽載入失敗，無法恢復';
        }
        if (exportBackupBtn) {
          exportBackupBtn.disabled = true;
          exportBackupBtn.title = '當前備份預覽載入失敗，無法匯出';
        }
        previewContent.innerHTML = '<div class="no-backups">載入備份預覽失敗: ' + error.message + '</div>';
      }
    }

    async function confirmRestore() {
      if (!selectedBackup) {
        showCenterToast('❌', '請先選擇一個備份檔案');
        return;
      }

      const backupLabel = selectedBackup.key.replace('backup_', '').replace(/\\.(json|txt|csv|html)$/i, '');
      const confirmed = await showConfirmDialog({
        title: '還原備份',
        message: '確定要還原備份 "' + backupLabel + '" 嗎？\\n此操作將覆蓋當前所有金鑰，且無法撤銷。',
        confirmText: '還原',
        cancelText: '取消',
        danger: true
      });

      if (!confirmed) {
        return;
      }

      const confirmBtn = document.getElementById('confirmRestoreBtn');
      const originalText = confirmBtn.textContent;
      confirmBtn.textContent = '還原中...';
      confirmBtn.disabled = true;

      try {
        const requestBody = selectedBackup.uploaded === true
          ? { backupFileName: selectedBackup.key, backupContent: selectedBackup.content }
          : { backupKey: selectedBackup.key };
        const response = await authenticatedFetch('/api/backup/restore', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(requestBody)
        });

        if (!response.ok) {
          const errorData = await response.json();
          throw new Error(errorData.message || errorData.error || '還原失敗');
        }

        const result = await response.json();
        showCenterToast('✅', '還原成功！恢復了 ' + result.count + ' 個金鑰');

        // 關閉對話框並重新整理頁面
        hideRestoreModal();
        setTimeout(() => {
          location.reload();
        }, 1000);

      } catch (error) {
        console.error('還原失敗:', error);
        showCenterToast('❌', '還原失敗: ' + error.message);
      } finally {
        confirmBtn.textContent = originalText;
        confirmBtn.disabled = false;
      }
    }

    // 顯示備份匯出格式選擇對話框
    function exportSelectedBackup() {
      if (!selectedBackup) {
        showCenterToast('❌', '請先選擇一個備份檔案');
        return;
      }
      if (selectedBackup.uploaded === true) {
        showCenterToast('ℹ️', '上傳的備份檔案無需再次匯出');
        return;
      }

      // 顯示格式選擇對話框
      showBackupExportFormatModal();
    }

    function showBackupExportFormatModal() {
      showModal('backupExportFormatModal', () => {
        syncBackupDefaultExportButton();
      });
    }

    function hideBackupExportFormatModal() {
      hideModal('backupExportFormatModal');
    }

    async function exportSelectedBackupUsingDefaultFormat() {
      const format = await getServerDefaultExportFormat({ forceRefresh: true });
      await selectBackupExportFormat(format);
    }

    // 選擇備份匯出格式並執行匯出
    async function selectBackupExportFormat(format) {
      backupExportFormat = format;
      hideBackupExportFormatModal();

      await executeBackupExport(format);
    }

    async function executeBackupExport(format) {
      if (!selectedBackup) {
        showCenterToast('❌', '請先選擇一個備份檔案');
        return;
      }

      try {
        showCenterToast('ℹ️', '正在匯出備份檔案...');

        const exportUrl = '/api/backup/export/' + selectedBackup.key + '?format=' + format;
        const response = await authenticatedFetch(exportUrl);

        if (!response.ok) {
          const errorData = await response.json();
          throw new Error(errorData.error || '匯出失敗');
        }

        const contentDisposition = response.headers.get('Content-Disposition');
        let filename = selectedBackup.key;
        if (contentDisposition) {
          const filenameMatch = contentDisposition.match(/filename="(.+)"/);
          if (filenameMatch) {
            filename = filenameMatch[1];
          }
        }

        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);

        const formatNames = {
          'txt': 'OTPAuth 文本',
          'json': 'JSON 資料',
          'csv': 'CSV 表格',
          'html': 'HTML'
        };
        const formatName = formatNames[format] || format.toUpperCase();
        showCenterToast('✅', '備份檔案已匯出為 ' + formatName + ' 格式！');
      } catch (error) {
        console.error('匯出備份失敗:', error);
        showCenterToast('❌', '匯出失敗: ' + error.message);
      }
    }
`;
}
