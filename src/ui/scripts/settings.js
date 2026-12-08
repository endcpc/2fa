/**
 * Settings Module - 設定模組
 * 提供設定彈窗的標籤切換、修改密碼、偏好設定等功能
 */

/**
 * 取得設定模組程式碼
 * @returns {string} Settings JavaScript 程式碼
 */
export function getSettingsCode() {
	return `
    // ========== 設定模組 ==========

    // 當前啟用的設定標籤
    let activeSettingsTab = 'security';
    let preferencesLoadRequestId = 0;
    let defaultExportFormatChangeVersion = 0;
    let defaultExportFormatSaveRequestId = 0;

    /**
     * 切換設定標籤
     * @param {string} tabName - 標籤名稱
     */
    function switchSettingsTab(tabName) {
      activeSettingsTab = tabName;

      // 更新標籤按鈕狀態
      document.querySelectorAll('.settings-tab').forEach(tab => {
        tab.classList.toggle('active', tab.dataset.tab === tabName);
      });

      // 更新內容面板
      document.querySelectorAll('.settings-panel').forEach(panel => {
        panel.classList.toggle('active', panel.dataset.panel === tabName);
      });

      // 同步設定標籤頁開啟時載入設定
      if (tabName === 'sync') {
        loadSyncStatus();
      }

      // 偏好設定標籤頁開啟時載入當前值
      if (tabName === 'preferences') {
        loadPreferences();
        if (typeof updateSettingsPwaInstallButton === 'function') {
          updateSettingsPwaInstallButton();
        }
      }
    }

    /**
     * 載入同步設定狀態（WebDAV 和 S3）
     */
    async function loadSyncStatus() {
      // 載入 WebDAV 狀態
      try {
        const webdavResp = await authenticatedFetch('/api/webdav/config');
        const webdavData = await webdavResp.json();
        const webdavStatusEl = document.getElementById('settingsWebdavStatus');
        if (webdavStatusEl) {
          if (webdavData.count > 0) {
            webdavStatusEl.textContent = '已設定 ' + webdavData.count + ' 個目標';
            webdavStatusEl.className = 'sync-status configured';
          } else {
            webdavStatusEl.textContent = '未設定';
            webdavStatusEl.className = 'sync-status not-configured';
          }
        }
      } catch {
        const webdavStatusEl = document.getElementById('settingsWebdavStatus');
        if (webdavStatusEl) {
          webdavStatusEl.textContent = '載入失敗';
          webdavStatusEl.className = 'sync-status not-configured';
        }
      }

      // 載入 S3 狀態
      try {
        const s3Resp = await authenticatedFetch('/api/s3/config');
        const s3Data = await s3Resp.json();
        const s3StatusEl = document.getElementById('settingsS3Status');
        if (s3StatusEl) {
          if (s3Data.count > 0) {
            s3StatusEl.textContent = '已設定 ' + s3Data.count + ' 個目標';
            s3StatusEl.className = 'sync-status configured';
          } else {
            s3StatusEl.textContent = '未設定';
            s3StatusEl.className = 'sync-status not-configured';
          }
        }
      } catch {
        const s3StatusEl = document.getElementById('settingsS3Status');
        if (s3StatusEl) {
          s3StatusEl.textContent = '載入失敗';
          s3StatusEl.className = 'sync-status not-configured';
        }
      }

      // 載入 OneDrive 狀態
      try {
        const oneDriveResp = await authenticatedFetch('/api/onedrive/config');
        const oneDriveData = await oneDriveResp.json();
        const oneDriveStatusEl = document.getElementById('settingsOneDriveStatus');
        if (oneDriveStatusEl) {
          if (oneDriveData.count > 0) {
            oneDriveStatusEl.textContent = '已設定' + oneDriveData.count + ' 個目標';
            oneDriveStatusEl.className = 'sync-status configured';
          } else {
            oneDriveStatusEl.textContent = '未設定';
            oneDriveStatusEl.className = 'sync-status not-configured';
          }
        }
      } catch {
        const oneDriveStatusEl = document.getElementById('settingsOneDriveStatus');
        if (oneDriveStatusEl) {
          oneDriveStatusEl.textContent = '載入失敗';
          oneDriveStatusEl.className = 'sync-status not-configured';
        }
      }

      // 載入 Google Drive 狀態
      try {
        const googleDriveResp = await authenticatedFetch('/api/gdrive/config');
        const googleDriveData = await googleDriveResp.json();
        const googleDriveStatusEl = document.getElementById('settingsGoogleDriveStatus');
        if (googleDriveStatusEl) {
          if (googleDriveData.count > 0) {
            googleDriveStatusEl.textContent = '已設定' + googleDriveData.count + ' 個目標';
            googleDriveStatusEl.className = 'sync-status configured';
          } else {
            googleDriveStatusEl.textContent = '未設定';
            googleDriveStatusEl.className = 'sync-status not-configured';
          }
        }
      } catch {
        const googleDriveStatusEl = document.getElementById('settingsGoogleDriveStatus');
        if (googleDriveStatusEl) {
          googleDriveStatusEl.textContent = '載入失敗';
          googleDriveStatusEl.className = 'sync-status not-configured';
        }
      }
    }

    /**
     * 從設定彈窗開啟 WebDAV 設定
     */
    function openWebdavFromSettings() {
      hideSettingsModal();
      // 延遲開啟以避免兩個對話框重疊
      setTimeout(() => {
        showWebdavModal(() => showSettingsModal());
      }, 350);
    }

    /**
     * 從設定彈窗開啟 S3 設定
     */
    function openS3FromSettings() {
      hideSettingsModal();
      setTimeout(() => {
        showS3Modal(() => showSettingsModal());
      }, 350);
    }

    /**
     * 從設定彈窗開啟 OneDrive 設定
     */
    function openOneDriveFromSettings() {
      hideSettingsModal();
      setTimeout(() => {
        showOneDriveModal(() => showSettingsModal());
      }, 350);
    }

    /**
     * 從設定彈窗開啟 Google Drive 設定
     */
    function openGoogleDriveFromSettings() {
      hideSettingsModal();
      setTimeout(() => {
        showGoogleDriveModal(() => showSettingsModal());
      }, 350);
    }

    /**
     * 修改密碼
     */
    async function changePassword() {
      const currentPassword = document.getElementById('settingsCurrentPassword').value;
      const newPassword = document.getElementById('settingsNewPassword').value;
      const confirmPassword = document.getElementById('settingsConfirmPassword').value;
      const resultEl = document.getElementById('changePasswordResult');

      // 前端驗證
      if (!currentPassword || !newPassword || !confirmPassword) {
        resultEl.textContent = '請填寫所有密碼欄位';
        resultEl.className = 'change-password-result error';
        resultEl.style.display = 'block';
        return;
      }

      if (newPassword !== confirmPassword) {
        resultEl.textContent = '兩次輸入的新密碼不一致';
        resultEl.className = 'change-password-result error';
        resultEl.style.display = 'block';
        return;
      }

      if (newPassword.length < 8) {
        resultEl.textContent = '新密碼長度至少為 8 位';
        resultEl.className = 'change-password-result error';
        resultEl.style.display = 'block';
        return;
      }

      const btn = document.getElementById('changePasswordBtn');
      const originalText = btn.textContent;
      btn.textContent = '修改中...';
      btn.disabled = true;
      resultEl.style.display = 'none';

      try {
        const response = await authenticatedFetch('/api/change-password', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
        });

        const data = await response.json();

        if (response.ok && data.success) {
          resultEl.textContent = data.message || '密碼修改成功，請重新登入';
          resultEl.className = 'change-password-result success';
          resultEl.style.display = 'block';

          // 清空表單
          document.getElementById('settingsCurrentPassword').value = '';
          document.getElementById('settingsNewPassword').value = '';
          document.getElementById('settingsConfirmPassword').value = '';

          // 延遲後退出登入
          setTimeout(() => {
            logout();
          }, 2000);
        } else {
          resultEl.textContent = data.message || '修改密碼失敗';
          resultEl.className = 'change-password-result error';
          resultEl.style.display = 'block';
        }
      } catch (error) {
        resultEl.textContent = '網路錯誤，請稍後重試';
        resultEl.className = 'change-password-result error';
        resultEl.style.display = 'block';
      } finally {
        btn.textContent = originalText;
        btn.disabled = false;
      }
    }

    /**
     * 載入偏好設定
     */
    async function loadPreferences() {
      // 主題模式
      const requestId = ++preferencesLoadRequestId;
      const formatVersionAtStart = defaultExportFormatChangeVersion;

      const currentTheme = localStorage.getItem('theme') || 'auto';
      const themeRadios = document.querySelectorAll('input[name="settingsTheme"]');
      themeRadios.forEach(radio => {
        radio.checked = radio.value === currentTheme;
      });

      const formatSelect = document.getElementById('settingsDefaultExportFormat');
      const localDefaultFormat = localStorage.getItem('defaultExportFormat') || 'json';
      if (formatSelect) {
        formatSelect.value = localDefaultFormat;
      }

      // 匯出偏好格式、登入有效期和備份保留數量（從伺服器讀取）
      try {
        const resp = await authenticatedFetch('/api/settings');
        if (resp.ok) {
          const data = await resp.json();
          if (requestId !== preferencesLoadRequestId) {
            return;
          }

          if (formatSelect && data.defaultExportFormat && defaultExportFormatChangeVersion === formatVersionAtStart) {
            formatSelect.value = data.defaultExportFormat;
            localStorage.setItem('defaultExportFormat', data.defaultExportFormat);
          }
          const jwtInput = document.getElementById('settingsJwtExpiryDays');
          if (jwtInput && data.jwtExpiryDays) {
            jwtInput.value = data.jwtExpiryDays;
          }
          const backupsInput = document.getElementById('settingsMaxBackups');
          if (backupsInput && typeof data.maxBackups === 'number') {
            backupsInput.value = data.maxBackups;
          }
        }
      } catch {
        // 載入失敗靜默處理
      }
    }

    /**
     * 應用主題設定
     * @param {string} theme - 主題名稱
     */
    function applyThemeFromSettings(theme) {
      localStorage.setItem('theme', theme);
      applyTheme(theme, true);
    }

    /**
     * 儲存匯出偏好格式
     */
    async function saveDefaultExportFormat() {
      const formatSelect = document.getElementById('settingsDefaultExportFormat');
      if (!formatSelect) return;
      const selectedFormat = formatSelect.value;
      const requestId = ++defaultExportFormatSaveRequestId;
      defaultExportFormatChangeVersion += 1;

      try {
        const resp = await authenticatedFetch('/api/settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ defaultExportFormat: selectedFormat }),
        });
        const data = await resp.json();
        if (requestId !== defaultExportFormatSaveRequestId) {
          return;
        }

        if (resp.ok && data.success) {
          const savedFormat = (data.settings && data.settings.defaultExportFormat) || selectedFormat;
          formatSelect.value = savedFormat;
          localStorage.setItem('defaultExportFormat', savedFormat);
          showCenterToast('✅', '偏好格式已儲存，批次匯出和備份匯出會優先使用該格式');
        } else {
          showCenterToast('❌', data.message || '儲存偏好格式失敗');
        }
      } catch {
        if (requestId !== defaultExportFormatSaveRequestId) {
          return;
        }
        showCenterToast('❌', '網路錯誤，請稍後重試');
      }
    }

    /**
     * 儲存登入有效期設定
     */
    async function saveJwtExpiryDays() {
      const input = document.getElementById('settingsJwtExpiryDays');
      const resultEl = document.getElementById('settingsJwtExpiryResult');
      if (!input) return;

      const days = parseInt(input.value, 10);
      if (isNaN(days) || days < 1 || days > 365) {
        resultEl.textContent = '請輸入 1~365 之間的整數';
        resultEl.className = 'settings-result error';
        resultEl.style.display = 'block';
        return;
      }

      try {
        const resp = await authenticatedFetch('/api/settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ jwtExpiryDays: days }),
        });
        const data = await resp.json();
        if (resp.ok && data.success) {
          resultEl.textContent = '已儲存，下次登入生效';
          resultEl.className = 'settings-result success';
        } else {
          resultEl.textContent = data.message || '儲存失敗';
          resultEl.className = 'settings-result error';
        }
      } catch {
        resultEl.textContent = '網路錯誤，請稍後重試';
        resultEl.className = 'settings-result error';
      }
      resultEl.style.display = 'block';
    }

    /**
     * 儲存備份保留數量設定
     */
    async function saveMaxBackups() {
      const input = document.getElementById('settingsMaxBackups');
      const resultEl = document.getElementById('settingsMaxBackupsResult');
      if (!input) return;

      const num = parseInt(input.value, 10);
      if (isNaN(num) || num < 0 || num > 1000) {
        resultEl.textContent = '請輸入 0~1000 之間的整數';
        resultEl.className = 'settings-result error';
        resultEl.style.display = 'block';
        return;
      }

      try {
        const resp = await authenticatedFetch('/api/settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ maxBackups: num }),
        });
        const data = await resp.json();
        if (resp.ok && data.success) {
          resultEl.textContent = num === 0 ? '已儲存，備份不限數量' : '已儲存，保留最新 ' + num + ' 條備份';
          resultEl.className = 'settings-result success';
        } else {
          resultEl.textContent = data.message || '儲存失敗';
          resultEl.className = 'settings-result error';
        }
      } catch {
        resultEl.textContent = '網路錯誤，請稍後重試';
        resultEl.className = 'settings-result error';
      }
      resultEl.style.display = 'block';
    }
  `;
}
