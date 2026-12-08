/**
 * JavaScript指令碼模組整合
 * 支援核心模組和懶載入模組分離
 */

import { getStateCode } from './state.js';
import { getAuthCode } from './auth.js';
import { getOTPCode } from './otp.js';
import { getUICode } from './ui.js';
import { getSearchCode } from './search.js';
import { getExportCode } from './export.js';
import { getQRCodeCode } from './qrcode.js';
import { getImportCode } from './import/index.js';
import { getBackupCode } from './backup.js';
import { getToolsCode } from './tools.js';
import { getSettingsCode } from './settings.js';
import { getGoogleMigrationCode } from './googleMigration.js';
import { getCoreCode } from './core.js';
import { getUtilsCode } from './utils.js';
import { getPWACode } from './pwa.js';
import { getModuleLoaderCode } from './moduleLoader.js';

/**
 * 取得核心JavaScript程式碼（首次載入必需）
 * 包含：狀態管理、認證、OTP、UI、搜尋、核心邏輯、PWA、模組載入器
 * @returns {string} 核心JavaScript程式碼
 */
export function getCoreScripts() {
	return `${getUtilsCode()}${getStateCode()}${getAuthCode()}${getOTPCode()}${getUICode()}${getSearchCode()}${getSettingsCode()}${getCoreCode()}${getPWACode()}${getModuleLoaderCode()}`;
}

/**
 * 取得完整的JavaScript程式碼（傳統模式，不分割）
 * Utils必須在最前面，因為其他模組需要使用它的通用函式
 * @returns {string} 完整的JavaScript程式碼
 */
export function getScripts() {
	// QRCode must come before GoogleMigration, GoogleMigration must come before Export
	// because Export calls showExportToGoogleModal from GoogleMigration
	return `${getUtilsCode()}${getStateCode()}${getAuthCode()}${getOTPCode()}${getUICode()}${getSearchCode()}${getQRCodeCode()}${getGoogleMigrationCode()}${getExportCode()}${getImportCode()}${getBackupCode()}${getToolsCode()}${getCoreCode()}${getPWACode()}`;
}

/**
 * 取得單個模組的程式碼（用於懶載入）
 * @param {string} moduleName - 模組名稱
 * @returns {string} 模組JavaScript程式碼
 */
export function getModuleCode(moduleName) {
	const modules = {
		import: getImportCode,
		export: getExportCode,
		backup: getBackupCode,
		qrcode: getQRCodeCode,
		tools: getToolsCode,
		googleMigration: getGoogleMigrationCode,
	};

	const moduleGetter = modules[moduleName];
	if (!moduleGetter) {
		throw new Error(`未知的模組: ${moduleName}`);
	}

	return moduleGetter();
}
