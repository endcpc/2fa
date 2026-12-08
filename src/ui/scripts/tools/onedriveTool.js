/**
 * OneDrive sync tool UI module.
 */

export function getOneDriveToolCode() {
	return `
    // ==================== OneDrive 同步工具 ====================

    let _oneDriveOnClose = null;
    let _oneDriveOAuthListenerReady = false;
    let _oneDriveExpectedCallbackOrigin = null;

    function showOneDriveModal(onClose) {
      _oneDriveOnClose = typeof onClose === 'function' ? onClose : null;
      _ensureOneDriveOAuthListener();
      showModal('oneDriveModal', () => {
        loadOneDriveDestinations();
      });
    }

    function hideOneDriveModal() {
      const onClose = _oneDriveOnClose;
      _oneDriveOnClose = null;
      hideModal('oneDriveModal', onClose);
    }

    function _ensureOneDriveOAuthListener() {
      if (_oneDriveOAuthListenerReady) return;
      _oneDriveOAuthListenerReady = true;

      window.addEventListener('message', function(event) {
        const allowedOrigins = [window.location.origin];
        if (_oneDriveExpectedCallbackOrigin) {
          allowedOrigins.push(_oneDriveExpectedCallbackOrigin);
        }
        if (!allowedOrigins.includes(event.origin)) return;
        const data = event.data || {};
        if (data.type !== 'cloudBackupAuthComplete' || data.provider !== 'onedrive') return;

        _oneDriveExpectedCallbackOrigin = null;
        loadOneDriveDestinations();
        const icon = data.severity === 'warning' ? '⚠️' : (data.success ? '✅' : '❌');
        showCenterToast(icon, data.message || (data.success ? 'OneDrive 授權成功' : 'OneDrive 授權失敗'));
      });
    }

    function _escapeOneDriveHtml(str) {
      const div = document.createElement('div');
      div.textContent = str;
      return div.innerHTML;
    }

    async function loadOneDriveDestinations() {
      const listEl = document.getElementById('oneDriveDestinationList');
      const addBtn = document.getElementById('oneDriveAddBtn');
      const warningEl = document.getElementById('oneDriveOauthWarning');

      try {
        const response = await authenticatedFetch('/api/onedrive/config');
        const data = await response.json();

        if (warningEl) {
          if (data.oauthConfigured) {
            warningEl.style.display = 'none';
          } else {
            warningEl.style.display = 'block';
            warningEl.textContent = '服務端未設定 OneDrive OAuth 憑據。當前仍可新增、檢視和編輯目標，但暫時無法完成授權或啟用同步。';
          }
        }

        if (data.destinations && data.destinations.length > 0) {
          listEl.innerHTML = data.destinations.map(dest => _renderOneDriveCard(dest)).join('');
        } else {
          listEl.innerHTML = '<div style="text-align: center; padding: 20px; color: var(--text-tertiary); font-size: 13px;">暫無 OneDrive 目標，點選下方按鈕新增</div>';
        }

        const canAdd = data.count < data.maxAllowed;
        addBtn.dataset.canAdd = canAdd ? 'true' : 'false';
        addBtn.style.display = canAdd ? 'block' : 'none';
        hideOneDriveForm();
      } catch (error) {
        console.error('載入 OneDrive 設定失敗:', error);
        listEl.innerHTML = '<div style="text-align: center; padding: 20px; color: var(--danger-color); font-size: 13px;">載入失敗，請稍後重試</div>';
      }
    }

    function _renderOneDriveCard(dest) {
      let statusDot = 'dest-status-dot-gray';
      let statusText = '未授權';

      if (dest.status.lastError) {
        statusDot = 'dest-status-dot-red';
        statusText = '失敗: ' + dest.status.lastError.error;
      } else if (dest.status.lastSuccess) {
        statusDot = 'dest-status-dot-green';
        statusText = new Date(dest.status.lastSuccess.timestamp).toLocaleString();
      } else if (dest.authorized) {
        statusText = '已授權，等待首次推送';
      }

      const enabledClass = dest.enabled ? '' : 'dest-card-disabled';
      const accountText = dest.account && (dest.account.email || dest.account.displayName)
        ? ((dest.account.displayName || 'OneDrive 帳戶') + (dest.account.email ? ' · ' + dest.account.email : ''))
        : '未授權';

      return '<div class="dest-card ' + enabledClass + '" data-id="' + dest.id + '">'
        + '<div class="dest-card-header">'
        + '<div class="dest-card-info">'
        + '<span class="dest-card-name">' + _escapeOneDriveHtml(dest.name) + '</span>'
        + '<span class="dest-card-url">' + _escapeOneDriveHtml(accountText) + '</span>'
        + '<span class="dest-card-url">應用目錄: ' + _escapeOneDriveHtml(dest.config.folderPath || '/2FA-Backups') + '</span>'
        + '</div>'
        + '<label class="dest-toggle" onclick="event.stopPropagation()">'
        + '<input type="checkbox" ' + (dest.enabled ? 'checked' : '') + ' ' + (!dest.authorized ? 'disabled ' : '') + 'onchange="toggleOneDriveDest(\\'' + dest.id + '\\', this.checked)" />'
        + '<span class="dest-toggle-slider"></span>'
        + '</label>'
        + '</div>'
        + '<div class="dest-card-status">'
        + '<span class="dest-status-dot ' + statusDot + '"></span>'
        + '<span class="dest-status-text">' + _escapeOneDriveHtml(statusText) + '</span>'
        + '</div>'
        + '<div class="dest-card-actions">'
        + '<button class="btn btn-sm btn-info" onclick="event.stopPropagation(); authorizeOneDriveDest(\\'' + dest.id + '\\')" style="font-size: 12px; padding: 4px 12px;">' + (dest.authorized ? '重新授權' : '授權') + '</button>'
        + '<button class="btn btn-sm" onclick="event.stopPropagation(); editOneDriveDest(\\'' + dest.id + '\\')" style="font-size: 12px; padding: 4px 12px;">編輯</button>'
        + '<button class="btn btn-sm btn-danger-outline" onclick="event.stopPropagation(); deleteOneDriveDest(\\'' + dest.id + '\\', \\'' + _escapeOneDriveHtml(dest.name).replace(/'/g, "\\\\'") + '\\')" style="font-size: 12px; padding: 4px 12px;">刪除</button>'
        + '</div>'
        + '</div>';
    }

    function showOneDriveForm(id) {
      const formArea = document.getElementById('oneDriveFormArea');
      const addBtn = document.getElementById('oneDriveAddBtn');
      formArea.style.display = 'block';
      addBtn.style.display = 'none';

      if (!id) {
        document.getElementById('oneDriveEditId').value = '';
        document.getElementById('oneDriveName').value = '';
        document.getElementById('oneDriveFolderPath').value = '/2FA-Backups';
      }
    }

    function hideOneDriveForm() {
      document.getElementById('oneDriveFormArea').style.display = 'none';
      const addBtn = document.getElementById('oneDriveAddBtn');
      if (addBtn && addBtn.dataset.canAdd !== 'false') {
        addBtn.style.display = 'block';
      }
    }

    async function editOneDriveDest(id) {
      try {
        const response = await authenticatedFetch('/api/onedrive/config');
        const data = await response.json();
        const dest = data.destinations.find(d => d.id === id);
        if (!dest) return;

        document.getElementById('oneDriveEditId').value = dest.id;
        document.getElementById('oneDriveName').value = dest.name;
        document.getElementById('oneDriveFolderPath').value = dest.config.folderPath || '/2FA-Backups';
        showOneDriveForm(id);
      } catch (error) {
        showCenterToast('❌', '載入 OneDrive 設定失敗: ' + error.message);
      }
    }

    async function _upsertOneDriveConfig() {
      const id = document.getElementById('oneDriveEditId').value;
      const name = document.getElementById('oneDriveName').value.trim();
      const folderPath = document.getElementById('oneDriveFolderPath').value.trim() || '/2FA-Backups';

      if (!name) {
        showCenterToast('⚠️', '請填寫目標名稱');
        return null;
      }

      const body = { name, folderPath };
      if (id) body.id = id;

      const response = await authenticatedFetch('/api/onedrive/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });

      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.message || '儲存失敗');
      }

      if (data.warning) {
        showCenterToast('⚠️', data.warning);
      }

      return data;
    }

    async function saveOneDriveConfig() {
      const saveBtn = document.getElementById('oneDriveSaveBtn');
      const originalText = saveBtn.textContent;
      saveBtn.textContent = '儲存中...';
      saveBtn.disabled = true;

      try {
        const data = await _upsertOneDriveConfig();
        if (!data) return;

        showCenterToast('✅', 'OneDrive 設定已儲存');
        loadOneDriveDestinations();
      } catch (error) {
        showCenterToast('❌', '儲存失敗: ' + error.message);
      } finally {
        saveBtn.textContent = originalText;
        saveBtn.disabled = false;
      }
    }

    async function authorizeOneDriveDest(id) {
      let targetId = id;
      const authBtn = document.getElementById('oneDriveAuthorizeBtn');
      const hadFormButton = !!authBtn;
      const originalText = hadFormButton ? authBtn.textContent : '';

      if (hadFormButton) {
        authBtn.textContent = '準備授權...';
        authBtn.disabled = true;
      }

      try {
        if (!targetId) {
          const saved = await _upsertOneDriveConfig();
          if (!saved) return;
          targetId = saved.id;
        }

        const popup = window.open('about:blank', 'onedrive-oauth', 'width=560,height=720');

        const response = await authenticatedFetch('/api/onedrive/oauth/start', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: targetId })
        });
        const data = await response.json();

        if (!response.ok || !data.success || !data.authorizeUrl) {
          if (popup && !popup.closed) popup.close();
          throw new Error(data.message || '啟動授權失敗');
        }

        _oneDriveExpectedCallbackOrigin = _resolveOneDriveCallbackOrigin(data.callbackOrigin);

        if (popup) {
          popup.location.href = data.authorizeUrl;
        } else {
          window.location.href = data.authorizeUrl;
        }

        showCenterToast('ℹ️', '請在彈出視窗中完成 OneDrive 授權');
        loadOneDriveDestinations();
      } catch (error) {
        _oneDriveExpectedCallbackOrigin = null;
        showCenterToast('❌', '授權失敗: ' + error.message);
      } finally {
        if (hadFormButton) {
          authBtn.textContent = originalText;
          authBtn.disabled = false;
        }
      }
    }

    function _resolveOneDriveCallbackOrigin(callbackOrigin) {
      if (!callbackOrigin) return window.location.origin;
      try {
        return new URL(callbackOrigin).origin;
      } catch {
        return window.location.origin;
      }
    }

    async function deleteOneDriveDest(id, name) {
      const confirmed = await showConfirmDialog({
        title: '刪除 OneDrive 目標',
        message: '確定要刪除 OneDrive 目標"' + name + '"嗎？\\n刪除後該目標將不再接收備份推送。',
        confirmText: '刪除',
        cancelText: '取消',
        danger: true
      });
      if (!confirmed) {
        return;
      }

      try {
        const response = await authenticatedFetch('/api/onedrive/config?id=' + encodeURIComponent(id), {
          method: 'DELETE'
        });
        const data = await response.json();

        if (data.success) {
          showCenterToast('✅', 'OneDrive 目標已刪除');
          loadOneDriveDestinations();
        } else {
          showCenterToast('❌', data.message || '刪除失敗');
        }
      } catch (error) {
        showCenterToast('❌', '刪除失敗: ' + error.message);
      }
    }

    async function toggleOneDriveDest(id, enabled) {
      try {
        const response = await authenticatedFetch('/api/onedrive/toggle', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id, enabled })
        });
        const data = await response.json();

        if (data.success) {
          showCenterToast('✅', data.message);
        } else {
          showCenterToast('❌', data.message || '操作失敗');
        }
        loadOneDriveDestinations();
      } catch (error) {
        showCenterToast('❌', '操作失敗: ' + error.message);
        loadOneDriveDestinations();
      }
    }
`;
}
