/**
 * 全域性狀態模組
 * 全域性變數定義
 */

/**
 * 取得 State 相關程式碼
 * @returns {string} State JavaScript 程式碼
 */
export function getStateCode() {
	return `    let secrets = [];
    let scanStream = null;
    let scannerCanvas = null;
    let scannerContext = null;
    let isScanning = false;
    let scanInterval = null;
    let editingId = null;
    let otpIntervals = {};
    let currentOTPAuthURL = '';
    let debugMode = false;
    let currentSearchQuery = '';
    let filteredSecrets = [];
    let saveQueue = Promise.resolve(); // 儲存操作佇列，確保序列執行避免併發覆蓋
    // authToken 已移除 - 現在使用 HttpOnly Cookie

`;
}
