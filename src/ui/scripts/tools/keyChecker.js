/**
 * 金鑰檢查器工具模組
 */

/**
 * 取得金鑰檢查器工具程式碼
 * @returns {string} 金鑰檢查器工具 JavaScript 程式碼
 */
export function getKeyCheckerToolCode() {
	return `
    // ==================== 金鑰檢查器 ====================

    let _lastCheckedSecret = null;

    function showKeyCheckModal() {
      showModal('keyCheckModal', () => {
        _lastCheckedSecret = null;
        document.getElementById('keyCheckInput').value = '';
        document.getElementById('keyCheckResult').style.display = 'none';
      });
    }

    function hideKeyCheckModal() {
      hideModal('keyCheckModal');
    }

    function checkSecret() {
      const secret = document.getElementById('keyCheckInput').value.trim().toUpperCase();
      if (!secret) {
        showCenterToast('❌', t('toolKeyCheckInput'));
        return;
      }

      _lastCheckedSecret = secret;
      const result = validateSecretFormat(secret);
      displayCheckResult(result);
    }

    function validateSecretFormat(secret) {
      const result = {
        isValid: false,
        length: secret.length,
        lengthValid: false,
        charsetValid: false,
        paddingValid: false,
        suggestions: []
      };

      // 檢查長度
      result.lengthValid = secret.length >= 8;
      if (!result.lengthValid) {
        result.suggestions.push(t('toolKeyMinLength'));
      }

      // 檢查字元集
      const base32Regex = /^[A-Z2-7]+=*$/;
      result.charsetValid = base32Regex.test(secret);
      if (!result.charsetValid) {
        result.suggestions.push(t('toolKeyCharsetHint'));
      }

      // 檢查填充
      const withoutPadding = secret.replace(/=+$/, '');
      const paddingLength = secret.length - withoutPadding.length;
      result.paddingValid = paddingLength === 0 || paddingLength <= 6;
      if (!result.paddingValid) {
        result.suggestions.push(t('toolKeyPaddingHint'));
      }

      // 檢查長度是否為8的倍數（考慮填充）
      const totalLength = withoutPadding.length + paddingLength;
      if (totalLength % 8 !== 0) {
        result.suggestions.push(t('toolKeyLengthHint'));
      }

      // 整體有效性
      result.isValid = result.lengthValid && result.charsetValid && result.paddingValid;

      return result;
    }

    function displayCheckResult(result) {
      const resultDiv = document.getElementById('checkResultContent');
      const resultSection = document.getElementById('keyCheckResult');

      let html = '<div style="display: flex; align-items: center; margin-bottom: 15px;">' +
        '<span style="font-size: var(--dialog-section-size); margin-right: 10px;">' + dialogIcon(result.isValid ? 'check' : 'error') + '</span>' +
        '<span style="font-size: var(--dialog-section-size); font-weight: 600; color: ' + (result.isValid ? 'var(--dialog-success)' : 'var(--dialog-danger)') + ';">' + (result.isValid ? t('toolKeyValid') : t('toolKeyInvalid')) + '</span>' +
        '</div>' +
        '<div style="margin-bottom: 15px;">' +
        '<div style="display: flex; justify-content: space-between; margin-bottom: 8px;">' +
        '<span style="font-weight: 600;">' + t('toolKeyLengthLabel') + '</span>' +
        '<span style="color: ' + (result.lengthValid ? 'var(--dialog-success)' : 'var(--dialog-danger)') + ';">' + t('toolKeyLengthValue', { count: result.length, status: t(result.lengthValid ? 'toolKeyLengthPass' : 'toolKeyLengthFail') }) + '</span>' +
        '</div>' +
        '<div style="display: flex; justify-content: space-between; margin-bottom: 8px;">' +
        '<span style="font-weight: 600;">' + t('toolKeyCharsetLabel') + '</span>' +
        '<span style="color: ' + (result.charsetValid ? 'var(--dialog-success)' : 'var(--dialog-danger)') + ';">' + (result.charsetValid ? t('toolKeyCharsetPass') : t('toolKeyCharsetFail')) + '</span>' +
        '</div>' +
        '<div style="display: flex; justify-content: space-between;">' +
        '<span style="font-weight: 600;">' + t('toolKeyPaddingLabel') + '</span>' +
        '<span style="color: ' + (result.paddingValid ? 'var(--dialog-success)' : 'var(--dialog-danger)') + ';">' + (result.paddingValid ? t('toolKeyPaddingPass') : t('toolKeyPaddingFail')) + '</span>' +
        '</div>' +
        '</div>';

      if (!result.isValid && result.suggestions.length > 0) {
        html += '<div class="dialog-key-warning">' +
          '<div style="font-weight: 600; margin-bottom: 8px; color: var(--dialog-warning);">' + t('toolKeySuggestions') + '</div>' +
          '<div style="font-size: var(--dialog-caption-size); color: var(--dialog-warning);">' +
          result.suggestions.map(suggestion => '• ' + suggestion).join('<br>') +
          '</div>' +
          '</div>';
      }

      resultDiv.innerHTML = html;
      resultSection.style.display = 'block';
    }


`;
}
