/**
 * QR 碼生成工具模組
 */

/**
 * 取得QR 碼生成工具程式碼
 * @returns {string} QR 碼生成工具 JavaScript 程式碼
 */
export function getQRGenerateToolCode() {
	return `    // ==================== 二维码生成工具 ====================

    function showQRGenerateModal() {
      showModal('qrGenerateModal', () => {
        document.getElementById('qrContentInput').value = '';
        document.getElementById('qrResultSection').style.display = 'none';
      });
    }

    function hideQRGenerateModal() {
      hideModal('qrGenerateModal');
    }

    async function generateQRCode() {
      const content = document.getElementById('qrContentInput').value.trim();
      if (!content) {
        showCenterToast('❌', t('toolQrInput'));
        return;
      }

      const qrImage = document.getElementById('generatedQRCode');
      const resultSection = document.getElementById('qrResultSection');

      try {
        let qrDataURL = null;
        let generationMethod = 'unknown';

        // 使用客戶端本地生成QR 碼（隱私安全）
        qrDataURL = await generateQRCodeDataURL(content, {
          width: 300,
          height: 300
        });
        generationMethod = 'client_local';

        qrImage.src = qrDataURL;
        qrImage.onload = function() {
          resultSection.style.display = 'block';
        };
        qrImage.onerror = function() {
          showCenterToast('❌', t('toolQrGenerateRetry'));
        };

      } catch (error) {
        console.error('二维码生成过程发生错误:', error);
        showCenterToast('❌', t('toolQrGenerateError', { message: error.message }));
      }
    }

`;
}
