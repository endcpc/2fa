/**
 * Tools Module - Index
 * 工具模組整合索引
 *
 * 將所有獨立工具模組整合到一起
 */

import { getQRDecodeToolCode } from './tools/qrDecode.js';
import { getQRGenerateToolCode } from './tools/qrGenerate.js';
import { getBase32ToolCode } from './tools/base32Tool.js';
import { getTimestampToolCode } from './tools/timestampTool.js';
import { getKeyCheckerToolCode } from './tools/keyChecker.js';
import { getKeyGeneratorToolCode } from './tools/keyGenerator.js';
import { getWebdavToolCode } from './tools/webdavTool.js';
import { getS3ToolCode } from './tools/s3Tool.js';
import { getOneDriveToolCode } from './tools/onedriveTool.js';
import { getGoogleDriveToolCode } from './tools/gdriveTool.js';

/**
 * Get complete Tools code by integrating all tool modules
 * @returns {string} Complete Tools JavaScript code
 */
export function getToolsCode() {
	return `    // ========== 实用工具模块集合 ==========
    // 包含6個獨立工具：QR 碼解析、QR 碼生成、Base32編解碼、時間戳、金鑰檢查器、金鑰生成器

    // 入口函式
    function showQRScanAndDecode() {
      // 預載入 jsQR（解析QR 碼圖片需要）
      if (typeof ensureJsQR === 'function') ensureJsQR().catch(() => {});
      return openThemeToolChild('qrDecodeModal',()=>showQRDecodeModal(),()=>hideQRDecodeModal());
    }

    function showQRGenerateTool() {
      // 預載入 qrcode-generator（生成QR 碼需要）
      if (typeof ensureQRCodeGen === 'function') ensureQRCodeGen().catch(() => {});
      return openThemeToolChild('qrGenerateModal',()=>showQRGenerateModal(),()=>hideQRGenerateModal());
    }

    function showBase32Tool() {
      return openThemeToolChild('base32Modal',()=>showBase32Modal(),()=>hideBase32Modal());
    }

    function showTimestampTool() {
      return openThemeToolChild('timestampModal',()=>showTimestampModal(),()=>hideTimestampModal());
    }

    function showKeyCheckTool() {
      return openThemeToolChild('keyCheckModal',()=>showKeyCheckModal(),()=>hideKeyCheckModal());
    }

    function showKeyGeneratorTool() {
      return openThemeToolChild('keyGeneratorModal',()=>showKeyGeneratorModal(),()=>hideKeyGeneratorModal());
    }

    function showWebdavTool() {
      hideToolsModal();
      showWebdavModal();
    }

    function showS3Tool() {
      hideToolsModal();
      showS3Modal();
    }

    function showOneDriveTool() {
      hideToolsModal();
      showOneDriveModal();
    }

    function showGoogleDriveTool() {
      hideToolsModal();
      showGoogleDriveModal();
    }

    // Re-render translated output without resetting input or dismissing an open form.
    function refreshToolsTranslations() {
      if (timestampActive) updateTimestamp(true);
      if (_lastCheckedSecret !== null) displayCheckResult(validateSecretFormat(_lastCheckedSecret));
      _refreshDecodeCameraTranslations();
      _refreshWebdavTranslations();
      _refreshS3Translations();
      _refreshOneDriveTranslations();
      _refreshGoogleDriveTranslations();
      // Refresh persisted server errors in the new language while keeping form edits.
      const destinations = [
        ['webdavModal', loadWebdavDestinations], ['s3Modal', loadS3Destinations],
        ['oneDriveModal', loadOneDriveDestinations], ['googleDriveModal', loadGoogleDriveDestinations]
      ];
      destinations.forEach(([id, reload]) => {
        const modal = document.getElementById(id);
        if (modal && modal.classList.contains('show')) reload(true);
      });
    }

${getQRDecodeToolCode()}

${getQRGenerateToolCode()}

${getBase32ToolCode()}

${getTimestampToolCode()}

${getKeyCheckerToolCode()}

${getKeyGeneratorToolCode()}

${getWebdavToolCode()}

${getS3ToolCode()}

${getOneDriveToolCode()}

${getGoogleDriveToolCode()}
`;
}
