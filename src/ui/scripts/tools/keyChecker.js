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

    function showKeyCheckModal() {
      showModal('keyCheckModal', () => {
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
        showCenterToast('❌', '請輸入要檢查的金鑰');
        return;
      }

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
        result.suggestions.push('金鑰長度至少需要8個字元');
      }

      // 檢查字元集
      const base32Regex = /^[A-Z2-7]+=*$/;
      result.charsetValid = base32Regex.test(secret);
      if (!result.charsetValid) {
        result.suggestions.push('只能包含A-Z和2-7的字元');
      }

      // 檢查填充
      const withoutPadding = secret.replace(/=+$/, '');
      const paddingLength = secret.length - withoutPadding.length;
      result.paddingValid = paddingLength === 0 || paddingLength <= 6;
      if (!result.paddingValid) {
        result.suggestions.push('填充字元(=)不能超過6個');
      }

      // 檢查長度是否為8的倍數（考慮填充）
      const totalLength = withoutPadding.length + paddingLength;
      if (totalLength % 8 !== 0) {
        result.suggestions.push('填充後的總長度必須是8的倍數');
      }

      // 整體有效性
      result.isValid = result.lengthValid && result.charsetValid && result.paddingValid;

      return result;
    }

    function displayCheckResult(result) {
      const resultDiv = document.getElementById('checkResultContent');
      const resultSection = document.getElementById('keyCheckResult');

      let html = '<div style="display: flex; align-items: center; margin-bottom: 15px;">' +
        '<span style="font-size: 24px; margin-right: 10px;">' + (result.isValid ? '✅' : '❌') + '</span>' +
        '<span style="font-size: 18px; font-weight: 600; color: ' + (result.isValid ? '#28a745' : '#e74c3c') + ';">' + (result.isValid ? '金鑰有效' : '金鑰無效') + '</span>' +
        '</div>' +
        '<div style="margin-bottom: 15px;">' +
        '<div style="display: flex; justify-content: space-between; margin-bottom: 8px;">' +
        '<span style="font-weight: 600;">長度:</span>' +
        '<span style="color: ' + (result.lengthValid ? '#28a745' : '#e74c3c') + ';">' + result.length + ' 字元 ' + (result.lengthValid ? '(符合要求)' : '(不符合要求)') + '</span>' +
        '</div>' +
        '<div style="display: flex; justify-content: space-between; margin-bottom: 8px;">' +
        '<span style="font-weight: 600;">字元集:</span>' +
        '<span style="color: ' + (result.charsetValid ? '#28a745' : '#e74c3c') + ';">' + (result.charsetValid ? '符合Base32規範' : '包含非法字元') + '</span>' +
        '</div>' +
        '<div style="display: flex; justify-content: space-between;">' +
        '<span style="font-weight: 600;">填充:</span>' +
        '<span style="color: ' + (result.paddingValid ? '#28a745' : '#e74c3c') + ';">' + (result.paddingValid ? '填充正確' : '填充錯誤') + '</span>' +
        '</div>' +
        '</div>';

      if (!result.isValid && result.suggestions.length > 0) {
        html += '<div style="margin-top: 15px; padding: 10px; background: #fff3cd; border-radius: 6px;">' +
          '<div style="font-weight: 600; margin-bottom: 8px; color: #856404;">改進建議:</div>' +
          '<div style="font-size: 13px; color: #856404;">' +
          result.suggestions.map(suggestion => '• ' + suggestion).join('<br>') +
          '</div>' +
          '</div>';
      }

      resultDiv.innerHTML = html;
      resultSection.style.display = 'block';
    }


`;
}
