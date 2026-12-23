/**
 * 匯出模組 - UI 互動
 * 包含模態框顯示/隱藏等 UI 相關功能
 */

/**
 * 取得匯出 UI 程式碼
 * @returns {string} JavaScript 程式碼
 */
export function getExportUICode() {
	return `
    // ========== 匯出 UI 模組 ==========

    // 匯出所有金鑰 - 顯示格式選擇
    function exportAllSecrets() {
      if (secrets.length === 0) {
        showCenterToast('❌', t('transferNoExport'));
        return;
      }
      showExportFormatModal();
    }

    // 顯示匯出格式選擇模態框
    function showExportFormatModal() {
      showModal('exportFormatModal', () => {
        const exportCount = document.getElementById('exportCount');
        exportCount.textContent = secrets.length;
        const encryptToggle = document.getElementById('exportEncryptToggle');
        if (encryptToggle) encryptToggle.checked = false;
        if (typeof syncExportSecurityNote === 'function') syncExportSecurityNote();
      });
    }

    // 隱藏匯出格式選擇模態框
    function hideExportFormatModal() {
      hideModal('exportFormatModal');
    }

    // 顯示二級格式選擇模態框
    let currentSubFormatId = null;
    function showSubFormatModal(multiFormatId, refreshOnly = false) {
      currentSubFormatId = multiFormatId;
      const config = getSubFormatConfigs()[multiFormatId];
      if (!config) {
        console.error('未找到格式配置:', multiFormatId);
        return;
      }

      const modal = document.getElementById('subFormatModal');
      const title = document.getElementById('subFormatTitle');
      const optionsContainer = document.getElementById('subFormatOptions') || document.getElementById('subFormatList');

      title.textContent = config.title;
      optionsContainer.innerHTML = '';

      config.options.forEach(opt => {
        const optionDiv = document.createElement('button');
        optionDiv.type = 'button';
        optionDiv.className = 'format-option';
        optionDiv.onclick = () => selectSubFormat(opt.id);
        optionDiv.innerHTML =
          '<div class="format-icon">' + opt.icon + '</div>' +
          '<div class="format-info">' +
          '  <div class="format-name">' + opt.name + ' <span class="format-ext">' + opt.ext + '</span></div>' +
          '  <div class="format-desc">' + opt.desc + '</div>' +
          '  <div class="format-compat">' + escapeHTML(t('transferCompat')) + opt.compat + '</div>' +
          '</div>';
        optionsContainer.appendChild(optionDiv);
      });

      if (!refreshOnly) showModal('subFormatModal');
    }

    function refreshExportTranslations() {
      if (typeof syncExportSecurityNote === 'function') syncExportSecurityNote();
      if (currentSubFormatId && document.getElementById('subFormatModal')?.classList.contains('show')) {
        showSubFormatModal(currentSubFormatId, true);
      }
    }

    // 隱藏二級格式選擇模態框
    function hideSubFormatModal() {
      hideModal('subFormatModal');
    }

    // 選擇二級格式
    function selectSubFormat(formatId) {
      hideSubFormatModal();
      hideExportFormatModal();
      selectExportFormat(formatId);
    }

    // 顯示 FreeOTP 匯出模態框
    function showFreeOTPExportModal() {
      showModal('freeotpExportModal', () => {
        const passwordInput = document.getElementById('freeotpExportPassword');
        if (passwordInput) {
          passwordInput.value = '';
          passwordInput.focus();
        }
      });
    }

    // 隱藏 FreeOTP 匯出模態框
    function hideFreeOTPExportModal() {
      hideModal('freeotpExportModal');
    }

    // 顯示 TOTP Authenticator 匯出模態框
    function showTOTPAuthExportModal() {
      showModal('totpAuthExportModal', () => {
        const passwordInput = document.getElementById('totpAuthExportPassword');
        if (passwordInput) {
          passwordInput.value = '';
          passwordInput.focus();
        }
      });
    }

    // 隱藏 TOTP Authenticator 匯出模態框
    function hideTOTPAuthExportModal() {
      hideModal('totpAuthExportModal');
    }

    // 顯示匯出成功提示
    function showExportSuccess(count, format) {
      showCenterToast('✅', t('transferExported', { count, format }));
    }
`;
}
