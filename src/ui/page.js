/**
 * UI頁面生成模組 - 完整版本
 * 包含所有原版功能：搜尋、匯入匯出、QR 碼、編輯刪除等
 * 支援程式碼分割和懶載入最佳化
 */

import { getStyles } from './styles/index.js';
import { getScripts, getCoreScripts } from './scripts/index.js';

/**
 * 建立主頁面（金鑰管理介面）
 * @param {Object} options - 設定選項
 * @param {boolean} options.lazyLoad - 是否啟用懶載入（預設true）
 * @returns {Response} HTML回應
 */
export async function createMainPage(options = {}) {
	const { lazyLoad = true } = options;

	// 建置完整的HTML內容
	const html = buildCompleteHTML(lazyLoad);

	return new Response(html, {
		headers: {
			'Content-Type': 'text/html',
			'Cache-Control': 'no-cache, no-store, must-revalidate',
			Pragma: 'no-cache',
			Expires: '0',
		},
	});
}

/**
 * 建置完整的HTML內容
 * @param {boolean} lazyLoad - 是否啟用懶載入
 */
function buildCompleteHTML(lazyLoad = true) {
	return getHTMLStart() + getStyles() + getHTMLBody() + getHTMLScripts(lazyLoad) + getHTMLEnd();
}

/**
 * HTML文件開始部分
 */
function getHTMLStart() {
	return `<!DOCTYPE html>
<html lang="zh-TW">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, user-scalable=no, viewport-fit=cover">
  <title>2FA - 金鑰管理器</title>

  <!-- PWA Manifest -->
  <link rel="manifest" href="/manifest.json">

  <!-- PWA Meta Tags -->
  <meta name="application-name" content="2FA">
  <meta name="description" content="安全的兩步驗證金鑰管理器，支援 TOTP、HOTP 驗證碼生成">
  <meta name="theme-color" content="#2196F3">
  <meta name="mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-status-bar-style" content="default">
  <meta name="apple-mobile-web-app-title" content="2FA">
  
  <!-- iOS Icons -->
  <link rel="apple-touch-icon" href="/icon-192.png">
  <link rel="apple-touch-icon" sizes="180x180" href="/icon-192.png">
  <link rel="apple-touch-icon" sizes="152x152" href="/icon-192.png">
  <link rel="apple-touch-icon" sizes="120x120" href="/icon-192.png">
  
  <!-- Favicon -->
  <link rel="icon" type="image/png" sizes="192x192" href="/icon-192.png">
  <link rel="icon" type="image/png" sizes="512x512" href="/icon-512.png">
  <link rel="shortcut icon" href="/icon-192.png">
  
  <!-- Microsoft Tiles -->
  <meta name="msapplication-TileColor" content="#2196F3">
  <meta name="msapplication-TileImage" content="/icon-192.png">
  <meta name="msapplication-config" content="none">
  
  <!-- PWA Display -->
  <meta name="display" content="standalone">
  
  <!-- Security -->
  <meta http-equiv="X-UA-Compatible" content="IE=edge">

  <!-- Theme Initialization - Must run before CSS to prevent FOUC -->
  <script>
    (function() {
      try {
        const theme = localStorage.getItem('theme') || 'auto';
        const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;

        // 設定主題：dark 強制深色，light 強制淺色，auto 跟隨系統
        const dataTheme = (theme === 'dark' || (theme === 'auto' && prefersDark)) ? 'dark' : 'light';
        document.documentElement.setAttribute('data-theme', dataTheme);
      } catch (e) {
        // Fallback to light theme if localStorage access fails
        document.documentElement.setAttribute('data-theme', 'light');
      }
    })();
  </script>`;
}

/**
 * HTML樣式部分 - 包含所有原版樣式
 */
function getHTMLBody() {
	return `
<body>
  <div class="container">
    <div class="content">
      <div class="search-section">
        <div class="search-container">
          <!-- 防止瀏覽器自動填充的隱藏輸入框 -->
          <input type="text" name="prevent_autofill_username" style="display:none" tabindex="-1" autocomplete="new-password">
          <input type="password" name="prevent_autofill_password" style="display:none" tabindex="-1" autocomplete="new-password">

          <!-- 搜尋框和操作按鈕的水平佈局 -->
          <div class="search-action-row">
          <div class="search-input-wrapper">
            <span class="search-icon">🔍</span>
            <input type="search"
                   id="searchInput"
                   name="search-query"
                   class="search-input"
                   placeholder="搜尋服務或帳戶名稱"
                   oninput="filterSecrets(this.value)"
                   autocomplete="off"
                   autocorrect="off"
                   autocapitalize="off"
                   spellcheck="false"
                   role="searchbox"
                   aria-label="搜尋2FA金鑰"
                   data-form-type="other"
                   data-lpignore="true"
                   data-1p-ignore="true"
                   data-bwignore="true"
                   readonly
                   onfocus="this.removeAttribute('readonly')">
            <button class="search-clear" id="searchClear" onclick="clearSearch()" style="display: none;">✕</button>
      </div>
          <div class="sort-controls">
            <details class="sort-dropdown" id="sortDropdown">
              <summary class="sort-trigger" aria-label="排序" aria-haspopup="menu" title="排序">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M3 6h18"></path>
                  <path d="M6 12h12"></path>
                  <path d="M10 18h4"></path>
                </svg>
                <span class="sort-trigger-label">排序</span>
              </summary>
              <div class="sort-menu" role="menu">
                <button type="button" role="menuitemradio" aria-checked="true" class="sort-option active" data-sort="oldest-first" onclick="selectSort('oldest-first')">最早新增</button>
                <button type="button" role="menuitemradio" aria-checked="false" class="sort-option" data-sort="newest-first" onclick="selectSort('newest-first')">最晚新增</button>
                <button type="button" role="menuitemradio" aria-checked="false" class="sort-option" data-sort="name-asc" onclick="selectSort('name-asc')">服務名稱 A-Z</button>
                <button type="button" role="menuitemradio" aria-checked="false" class="sort-option" data-sort="name-desc" onclick="selectSort('name-desc')">服務名稱 Z-A</button>
                <button type="button" role="menuitemradio" aria-checked="false" class="sort-option" data-sort="account-asc" onclick="selectSort('account-asc')">帳戶名稱 A-Z</button>
                <button type="button" role="menuitemradio" aria-checked="false" class="sort-option" data-sort="account-desc" onclick="selectSort('account-desc')">帳戶名稱 Z-A</button>
              </div>
            </details>
            <select id="sortSelect" class="sort-select-hidden" onchange="applySorting()" aria-hidden="true" tabindex="-1">
              <option value="oldest-first">最早新增</option>
              <option value="newest-first">最晚新增</option>
              <option value="name-asc">服務名稱 A-Z</option>
              <option value="name-desc">服務名稱 Z-A</option>
              <option value="account-asc">帳戶名稱 A-Z</option>
              <option value="account-desc">帳戶名稱 Z-A</option>
            </select>
      </div>
          </div>
          <div class="search-stats" id="searchStats" style="display: none;"></div>
        </div>
      </div>

      <!-- 背景遮罩 -->
      <div class="menu-overlay" id="menuOverlay" onclick="closeActionMenu()"></div>
      
      <div id="loading" class="loading">
        <div>⏳ 載入中...</div>
      </div>
      
      <div id="secretsList" class="secrets-list" style="display: none;">
        <!-- 金鑰列表將在這裡動態生成 -->
      </div>
      
      <div id="emptyState" class="empty-state" style="display: none;">
        <div class="icon">🔑</div>
        <h3>還沒有金鑰</h3>
        <p>點選上方按鈕新增您的第一個2FA金鑰</p>
        <div style="margin-top: 20px; font-size: 12px; color: var(--text-tertiary);">
          快捷鍵：Ctrl+D 除錯模式 | Ctrl+R 重新整理驗證碼<br>
          資料儲存：Cloudflare Workers KV
        </div>
      </div>
    </div>
  </div>
  
  
  <!-- QR 碼掃描器對話框 -->
  <div id="qrScanModal" class="modal fab-modal">
    <div class="modal-content">
      <div class="modal-header">
        <h2>📷 掃描QR 碼新增金鑰</h2>
        <button class="close-btn" onclick="hideQRScanner()">&times;</button>
      </div>

      <div class="scanner-section">
        <div class="scanner-container">
          <div class="video-wrapper">
            <video id="scannerVideo" autoplay playsinline muted></video>
            <div id="scannerOverlay" class="scanner-overlay">
              <div class="scanner-frame"></div>
            </div>
          </div>
        </div>

        <!-- 連續掃描計數器 -->
        <div id="scanCounter" class="scan-counter" style="display: none;">
          已新增 <span id="scanCountNum">0</span> 個金鑰
        </div>

        <div id="scannerStatus" class="scanner-status">
          正在啟動攝像頭...
        </div>

        <div id="scannerError" class="scanner-error" style="display: none;">
          <div id="errorMessage"></div>
          <button class="btn btn-primary" onclick="retryCamera()" style="margin-top: 10px;">🔄 重試攝像頭</button>
        </div>

        <!-- 底部操作區：連續掃描 + 選擇圖片 + 貼上截圖 -->
        <div class="scanner-bottom-actions">
          <label class="continuous-scan-inline">
            <input type="checkbox" id="continuousScanToggle" onchange="toggleContinuousScan()">
            <span>連續掃描</span>
          </label>
          <input type="file" id="qrImageInput" accept="image/*" style="display: none;" onchange="handleImageUpload(event)">
          <button class="btn btn-info btn-compact" onclick="document.getElementById('qrImageInput').click()">📁 選擇圖片</button>
          <button class="btn btn-info btn-compact" onclick="pasteImageForScan()">📋 貼上截圖</button>
        </div>
        <div class="scanner-hint">💡 支援拖拽圖片到此處、Ctrl+V 貼上截圖、Google遷移碼批次匯入</div>
      </div>
    </div>
  </div>
  
  <!-- 新增/編輯金鑰對話框 -->
  <div id="secretModal" class="modal fab-modal">
    <div class="modal-content">
      <div class="modal-header">
        <h2 id="modalTitle">新增新金鑰</h2>
        <button class="close-btn" onclick="hideSecretModal()">&times;</button>
      </div>
      
      <form id="secretForm" onsubmit="handleSubmit(event)" autocomplete="off">
        <input type="hidden" id="secretId" value="">

        <div class="form-group">
          <label for="secretName">服務名稱 *</label>
          <input type="text" id="secretName" required placeholder="例如：GitHub, Google, Microsoft" autocomplete="off">
        </div>

        <div class="form-group">
          <label for="secretService">帳戶名稱</label>
          <input type="text" id="secretService" placeholder="例如：your@email.com 或 使用者名稱" autocomplete="off">
        </div>

        <div class="form-group">
          <label for="secretKey">金鑰 (Base32) *</label>
          <input type="text" id="secretKey" required placeholder="輸入16位或更長的Base32金鑰" autocomplete="off">
        </div>
        
        <!-- 高階引數區域 -->
        <div class="form-section">
          <div class="section-header">
            <label>
              <input type="checkbox" id="showAdvanced" onchange="toggleAdvancedOptions()"> 
              進階設定 (可選)
            </label>
          </div>
          
          <div id="advancedOptions" class="advanced-options" style="display: none;">
            <div class="form-row">
              <div class="form-group-small">
                <label for="secretType">🔐 類型</label>
                <select id="secretType" onchange="updateAdvancedOptionsForType()">
                  <option value="TOTP" selected>TOTP (時間基準)</option>
                  <option value="HOTP">HOTP (計數器基準)</option>
                </select>
              </div>
              
              <div class="form-group-small" id="digitsGroup">
                <label for="secretDigits">🔢 位數</label>
                <select id="secretDigits">
                  <option value="6" selected>6位</option>
                  <option value="8">8位</option>
                </select>
              </div>
            </div>
            
            <div class="form-row">
              <div class="form-group-small" id="periodGroup">
                <label for="secretPeriod">⏱️ 週期(秒)</label>
                <select id="secretPeriod">
                  <option value="30" selected>30秒</option>
                  <option value="60">60秒</option>
                  <option value="120">120秒</option>
                </select>
              </div>
              
              <div class="form-group-small" id="algorithmGroup">
                <label for="secretAlgorithm">🔧 演算法</label>
                <select id="secretAlgorithm">
                  <option value="SHA1" selected>SHA1</option>
                  <option value="SHA256">SHA256</option>
                  <option value="SHA512">SHA512</option>
                </select>
              </div>
            </div>
            
            <div class="form-row" id="counterRow" style="display: none;">
              <div class="form-group-small" id="counterGroup">
                <label for="secretCounter">📊 計數器</label>
                <input type="number" id="secretCounter" value="0" min="0" step="1" placeholder="初始計數器值" autocomplete="off">
              </div>
            </div>
            
            <div class="advanced-info" id="advancedInfo">
              大多數2FA應用使用預設設定：TOTP、6位、30秒、SHA1演算法
            </div>
          </div>
        </div>
        
        <div class="form-actions">
          <button type="button" class="btn btn-secondary" onclick="hideSecretModal()">取消</button>
          <button type="submit" class="btn btn-primary" id="submitBtn">儲存</button>
        </div>
      </form>
    </div>
  </div>

  <!-- 批次匯入對話框 -->
  <div id="importModal" class="modal fab-modal">
    <div class="modal-content import-modal-compact">
      <div class="modal-header">
        <h2>📥 批次匯入金鑰</h2>
        <button class="close-btn" onclick="hideImportModal()">&times;</button>
      </div>

      <!-- 隱藏的檔案輸入 -->
      <input type="file" id="importFileInput" accept=".txt,.csv,.json,.html,.htm,.2fas,.xml,.authpro,.encrypt" style="display: none;" onchange="handleImportFile(event)">

      <!-- 智慧輸入區：文本框支援貼上和拖拽 -->
      <div class="smart-import-zone" id="smartImportZone">
        <textarea id="importText" class="import-textarea-smart" rows="6"
                  placeholder="在此貼上內容，或拖拽檔案到這裡...&#10;&#10;支援 OTPAuth、JSON、CSV、HTML 等格式"
                  autocomplete="off"
                  oninput="autoPreviewImport()"
                  ondragover="handleDragOver(event)"
                  ondragleave="handleDragLeave(event)"
                  ondrop="handleFileDrop(event)"></textarea>
      </div>

      <!-- 選擇檔案按鈕 -->
      <div class="import-file-btn-wrapper">
        <button type="button" class="btn btn-info import-file-btn" onclick="document.getElementById('importFileInput').click()">
          📁 選擇檔案
        </button>
        <span class="import-file-hint">支援 TXT, JSON, CSV, HTML, 2FAS, XML, AuthPro, Encrypt</span>
      </div>

      <!-- 已選檔案資訊徽章 -->
      <div class="file-info-badge" id="fileInfoBadge" style="display: none;">
        <span class="file-icon">📄</span>
        <span class="file-name" id="selectedFileName"></span>
        <span class="file-size" id="selectedFileSize"></span>
        <button type="button" class="file-clear-btn" onclick="clearSelectedFile(event)">✕</button>
      </div>

      <!-- 小提示 -->
      <div class="import-tips">
        <span class="import-tip">💡 從 Google Authenticator 匯入？<a href="javascript:void(0)" onclick="hideImportModal(); showQRScanner();">掃描遷移QR 碼</a></span>
      </div>

      <!-- 格式說明（可摺疊） -->
      <details class="import-format-details">
        <summary>📋 檢視支援的格式</summary>
        <div class="import-format-help">
          <p><strong>TXT</strong> Aegis、Ente Auth、WinAuth</p>
          <p><strong>2FAS</strong> 2FAS</p>
          <p><strong>JSON</strong> Aegis、Bitwarden Auth、andOTP、FreeOTP+、LastPass、Proton</p>
          <p><strong>CSV</strong> Bitwarden Authenticator</p>
          <p><strong>HTML</strong> Aegis/Ente Auth（.html.txt）、Authenticator Pro</p>
          <p><strong>XML</strong> FreeOTP（加密備份）</p>
          <p><strong>AuthPro</strong> Authenticator Pro (Stratum)</p>
          <p><strong>Encrypt</strong> TOTP Authenticator（加密備份）</p>
        </div>
      </details>

      <!-- 預覽區域 -->
      <div id="importPreview" class="import-preview-compact" style="display: none;">
        <div class="import-preview-header">
          <span class="preview-title">預覽</span>
          <div class="import-stats-inline">
            <span class="stat-valid" id="statValid">0 有效</span>
            <span class="stat-invalid" id="statInvalid">0 無效</span>
            <span class="stat-total" id="statTotal">共 0 條</span>
          </div>
        </div>
        <div id="importPreviewList" class="import-preview-list"></div>
      </div>

      <div id="importProgress" class="import-progress-panel" style="display: none;">
        <div class="import-progress-header">
          <span class="import-progress-title" id="importProgressTitle">匯入進度</span>
          <span class="import-progress-percent" id="importProgressPercent">0%</span>
        </div>
        <div class="import-progress-bar">
          <div id="importProgressFill" class="import-progress-fill" style="width: 0%;"></div>
        </div>
        <div class="import-progress-meta">
          <span id="importProgressStatus">準備開始...</span>
          <span id="importProgressDetail">0 / 0</span>
        </div>
        <div class="import-progress-stats">
          <span id="importProgressChunk">分片 0 / 0</span>
          <span id="importProgressSuccess">成功 0</span>
          <span id="importProgressFail">失敗 0</span>
        </div>
      </div>

      <!-- 操作按鈕 -->
      <div class="form-actions import-form-actions">
        <button type="button" class="btn btn-secondary" onclick="hideImportModal()">取消</button>
        <button type="button" class="btn btn-primary" onclick="executeImport()" id="executeImportBtn" disabled>📥 匯入</button>
      </div>
    </div>
  </div>

  <!-- 還原設定對話框 -->
  <div id="restoreModal" class="modal fab-modal">
    <div class="modal-content">
      <div class="modal-header">
        <h2>🔄 還原設定</h2>
        <button class="close-btn" onclick="hideRestoreModal()">&times;</button>
      </div>
      
      <div class="restore-instructions">
        <p>🔄 從備份中選擇一個設定進行還原：</p>
        <p>
          ⚠️ 警告：還原操作將覆蓋當前所有金鑰，請謹慎操作！
        </p>
      </div>
      
      <div class="restore-content">
        <div class="backup-list-container">
          <div class="backup-list-header">
            <span>📋 選擇備份檔案</span>
          </div>
          <div class="backup-select-wrapper">
            <select id="backupSelect" class="backup-select" onchange="selectBackupFromDropdown()">
              <option value="">請選擇備份檔案...</option>
            </select>
          </div>
          <div class="backup-actions">
            <button type="button" class="btn btn-outline" onclick="loadBackupList()" style="padding: 8px 16px; font-size: 12px;">🔄 重新整理</button>
            <button type="button" class="btn btn-outline" onclick="exportSelectedBackup()" id="exportBackupBtn" disabled style="padding: 8px 16px; font-size: 12px;">📥 匯出備份</button>
            <input type="file" id="restoreBackupFileInput" accept=".txt,.csv,.json,.html" style="display: none;" onchange="handleRestoreBackupFile(event)">
            <button type="button" class="btn btn-outline" onclick="document.getElementById('restoreBackupFileInput').click()" style="padding: 8px 16px; font-size: 12px;">📤 上傳備份檔案</button>
          </div>
          <div id="restoreUploadStatus" style="display: none; margin-top: 8px; font-size: 12px; color: var(--text-secondary);"></div>
          <div class="backup-pagination" style="display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-top: 10px;">
            <span id="backupListStatus" style="font-size: 12px; color: var(--text-secondary);"></span>
            <button type="button" class="btn btn-outline" id="backupLoadMoreBtn" onclick="loadMoreBackupList()" style="display: none; padding: 8px 16px; font-size: 12px;">載入更多</button>
          </div>
        </div>
        
        <div class="restore-preview" id="restorePreview" style="display: none;">
          <div class="preview-header">
            <span>📋 備份預覽</span>
          </div>
          <div id="backupPreviewContent" class="backup-preview-content">
            <!-- 備份內容預覽將在這裡顯示 -->
          </div>
        </div>
      </div>
      
      <div class="modal-actions">
        <button type="button" class="btn btn-outline" onclick="hideRestoreModal()" style="padding: 12px 20px; border-radius: 8px; font-size: 14px;">❌ 取消</button>
        <button type="button" class="btn btn-danger" onclick="confirmRestore()" id="confirmRestoreBtn" disabled style="padding: 12px 20px; border-radius: 8px; font-size: 14px;">🔄 確認還原</button>
      </div>
    </div>
  </div>
  
  <!-- 實用工具對話框 -->
  <div id="toolsModal" class="modal fab-modal">
    <div class="modal-content">
      <div class="modal-header">
        <h2>🔧 實用工具</h2>
        <button class="close-btn" onclick="hideToolsModal()">&times;</button>
      </div>
      
      <div class="tools-list">
        <div class="tool-item" onclick="showQRScanAndDecode()">
          <div class="tool-icon">🔍</div>
          <div class="tool-content">
            <div class="tool-title">QR 碼解析</div>
            <div class="tool-desc">掃描並顯示QR 碼內容</div>
          </div>
        </div>
        
        <div class="tool-item" onclick="showQRGenerateTool()">
          <div class="tool-icon">🔄</div>
          <div class="tool-content">
            <div class="tool-title">QR 碼生成</div>
            <div class="tool-desc">將文本轉換為QR 碼</div>
          </div>
        </div>

        <div class="tool-item" onclick="showBase32Tool()">
          <div class="tool-icon">🔐</div>
          <div class="tool-content">
            <div class="tool-title">Base32 編解碼</div>
            <div class="tool-desc">TOTP金鑰格式轉換工具</div>
          </div>
        </div>

        <div class="tool-item" onclick="showTimestampTool()">
          <div class="tool-icon">⏱️</div>
          <div class="tool-content">
            <div class="tool-title">時間戳工具</div>
            <div class="tool-desc">檢視TOTP當前時間週期</div>
          </div>
        </div>

        <div class="tool-item" onclick="showKeyCheckTool()">
          <div class="tool-icon">✅</div>
          <div class="tool-content">
            <div class="tool-title">金鑰檢查器</div>
            <div class="tool-desc">驗證金鑰是否符合規範</div>
          </div>
        </div>

        <div class="tool-item" onclick="showKeyGeneratorTool()">
          <div class="tool-icon">🎲</div>
          <div class="tool-content">
            <div class="tool-title">金鑰生成器</div>
            <div class="tool-desc">生成隨機TOTP金鑰</div>
          </div>
        </div>
      </div>
    </div>
  </div>

  <!-- QR 碼生成工具對話框 -->
  <div id="qrGenerateModal" class="modal fab-modal">
    <div class="modal-content">
      <div class="modal-header">
        <h2>🔄 QR 碼生成</h2>
        <button class="close-btn" onclick="hideQRGenerateModal()">&times;</button>
      </div>
      
      <div class="tool-section">
        <div class="section-title">輸入內容</div>
        <div class="input-area">
          <textarea
            id="qrContentInput"
            class="content-input"
            placeholder="請輸入要生成QR 碼的內容"
            rows="6"
            style="width: 100%; padding: 12px; border: 2px solid var(--border-primary); border-radius: 8px; font-size: 14px; font-family: monospace; resize: vertical; background: var(--input-bg); color: var(--text-primary);"
            autocomplete="off"
          ></textarea>
        </div>
      </div>
      
      <div class="tool-section" id="qrResultSection" style="display: none;">
        <div class="section-title">生成的QR 碼</div>
        <div class="qr-display">
          <img id="generatedQRCode" class="qr-image" style="max-width: 300px; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.1);" />
          <div class="qr-tip" style="margin-top: 10px; font-size: 12px; color: var(--text-tertiary);">長按儲存圖片</div>
        </div>
      </div>
      
      <div class="form-actions" style="margin-top: 25px; padding-top: 20px; border-top: 1px solid var(--border-primary); display: flex; justify-content: center;">
        <button type="button" class="btn btn-primary" onclick="generateQRCode()" style="padding: 12px 20px; border-radius: 8px; font-size: 14px;">🔄 生成QR 碼</button>
      </div>
    </div>
  </div>
  
  <!-- Base32編解碼工具對話框 -->
  <div id="base32Modal" class="modal fab-modal">
    <div class="modal-content">
      <div class="modal-header">
        <h2>🔐 Base32 編解碼</h2>
        <button class="close-btn" onclick="hideBase32Modal()">&times;</button>
      </div>
      
      <div class="tool-section">
        <div class="section-title">Base32 編碼</div>
        <div class="input-area">
          <textarea
            id="plainTextInput"
            placeholder="輸入普通文本"
            rows="4"
            style="width: 100%; padding: 12px; border: 2px solid var(--border-primary); border-radius: 8px; font-size: 14px; font-family: monospace; resize: vertical; background: var(--input-bg); color: var(--text-primary);"
            autocomplete="off"
          ></textarea>
          <div class="button-area" style="margin-top: 10px; display: flex; gap: 10px;">
            <button class="btn btn-primary" onclick="encodeBase32()" style="padding: 8px 16px; font-size: 13px;">編碼</button>
            <button class="btn btn-info" onclick="copyEncodedText()" style="padding: 8px 16px; font-size: 13px;">複製</button>
          </div>
          <div id="encodedResult" class="result-text" style="margin-top: 10px; padding: 10px; background: var(--bg-secondary); border-radius: 6px; font-family: monospace; font-size: 13px; min-height: 0; word-break: break-all; display: none; color: var(--text-primary);"></div>
        </div>
      </div>
      
      <div class="divider" style="height: 1px; background: var(--border-primary); margin: 20px 0;"></div>
      
      <div class="tool-section">
        <div class="section-title">Base32 解碼</div>
        <div class="input-area">
          <textarea
            id="base32TextInput"
            placeholder="輸入Base32文本"
            rows="4"
            style="width: 100%; padding: 12px; border: 2px solid var(--border-primary); border-radius: 8px; font-size: 14px; font-family: monospace; resize: vertical; background: var(--input-bg); color: var(--text-primary);"
            autocomplete="off"
          ></textarea>
          <div class="button-area" style="margin-top: 10px; display: flex; gap: 10px;">
            <button class="btn btn-primary" onclick="decodeBase32()" style="padding: 8px 16px; font-size: 13px;">解碼</button>
            <button class="btn btn-info" onclick="copyDecodedText()" style="padding: 8px 16px; font-size: 13px;">複製</button>
          </div>
          <div id="decodedResult" class="result-text" style="margin-top: 10px; padding: 10px; background: var(--bg-secondary); border-radius: 6px; font-family: monospace; font-size: 13px; min-height: 0; word-break: break-all; display: none; color: var(--text-primary);"></div>
        </div>
      </div>
      

    </div>
  </div>
  
  <!-- 時間戳工具對話框 -->
  <div id="timestampModal" class="modal fab-modal">
    <div class="modal-content">
      <div class="modal-header">
        <h2>⏱️ 時間戳工具</h2>
        <button class="close-btn" onclick="hideTimestampModal()">&times;</button>
      </div>
      
      <div class="tool-section">
        <div class="section-title">TOTP 時間資訊</div>
        <div class="time-info" style="background: var(--bg-secondary); padding: 15px; border-radius: 8px; margin-bottom: 15px;">
          <div class="info-item" style="display: flex; justify-content: space-between; margin-bottom: 8px;">
            <span class="label" style="font-weight: 600; color: var(--text-primary);">當前時間戳:</span>
            <span class="value" id="currentTimestamp" style="font-family: monospace; color: var(--text-primary);"></span>
          </div>
          <div class="info-item" style="display: flex; justify-content: space-between; margin-bottom: 8px;">
            <span class="label" style="font-weight: 600; color: var(--text-primary);">TOTP時間週期:</span>
            <span class="value" id="totpPeriod" style="font-family: monospace; color: var(--text-primary);"></span>
          </div>
          <div class="info-item" style="display: flex; justify-content: space-between; margin-bottom: 8px;">
            <span class="label" style="font-weight: 600; color: var(--text-primary);">當前週期計數:</span>
            <span class="value" id="totpCounter" style="font-family: monospace; color: var(--text-primary);"></span>
          </div>
          <div class="info-item" style="display: flex; justify-content: space-between;">
            <span class="label" style="font-weight: 600; color: var(--text-primary);">剩餘時間:</span>
            <span class="value" id="remainingTime" style="font-family: monospace; color: var(--text-primary);"></span>
          </div>
        </div>
        <div class="progress-bar" style="width: 100%; height: 8px; background: var(--progress-bg); border-radius: 4px; overflow: hidden;">
          <div id="progressBar" class="progress" style="height: 100%; background: var(--progress-fill); transition: width 0.3s ease;"></div>
        </div>
      </div>
      
      <div class="tool-section">
        <div class="section-title">時間週期設定</div>
        <div class="period-selector" style="display: flex; justify-content: space-between; gap: 10px;">
          <button class="btn btn-outline" id="period30Btn" onclick="setPeriod(30)" style="padding: 8px 16px; font-size: 13px; border: 2px solid var(--border-primary); background: transparent; border-radius: 6px; color: var(--text-primary);">30秒</button>
          <button class="btn btn-outline" id="period60Btn" onclick="setPeriod(60)" style="padding: 8px 16px; font-size: 13px; border: 2px solid var(--border-primary); background: transparent; border-radius: 6px; color: var(--text-primary);">60秒</button>
          <button class="btn btn-outline" id="period120Btn" onclick="setPeriod(120)" style="padding: 8px 16px; font-size: 13px; border: 2px solid var(--border-primary); background: transparent; border-radius: 6px; color: var(--text-primary);">120秒</button>
        </div>
      </div>
      

    </div>
  </div>
  
  <!-- 金鑰檢查器對話框 -->
  <div id="keyCheckModal" class="modal fab-modal">
    <div class="modal-content">
      <div class="modal-header">
        <h2>✅ 金鑰檢查器</h2>
        <button class="close-btn" onclick="hideKeyCheckModal()">&times;</button>
      </div>
      
      <div class="tool-section">
        <div class="section-title">金鑰檢查</div>
        <div class="input-area">
          <textarea
            id="keyCheckInput"
            placeholder="請輸入要檢查的金鑰"
            rows="4"
            style="width: 100%; padding: 12px; border: 2px solid var(--border-primary); border-radius: 8px; font-size: 14px; font-family: monospace; resize: vertical; background: var(--input-bg); color: var(--text-primary);"
            autocomplete="off"
          ></textarea>
          <button class="btn btn-primary" onclick="checkSecret()" style="margin-top: 10px; padding: 10px 20px; font-size: 14px;">檢查金鑰</button>
        </div>
      </div>
      
      <div class="tool-section" id="keyCheckResult" style="display: none;">
        <div class="section-title">檢查結果</div>
        <div id="checkResultContent" class="check-result" style="padding: 15px; border-radius: 8px; margin-bottom: 15px;">
          <!-- 結果內容將在這裡動態生成 -->
        </div>
      </div>
      

    </div>
  </div>
  
  <!-- QR 碼解析工具對話框 -->
  <div id="qrDecodeModal" class="modal fab-modal">
    <div class="modal-content">
      <div class="modal-header">
        <h2>🔍 QR 碼解析</h2>
        <button class="close-btn" onclick="hideQRDecodeModal()">&times;</button>
      </div>
      
      <div class="tool-section">
        <div class="section-title">掃描QR 碼</div>
        <div class="scan-options" style="display: flex; gap: 10px; margin-bottom: 10px;">
          <button class="btn btn-primary" onclick="startQRDecodeScanner()" style="flex: 1; padding: 12px; font-size: 14px;">📷 攝像頭掃描</button>
          <button class="btn btn-info" onclick="uploadImageForDecode()" style="flex: 1; padding: 12px; font-size: 14px;">📁 選擇圖片</button>
          <button class="btn btn-info" onclick="pasteImageForDecode()" style="flex: 1; padding: 12px; font-size: 14px;">📋 貼上截圖</button>
        </div>
        <div class="scanner-hint" style="margin-bottom: 15px;">💡 支援拖拽圖片到此處或 Ctrl+V 貼上截圖</div>
        
        <div id="decodeScannerContainer" style="display: none;">
          <div class="scanner-container" style="position: relative; margin: 15px 0;">
            <div class="video-wrapper">
              <video id="decodeScannerVideo" autoplay playsinline muted></video>
              <div class="scanner-overlay" style="position: absolute; top: 0; left: 0; right: 0; bottom: 0; pointer-events: none;">
                <div class="scanner-frame" style="position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); width: 60%; height: 60%; border: 2px solid #fff; border-radius: 8px;"></div>
              </div>
            </div>
          </div>
          <div id="decodeScannerStatus" class="scanner-status" style="text-align: center; margin: 10px 0; font-size: 14px; color: var(--text-secondary);">正在啟動攝像頭...</div>
          <div id="decodeScannerError" class="scanner-error" style="display: none; text-align: center; margin: 10px 0; padding: 10px; background: var(--danger-light); border: 1px solid var(--border-error); border-radius: 6px; color: var(--danger-dark);">
            <div id="decodeErrorMessage"></div>
            <button class="btn btn-primary" onclick="retryDecodeCamera()" style="margin-top: 10px; padding: 8px 16px; font-size: 13px;">重試</button>
          </div>
        </div>
      </div>
      
      <div class="tool-section" id="decodeResultSection" style="display: none;">
        <div class="section-title">解析結果</div>
        <div class="decode-result" style="background: var(--bg-secondary); padding: 15px; border-radius: 8px; margin-bottom: 15px;">
          <div class="result-content" id="decodeResultContent" style="font-family: monospace; font-size: 14px; word-break: break-all; line-height: 1.5; max-height: 200px; overflow-y: auto; color: var(--text-primary);"></div>
          <div class="result-actions" style="display: flex; gap: 10px; margin-top: 15px;">
            <button class="btn btn-info" onclick="copyDecodeResult()" style="flex: 1; padding: 8px 16px; font-size: 13px;">複製內容</button>
            <button class="btn btn-primary" onclick="generateDecodeQRCode()" style="flex: 1; padding: 8px 16px; font-size: 13px;">生成QR 碼</button>
          </div>
        </div>
        <div class="qr-section" id="decodeQRSection" style="display: none; text-align: center;">
          <div class="qr-title" style="font-weight: 600; margin-bottom: 10px; color: var(--text-primary);">重新生成的QR 碼</div>
          <img id="decodeQRCode" class="qr-code" style="max-width: 200px; border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.1);" />
          <div class="qr-tip" style="margin-top: 8px; font-size: 12px; color: var(--text-tertiary);">點選QR 碼可以預覽</div>
        </div>
      </div>
      

    </div>
  </div>
  
  <!-- 金鑰生成器對話框 -->
  <div id="keyGeneratorModal" class="modal fab-modal">
    <div class="modal-content">
      <div class="modal-header">
        <h2>🎲 金鑰生成器</h2>
        <button class="close-btn" onclick="hideKeyGeneratorModal()">&times;</button>
      </div>
      
      <div class="tool-section">
        <div class="options" style="margin-bottom: 15px;">
          <div class="option-item" style="margin-bottom: 10px;">
            <div class="option-label" style="font-weight: 600; margin-bottom: 8px; color: var(--text-primary);">金鑰長度:</div>
            <div class="radio-group" style="display: flex; justify-content: space-between; gap: 10px;">
              <button class="btn btn-outline" id="length16Btn" onclick="setKeyLength(16)" style="padding: 8px 16px; font-size: 13px; border: 2px solid var(--border-primary); background: transparent; border-radius: 6px; color: var(--text-primary);">16位</button>
              <button class="btn btn-outline" id="length26Btn" onclick="setKeyLength(26)" style="padding: 8px 16px; font-size: 13px; border: 2px solid var(--border-primary); background: transparent; border-radius: 6px; color: var(--text-primary);">26位</button>
              <button class="btn btn-outline" id="length32Btn" onclick="setKeyLength(32)" style="padding: 8px 16px; font-size: 13px; border: 2px solid var(--border-primary); background: transparent; border-radius: 6px; color: var(--text-primary);">32位</button>
            </div>
          </div>
        </div>
        <button class="btn btn-primary" onclick="generateKey()" style="width: 100%; padding: 12px; font-size: 14px;">生成金鑰</button>
      </div>
      
      <div class="tool-section" id="keyResultSection" style="display: none;">
        <div class="section-title">生成結果</div>
        <div class="key-result" style="padding: 15px; border-radius: 8px; margin-bottom: 15px; background: var(--bg-secondary);">
          <div class="key-text" id="generatedKeyText" style="font-family: monospace; font-size: 16px; font-weight: 600; text-align: center; margin-bottom: 15px; word-break: break-all; color: var(--text-primary);"></div>
          <div class="key-actions" style="display: flex; justify-content: center;">
            <button class="btn btn-info" onclick="copyGeneratedKey()" style="padding: 8px 24px; font-size: 13px;">複製金鑰</button>
          </div>
        </div>
      </div>
      

    </div>
  </div>

  <!-- WebDAV 同步設定對話框 -->
  <div id="webdavModal" class="modal fab-modal">
    <div class="modal-content">
      <div class="modal-header">
        <h2>☁️ WebDAV 同步</h2>
        <button class="close-btn" onclick="hideWebdavModal()">&times;</button>
      </div>

      <div class="tool-section">
        <!-- 目標列表 -->
        <div id="webdavDestinationList" style="margin-bottom: 15px;"></div>

        <!-- 新增按鈕 -->
        <button class="btn btn-primary" id="webdavAddBtn" onclick="showWebdavForm()" style="width: 100%; padding: 10px; font-size: 13px; margin-bottom: 15px;">+ 新增 WebDAV 目標</button>

        <!-- 設定表單（預設隱藏） -->
        <div id="webdavFormArea" style="display: none;">
          <div style="padding: 15px; border-radius: 8px; border: 1px solid var(--border-primary); background: var(--bg-secondary); margin-bottom: 12px;">
            <input type="hidden" id="webdavEditId" value="" />

            <div style="margin-bottom: 12px;">
              <label style="display: block; font-weight: 600; margin-bottom: 6px; color: var(--text-primary); font-size: 13px;">目標名稱</label>
              <input type="text" id="webdavName" class="secret-input" placeholder="例如：家庭NAS、雲盤" maxlength="30" style="width: 100%; padding: 10px; border-radius: 6px; border: 1px solid var(--border-primary); background: var(--bg-primary); color: var(--text-primary); font-size: 14px; box-sizing: border-box;" />
            </div>

            <div style="margin-bottom: 12px;">
              <label style="display: block; font-weight: 600; margin-bottom: 6px; color: var(--text-primary); font-size: 13px;">伺服器地址</label>
              <input type="url" id="webdavUrl" class="secret-input" placeholder="https://your-server.com/dav/" style="width: 100%; padding: 10px; border-radius: 6px; border: 1px solid var(--border-primary); background: var(--bg-primary); color: var(--text-primary); font-size: 14px; box-sizing: border-box;" />
            </div>

            <div style="margin-bottom: 12px;">
              <label style="display: block; font-weight: 600; margin-bottom: 6px; color: var(--text-primary); font-size: 13px;">使用者名稱</label>
              <input type="text" id="webdavUsername" class="secret-input" placeholder="請輸入使用者名稱" style="width: 100%; padding: 10px; border-radius: 6px; border: 1px solid var(--border-primary); background: var(--bg-primary); color: var(--text-primary); font-size: 14px; box-sizing: border-box;" />
            </div>

            <div style="margin-bottom: 12px;">
              <label style="display: block; font-weight: 600; margin-bottom: 6px; color: var(--text-primary); font-size: 13px;">密碼</label>
              <input type="password" id="webdavPassword" class="secret-input" placeholder="請輸入密碼" style="width: 100%; padding: 10px; border-radius: 6px; border: 1px solid var(--border-primary); background: var(--bg-primary); color: var(--text-primary); font-size: 14px; box-sizing: border-box;" />
            </div>

            <div style="margin-bottom: 15px;">
              <label style="display: block; font-weight: 600; margin-bottom: 6px; color: var(--text-primary); font-size: 13px;">遠端路徑</label>
              <input type="text" id="webdavPath" class="secret-input" value="/" placeholder="/" style="width: 100%; padding: 10px; border-radius: 6px; border: 1px solid var(--border-primary); background: var(--bg-primary); color: var(--text-primary); font-size: 14px; box-sizing: border-box;" />
            </div>

            <div style="display: flex; gap: 10px; margin-bottom: 8px;">
              <button class="btn btn-info" id="webdavTestBtn" onclick="testWebdavConnection()" style="flex: 1; padding: 10px; font-size: 13px;">測試連線</button>
              <button class="btn btn-primary" id="webdavSaveBtn" onclick="saveWebdavConfig()" style="flex: 1; padding: 10px; font-size: 13px;">儲存</button>
            </div>
            <button class="btn" onclick="hideWebdavForm()" style="width: 100%; padding: 10px; font-size: 13px; background: var(--bg-primary); color: var(--text-secondary); border: 1px solid var(--border-primary);">取消</button>
          </div>
        </div>

        <div class="advanced-info" style="margin-top: 10px; padding: 12px; border-radius: 6px; font-size: 12px; color: var(--text-tertiary); background: var(--bg-secondary); line-height: 1.6;">
          設定 WebDAV 後，每次備份（事件驅動、定時、手動）都會自動推送到所有已啟用的 WebDAV 目標。支援 NextCloud、Alist 等。
        </div>
      </div>

    </div>
  </div>

  <!-- S3 同步設定對話框 -->
  <div id="s3Modal" class="modal fab-modal">
    <div class="modal-content">
      <div class="modal-header">
        <h2>🪣 S3 同步</h2>
        <button class="close-btn" onclick="hideS3Modal()">&times;</button>
      </div>

      <div class="tool-section">
        <!-- 目標列表 -->
        <div id="s3DestinationList" style="margin-bottom: 15px;"></div>

        <!-- 新增按鈕 -->
        <button class="btn btn-primary" id="s3AddBtn" onclick="showS3Form()" style="width: 100%; padding: 10px; font-size: 13px; margin-bottom: 15px;">+ 新增 S3 目標</button>

        <!-- 設定表單（預設隱藏） -->
        <div id="s3FormArea" style="display: none;">
          <div style="padding: 15px; border-radius: 8px; border: 1px solid var(--border-primary); background: var(--bg-secondary); margin-bottom: 12px;">
            <input type="hidden" id="s3EditId" value="" />

            <div style="margin-bottom: 12px;">
              <label style="display: block; font-weight: 600; margin-bottom: 6px; color: var(--text-primary); font-size: 13px;">目標名稱</label>
              <input type="text" id="s3Name" class="secret-input" placeholder="例如：R2備份、MinIO" maxlength="30" style="width: 100%; padding: 10px; border-radius: 6px; border: 1px solid var(--border-primary); background: var(--bg-primary); color: var(--text-primary); font-size: 14px; box-sizing: border-box;" />
            </div>

            <div style="margin-bottom: 12px;">
              <label style="display: block; font-weight: 600; margin-bottom: 6px; color: var(--text-primary); font-size: 13px;">Endpoint</label>
              <input type="url" id="s3Endpoint" class="secret-input" placeholder="https://s3.amazonaws.com" style="width: 100%; padding: 10px; border-radius: 6px; border: 1px solid var(--border-primary); background: var(--bg-primary); color: var(--text-primary); font-size: 14px; box-sizing: border-box;" />
            </div>

            <div style="margin-bottom: 12px;">
              <label style="display: block; font-weight: 600; margin-bottom: 6px; color: var(--text-primary); font-size: 13px;">Bucket</label>
              <input type="text" id="s3Bucket" class="secret-input" placeholder="my-backup-bucket" style="width: 100%; padding: 10px; border-radius: 6px; border: 1px solid var(--border-primary); background: var(--bg-primary); color: var(--text-primary); font-size: 14px; box-sizing: border-box;" />
            </div>

            <div style="margin-bottom: 12px;">
              <label style="display: block; font-weight: 600; margin-bottom: 6px; color: var(--text-primary); font-size: 13px;">Region</label>
              <input type="text" id="s3Region" class="secret-input" value="auto" placeholder="auto" style="width: 100%; padding: 10px; border-radius: 6px; border: 1px solid var(--border-primary); background: var(--bg-primary); color: var(--text-primary); font-size: 14px; box-sizing: border-box;" />
            </div>

            <div style="margin-bottom: 12px;">
              <label style="display: block; font-weight: 600; margin-bottom: 6px; color: var(--text-primary); font-size: 13px;">Access Key ID</label>
              <input type="text" id="s3AccessKeyId" class="secret-input" placeholder="請輸入 Access Key ID" style="width: 100%; padding: 10px; border-radius: 6px; border: 1px solid var(--border-primary); background: var(--bg-primary); color: var(--text-primary); font-size: 14px; box-sizing: border-box;" />
            </div>

            <div style="margin-bottom: 12px;">
              <label style="display: block; font-weight: 600; margin-bottom: 6px; color: var(--text-primary); font-size: 13px;">Secret Access Key</label>
              <input type="password" id="s3SecretAccessKey" class="secret-input" placeholder="請輸入 Secret Access Key" style="width: 100%; padding: 10px; border-radius: 6px; border: 1px solid var(--border-primary); background: var(--bg-primary); color: var(--text-primary); font-size: 14px; box-sizing: border-box;" />
            </div>

            <div style="margin-bottom: 15px;">
              <label style="display: block; font-weight: 600; margin-bottom: 6px; color: var(--text-primary); font-size: 13px;">儲存路徑字首</label>
              <input type="text" id="s3Prefix" class="secret-input" value="" placeholder="2fa-backup/（可選）" style="width: 100%; padding: 10px; border-radius: 6px; border: 1px solid var(--border-primary); background: var(--bg-primary); color: var(--text-primary); font-size: 14px; box-sizing: border-box;" />
            </div>

            <div style="display: flex; gap: 10px; margin-bottom: 8px;">
              <button class="btn btn-info" id="s3TestBtn" onclick="testS3Connection()" style="flex: 1; padding: 10px; font-size: 13px;">測試連線</button>
              <button class="btn btn-primary" id="s3SaveBtn" onclick="saveS3Config()" style="flex: 1; padding: 10px; font-size: 13px;">儲存</button>
            </div>
            <button class="btn" onclick="hideS3Form()" style="width: 100%; padding: 10px; font-size: 13px; background: var(--bg-primary); color: var(--text-secondary); border: 1px solid var(--border-primary);">取消</button>
          </div>
        </div>

        <div class="advanced-info" style="margin-top: 10px; padding: 12px; border-radius: 6px; font-size: 12px; color: var(--text-tertiary); background: var(--bg-secondary); line-height: 1.6;">
          設定 S3 後，每次備份（事件驅動、定時、手動）都會自動推送到所有已啟用的 S3 相容儲存。支援 AWS S3、Cloudflare R2、MinIO、阿里雲 OSS 等。
        </div>
      </div>

    </div>
  </div>

  <!-- OneDrive 同步設定對話框 -->
  <div id="oneDriveModal" class="modal fab-modal">
    <div class="modal-content">
      <div class="modal-header">
        <h2>🗂️ OneDrive 同步</h2>
        <button class="close-btn" onclick="hideOneDriveModal()">&times;</button>
      </div>

      <div class="tool-section">
        <div id="oneDriveOauthWarning" class="advanced-info" style="display:none; margin-bottom: 12px; padding: 12px; border-radius: 6px; font-size: 12px; color: var(--warning-color, #b45309); background: var(--bg-secondary); line-height: 1.6;"></div>

        <div id="oneDriveDestinationList" style="margin-bottom: 15px;"></div>

        <button class="btn btn-primary" id="oneDriveAddBtn" onclick="showOneDriveForm()" style="width: 100%; padding: 10px; font-size: 13px; margin-bottom: 15px;">+ 新增 OneDrive 目標</button>

        <div id="oneDriveFormArea" style="display: none;">
          <div style="padding: 15px; border-radius: 8px; border: 1px solid var(--border-primary); background: var(--bg-secondary); margin-bottom: 12px;">
            <input type="hidden" id="oneDriveEditId" value="" />

            <div style="margin-bottom: 12px;">
              <label style="display: block; font-weight: 600; margin-bottom: 6px; color: var(--text-primary); font-size: 13px;">目標名稱</label>
              <input type="text" id="oneDriveName" class="secret-input" placeholder="例如：工作帳戶、個人帳戶" maxlength="30" style="width: 100%; padding: 10px; border-radius: 6px; border: 1px solid var(--border-primary); background: var(--bg-primary); color: var(--text-primary); font-size: 14px; box-sizing: border-box;" />
            </div>

            <div style="margin-bottom: 15px;">
              <label style="display: block; font-weight: 600; margin-bottom: 6px; color: var(--text-primary); font-size: 13px;">應用目錄子路徑</label>
              <input type="text" id="oneDriveFolderPath" class="secret-input" value="/2FA-Backups" placeholder="/2FA-Backups" style="width: 100%; padding: 10px; border-radius: 6px; border: 1px solid var(--border-primary); background: var(--bg-primary); color: var(--text-primary); font-size: 14px; box-sizing: border-box;" />
            </div>

            <div style="display: flex; gap: 10px; margin-bottom: 8px;">
              <button class="btn btn-info" id="oneDriveAuthorizeBtn" onclick="authorizeOneDriveDest(document.getElementById('oneDriveEditId').value)" style="flex: 1; padding: 10px; font-size: 13px;">儲存並授權</button>
              <button class="btn btn-primary" id="oneDriveSaveBtn" onclick="saveOneDriveConfig()" style="flex: 1; padding: 10px; font-size: 13px;">儲存</button>
            </div>
            <button class="btn" onclick="hideOneDriveForm()" style="width: 100%; padding: 10px; font-size: 13px; background: var(--bg-primary); color: var(--text-secondary); border: 1px solid var(--border-primary);">取消</button>
          </div>
        </div>

        <div class="advanced-info" style="margin-top: 10px; padding: 12px; border-radius: 6px; font-size: 12px; color: var(--text-tertiary); background: var(--bg-secondary); line-height: 1.6;">
          OneDrive 使用 Microsoft Graph 應用專用目錄儲存備份。授權成功後，每次備份都會自動推送到該目錄下的指定子路徑。
        </div>
      </div>

    </div>
  </div>

  <!-- Google Drive 同步設定對話框 -->
  <div id="googleDriveModal" class="modal fab-modal">
    <div class="modal-content">
      <div class="modal-header">
        <h2>📁 Google Drive 同步</h2>
        <button class="close-btn" onclick="hideGoogleDriveModal()">&times;</button>
      </div>

      <div class="tool-section">
        <div id="googleDriveOauthWarning" class="advanced-info" style="display:none; margin-bottom: 12px; padding: 12px; border-radius: 6px; font-size: 12px; color: var(--warning-color, #b45309); background: var(--bg-secondary); line-height: 1.6;"></div>

        <div id="googleDriveDestinationList" style="margin-bottom: 15px;"></div>

        <button class="btn btn-primary" id="googleDriveAddBtn" onclick="showGoogleDriveForm()" style="width: 100%; padding: 10px; font-size: 13px; margin-bottom: 15px;">+ 新增 Google Drive 目標</button>

        <div id="googleDriveFormArea" style="display: none;">
          <div style="padding: 15px; border-radius: 8px; border: 1px solid var(--border-primary); background: var(--bg-secondary); margin-bottom: 12px;">
            <input type="hidden" id="googleDriveEditId" value="" />

            <div style="margin-bottom: 12px;">
              <label style="display: block; font-weight: 600; margin-bottom: 6px; color: var(--text-primary); font-size: 13px;">目標名稱</label>
              <input type="text" id="googleDriveName" class="secret-input" placeholder="例如：主備份盤、個人盤" maxlength="30" style="width: 100%; padding: 10px; border-radius: 6px; border: 1px solid var(--border-primary); background: var(--bg-primary); color: var(--text-primary); font-size: 14px; box-sizing: border-box;" />
            </div>

            <div style="margin-bottom: 15px;">
              <label style="display: block; font-weight: 600; margin-bottom: 6px; color: var(--text-primary); font-size: 13px;">備份目錄</label>
              <input type="text" id="googleDriveFolderPath" class="secret-input" value="/2FA-Backups" placeholder="/2FA-Backups" style="width: 100%; padding: 10px; border-radius: 6px; border: 1px solid var(--border-primary); background: var(--bg-primary); color: var(--text-primary); font-size: 14px; box-sizing: border-box;" />
            </div>

            <div style="display: flex; gap: 10px; margin-bottom: 8px;">
              <button class="btn btn-info" id="googleDriveAuthorizeBtn" onclick="authorizeGoogleDriveDest(document.getElementById('googleDriveEditId').value)" style="flex: 1; padding: 10px; font-size: 13px;">儲存並授權</button>
              <button class="btn btn-primary" id="googleDriveSaveBtn" onclick="saveGoogleDriveConfig()" style="flex: 1; padding: 10px; font-size: 13px;">儲存</button>
            </div>
            <button class="btn" onclick="hideGoogleDriveForm()" style="width: 100%; padding: 10px; font-size: 13px; background: var(--bg-primary); color: var(--text-secondary); border: 1px solid var(--border-primary);">取消</button>
          </div>
        </div>

        <div class="advanced-info" style="margin-top: 10px; padding: 12px; border-radius: 6px; font-size: 12px; color: var(--text-tertiary); background: var(--bg-secondary); line-height: 1.6;">
          Google Drive 授權成功後，會自動在你的個人網盤目錄下建立並更新備份檔案。推送失敗不會影響本地備份。
        </div>
      </div>

    </div>
  </div>

  <!-- 設定對話框 -->
  <div id="settingsModal" class="modal fab-modal-lg">
    <div class="modal-content settings-modal-content">
      <div class="modal-header">
        <h2>設定</h2>
        <button class="close-btn" onclick="hideSettingsModal()">&times;</button>
      </div>
      <div class="settings-layout">
        <div class="settings-tabs">
          <div class="settings-tab active" data-tab="security" onclick="switchSettingsTab('security')">
            <span class="settings-tab-icon">🔒</span>
            <span class="settings-tab-text">帳戶安全</span>
          </div>
          <div class="settings-tab" data-tab="sync" onclick="switchSettingsTab('sync')">
            <span class="settings-tab-icon">☁️</span>
            <span class="settings-tab-text">同步設定</span>
          </div>
          <div class="settings-tab" data-tab="preferences" onclick="switchSettingsTab('preferences')">
            <span class="settings-tab-icon">🎨</span>
            <span class="settings-tab-text">偏好設定</span>
          </div>
        </div>
        <div class="settings-content">
          <!-- 帳戶安全面板 -->
          <div class="settings-panel active" data-panel="security">
            <div class="settings-section">
              <h3 class="settings-section-title">修改密碼</h3>
              <div class="settings-form">
                <div class="settings-field">
                  <label>當前密碼</label>
                  <input type="password" id="settingsCurrentPassword" placeholder="請輸入當前密碼" autocomplete="current-password" />
                </div>
                <div class="settings-field">
                  <label>新密碼</label>
                  <input type="password" id="settingsNewPassword" placeholder="請輸入新密碼" autocomplete="new-password" />
                </div>
                <div class="settings-field">
                  <label>確認新密碼</label>
                  <input type="password" id="settingsConfirmPassword" placeholder="請再次輸入新密碼" autocomplete="new-password" />
                </div>
                <div id="changePasswordResult" class="change-password-result" style="display: none;"></div>
                <button class="btn btn-primary" id="changePasswordBtn" onclick="changePassword()" style="width: 100%; padding: 10px; font-size: 14px; border-radius: 8px;">修改密碼</button>
              </div>
            </div>
            <div class="settings-divider"></div>
            <div class="settings-section">
              <h3 class="settings-section-title">退出登入</h3>
              <p class="settings-desc">退出當前帳戶，需要重新輸入密碼登入。</p>
              <button class="btn btn-danger" onclick="logout()" style="width: 100%; padding: 10px; font-size: 14px; border-radius: 8px;">退出登入</button>
            </div>
          </div>

          <!-- 同步設定面板 -->
          <div class="settings-panel" data-panel="sync">
            <div class="settings-section">
              <div class="sync-card" onclick="openWebdavFromSettings()">
                <div class="sync-card-header">
                  <div class="sync-card-info">
                    <span class="sync-card-icon">☁️</span>
                    <div>
                      <div class="sync-card-title">WebDAV 同步</div>
                      <div class="sync-card-desc">自動推送備份到 WebDAV 伺服器</div>
                    </div>
                  </div>
                  <span id="settingsWebdavStatus" class="sync-status not-configured">未設定</span>
                </div>
              </div>
            </div>
            <div class="settings-section">
              <div class="sync-card" onclick="openS3FromSettings()">
                <div class="sync-card-header">
                  <div class="sync-card-info">
                    <span class="sync-card-icon">🪣</span>
                    <div>
                      <div class="sync-card-title">S3 同步</div>
                      <div class="sync-card-desc">自動推送備份到 S3 相容儲存</div>
                    </div>
                  </div>
                  <span id="settingsS3Status" class="sync-status not-configured">未設定</span>
                </div>
              </div>
            </div>
            <div class="settings-section">
              <div class="sync-card" onclick="openOneDriveFromSettings()">
                <div class="sync-card-header">
                  <div class="sync-card-info">
                    <span class="sync-card-icon">🗂️</span>
                    <div>
                      <div class="sync-card-title">OneDrive 同步</div>
                      <div class="sync-card-desc">自動推送備份到 Microsoft OneDrive</div>
                    </div>
                  </div>
                  <span id="settingsOneDriveStatus" class="sync-status not-configured">未設定</span>
                </div>
              </div>
            </div>
            <div class="settings-section">
              <div class="sync-card" onclick="openGoogleDriveFromSettings()">
                <div class="sync-card-header">
                  <div class="sync-card-info">
                    <span class="sync-card-icon">📁</span>
                    <div>
                      <div class="sync-card-title">Google Drive 同步</div>
                      <div class="sync-card-desc">自動推送備份到 Google Drive</div>
                    </div>
                  </div>
                  <span id="settingsGoogleDriveStatus" class="sync-status not-configured">未設定</span>
                </div>
              </div>
            </div>
            <div class="settings-info-box">
              設定同步後，每次備份（事件驅動、定時、手動）都會自動推送到遠端儲存。推送失敗不影響本地備份。
            </div>
          </div>

          <!-- 偏好設定面板 -->
          <div class="settings-panel" data-panel="preferences">
            <div class="settings-section">
              <h3 class="settings-section-title">主題模式</h3>
              <div class="theme-options">
                <label class="theme-option">
                  <input type="radio" name="settingsTheme" value="light" onchange="applyThemeFromSettings('light')" />
                  <span class="theme-option-label">☀️ 淺色模式</span>
                </label>
                <label class="theme-option">
                  <input type="radio" name="settingsTheme" value="dark" onchange="applyThemeFromSettings('dark')" />
                  <span class="theme-option-label">🌙 深色模式</span>
                </label>
                <label class="theme-option">
                  <input type="radio" name="settingsTheme" value="auto" onchange="applyThemeFromSettings('auto')" />
                  <span class="theme-option-label">🌓 跟隨系統</span>
                </label>
              </div>
            </div>
            <div class="settings-divider"></div>
            <div class="settings-section">
              <h3 class="settings-section-title">批次匯出和備份匯出偏好格式</h3>
              <p class="settings-desc">設定批次匯出和“匯出備份”共用的預設格式。它會影響這兩個匯出彈窗的預設操作，也會用於新建立的手動備份、自動備份和遠端自動備份檔案。</p>
              <select id="settingsDefaultExportFormat" class="settings-select" onchange="saveDefaultExportFormat()">
                <option value="json">JSON</option>
                <option value="txt">TXT 文本</option>
                <option value="csv">CSV 表格</option>
                <option value="html">HTML 網頁</option>
              </select>
            </div>
            <div class="settings-divider"></div>
            <div class="settings-section">
              <h3 class="settings-section-title">登入有效期</h3>
              <p class="settings-desc">設定登入後 Token 的有效天數，修改後下次登入生效。</p>
              <div class="settings-inline-group">
                <input type="number" id="settingsJwtExpiryDays" class="settings-input" min="1" max="365" value="30" />
                <span class="settings-unit">天</span>
                <button class="btn btn-sm" onclick="saveJwtExpiryDays()">儲存</button>
              </div>
              <p id="settingsJwtExpiryResult" class="settings-result" style="display:none;"></p>
            </div>
            <div class="settings-divider"></div>
            <div class="settings-section">
              <h3 class="settings-section-title">備份保留數量</h3>
              <p class="settings-desc">設定自動清理時最多保留的備份數量，設為 0 表示不限制。</p>
              <div class="settings-inline-group">
                <input type="number" id="settingsMaxBackups" class="settings-input" min="0" max="1000" value="100" />
                <span class="settings-unit">條</span>
                <button class="btn btn-sm" onclick="saveMaxBackups()">儲存</button>
              </div>
              <p id="settingsMaxBackupsResult" class="settings-result" style="display:none;"></p>
            </div>
            <div class="settings-divider"></div>
            <div class="settings-section" id="settingsPwaSection">
              <h3 class="settings-section-title">安裝到桌面</h3>
              <p class="settings-desc">以應用形式將 2FA Manager 新增到主螢幕或桌面，支援離線訪問。</p>
              <button class="btn btn-primary btn-sm" id="settingsPwaInstallBtn" onclick="triggerPwaInstallFromSettings()" title="暫不可用（瀏覽器未觸發安裝提示）" disabled>📱 安裝到桌面</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>

  <!-- QR 碼對話框 -->
  <div id="qrModal" class="modal" style="display: none;">
    <div class="modal-content">
      <div class="modal-header">
        <h2 id="qrTitle">QR 碼</h2>
        <button class="close-btn" onclick="hideQRModal()">&times;</button>
      </div>

      <div class="qr-subtitle-section">
        <p id="qrSubtitle">掃描此QR 碼匯入到其他2FA應用</p>
      </div>

      <div class="qr-code-container">
        <!-- QR 碼將在這裡動態生成 -->
      </div>

      <div class="qr-info">
        💡 使用任意2FA應用掃描QR 碼即可新增此帳戶<br>
        支援：Google Authenticator、Microsoft Authenticator、Authy等
      </div>
    </div>
  </div>

      <!-- 中間提示元件 -->
  <div id="centerToast" class="center-toast">
    <div class="toast-content">
      <div class="toast-icon">✅</div>
      <div class="toast-message">驗證碼已複製到剪貼簿</div>
    </div>
  </div>

  <!-- 匯出格式選擇對話框 -->
  <div id="exportFormatModal" class="modal fab-modal">
    <div class="modal-content export-modal-compact">
      <div class="modal-header">
        <h2>選擇匯出格式</h2>
        <button class="close-btn" onclick="hideExportFormatModal()">&times;</button>
      </div>

      <div class="export-summary">
        <span class="export-count">共 <strong id="exportCount">0</strong> 個金鑰</span>
        <div class="export-sort-wrapper">
          <span class="export-sort-label">匯出順序</span>
          <select id="exportSortOrder" class="export-sort-select">
            <option value="index-asc">最早新增</option>
            <option value="index-desc">最晚新增</option>
            <option value="name-asc">服務名稱 A-Z</option>
            <option value="name-desc">服務名稱 Z-A</option>
            <option value="account-asc">帳戶名稱 A-Z</option>
            <option value="account-desc">帳戶名稱 Z-A</option>
          </select>
        </div>
        <button id="exportUseDefaultBtn" class="btn btn-sm" onclick="exportUsingDefaultFormat()" style="margin-left: auto;">按預設格式匯出</button>
      </div>

      <!-- 通用格式 -->
      <div class="format-section">
        <div class="format-section-title">通用格式</div>
        <div class="format-grid">
          <div class="format-card" onclick="selectExportFormat('txt')">
            <span class="format-icon">🔓</span>
            <span class="format-name">OTPAuth</span>
            <span class="format-ext">.txt</span>
            <span class="format-compat">通用</span>
          </div>
          <div class="format-card" onclick="selectExportFormat('json')">
            <span class="format-icon">🔓</span>
            <span class="format-name">JSON</span>
            <span class="format-ext">.json</span>
            <span class="format-compat">通用</span>
          </div>
          <div class="format-card" onclick="selectExportFormat('csv')">
            <span class="format-icon">🔓</span>
            <span class="format-name">CSV</span>
            <span class="format-ext">.csv</span>
            <span class="format-compat">Excel</span>
          </div>
          <div class="format-card" onclick="selectExportFormat('html')">
            <span class="format-icon">🔓</span>
            <span class="format-name">HTML</span>
            <span class="format-ext">.html</span>
            <span class="format-compat">列印/掃碼</span>
          </div>
        </div>
      </div>

      <!-- 驗證器應用 -->
      <div class="format-section">
        <div class="format-section-title">驗證器應用</div>
        <div class="format-grid">
          <div class="format-card" onclick="selectExportFormat('google')">
            <span class="format-icon">🔓</span>
            <span class="format-name">Google</span>
            <span class="format-ext">遷移</span>
            <span class="format-compat">iOS/Android</span>
          </div>
          <div class="format-card" onclick="selectExportFormat('2fas')">
            <span class="format-icon">🔓</span>
            <span class="format-name">2FAS</span>
            <span class="format-ext">.2fas</span>
            <span class="format-compat">iOS/Android</span>
          </div>
          <div class="format-card" onclick="selectExportFormat('aegis-multi')">
            <span class="format-icon">🛡️</span>
            <span class="format-name">Aegis</span>
            <span class="format-ext">⚙️ 多種格式</span>
            <span class="format-compat">Android</span>
          </div>
          <div class="format-card" onclick="selectExportFormat('andotp')">
            <span class="format-icon">🔓</span>
            <span class="format-name">andOTP</span>
            <span class="format-ext">.json</span>
            <span class="format-compat">Android</span>
          </div>
          <div class="format-card" onclick="selectExportFormat('authpro-multi')">
            <span class="format-icon">🛡️</span>
            <span class="format-name">Auth Pro</span>
            <span class="format-ext">⚙️ 多種格式</span>
            <span class="format-compat">全平臺</span>
          </div>
          <div class="format-card" onclick="selectExportFormat('bitwarden-auth-multi')">
            <span class="format-icon">🛡️</span>
            <span class="format-name">Bitwarden Auth</span>
            <span class="format-ext">⚙️ 多種格式</span>
            <span class="format-compat">全平臺</span>
          </div>
          <div class="format-card" onclick="selectExportFormat('ente-auth')">
            <span class="format-icon">🔓</span>
            <span class="format-name">Ente Auth</span>
            <span class="format-ext">.txt</span>
            <span class="format-compat">iOS/Android</span>
          </div>
          <div class="format-card" onclick="selectExportFormat('freeotp')">
            <span class="format-icon">🔐</span>
            <span class="format-name">FreeOTP</span>
            <span class="format-ext">.xml</span>
            <span class="format-compat">Android</span>
          </div>
          <div class="format-card" onclick="selectExportFormat('freeotp-plus-multi')">
            <span class="format-icon">🛡️</span>
            <span class="format-name">FreeOTP+</span>
            <span class="format-ext">⚙️ 多種格式</span>
            <span class="format-compat">Android</span>
          </div>
          <div class="format-card" onclick="selectExportFormat('lastpass')">
            <span class="format-icon">🔓</span>
            <span class="format-name">LastPass</span>
            <span class="format-ext">.json</span>
            <span class="format-compat">iOS/Android</span>
          </div>
          <div class="format-card" onclick="selectExportFormat('proton')">
            <span class="format-icon">🔓</span>
            <span class="format-name">Proton</span>
            <span class="format-ext">.json</span>
            <span class="format-compat">iOS/Android</span>
          </div>
          <div class="format-card" onclick="selectExportFormat('totp-auth')">
            <span class="format-icon">🔐</span>
            <span class="format-name">TOTP Auth</span>
            <span class="format-ext">.encrypt</span>
            <span class="format-compat">Android</span>
          </div>
          <div class="format-card" onclick="selectExportFormat('winauth')">
            <span class="format-icon">🔓</span>
            <span class="format-name">WinAuth</span>
            <span class="format-ext">.txt</span>
            <span class="format-compat">Windows</span>
          </div>
        </div>
      </div>

      <!-- 格式說明（可摺疊） -->
      <details class="format-details">
        <summary>💡 檢視格式說明與相容性</summary>
        <div class="format-help-content">
          <p><strong>OTPAuth</strong> 標準 URI 格式 → Google/Microsoft/Authy/Aegis/2FAS/andOTP/FreeOTP/Ente Auth/WinAuth 等</p>
          <p><strong>JSON</strong> 結構化資料 → 本應用、程式處理</p>
          <p><strong>CSV</strong> 表格格式 → Excel/Numbers/Google Sheets、本應用</p>
          <p><strong>HTML</strong> 優先內嵌QR 碼 → 瀏覽器檢視、列印存檔、掃碼匯入；大批次時會保留表格與可恢復資料但不嵌入QR 碼</p>
          <p><strong>Google</strong> 遷移QR 碼 → Google Authenticator、支援掃碼的驗證器</p>
          <p><strong>Aegis</strong> → Aegis Authenticator (Android)</p>
          <p><strong>2FAS</strong> → 2FAS (iOS/Android)</p>
          <p><strong>andOTP</strong> → andOTP (Android)、Aegis</p>
          <p><strong>FreeOTP</strong> 加密備份 → FreeOTP (Android)</p>
          <p><strong>FreeOTP+</strong> → FreeOTP+ (Android)</p>
          <p><strong>TOTP Auth</strong> 加密備份 → TOTP Authenticator (Android)</p>
          <p><strong>LastPass</strong> → LastPass Authenticator</p>
          <p><strong>Proton</strong> → Proton Authenticator</p>
          <p><strong>Auth Pro</strong> → Authenticator Pro (Stratum)</p>
          <p><strong>Bitwarden Auth</strong> → Bitwarden Authenticator</p>
          <p><strong>Ente Auth</strong> 標準 OTPAuth 格式 → Ente Auth (iOS/Android)</p>
          <p><strong>WinAuth</strong> 標準 OTPAuth 格式 → WinAuth (Windows)</p>
          <p><strong>Aegis TXT</strong> 標準 OTPAuth 格式 → Aegis Authenticator (Android)</p>
          <p><strong>Auth Pro TXT</strong> 標準 OTPAuth 格式 → Authenticator Pro (全平臺)</p>
          <p><strong>FreeOTP TXT</strong> 標準 OTPAuth 格式 → FreeOTP/FreeOTP+ (Android)</p>
        </div>
      </details>
    </div>
  </div>

  <!-- 二級格式選擇對話框 -->
  <div id="subFormatModal" class="modal fab-modal-sm">
    <div class="modal-content sub-format-modal">
      <div class="modal-header">
        <h2 id="subFormatTitle">選擇匯出格式</h2>
        <button class="close-btn" onclick="hideSubFormatModal()">&times;</button>
      </div>
      <div class="sub-format-list" id="subFormatList">
        <!-- 動態生成格式選項 -->
      </div>
    </div>
  </div>

  <!-- FreeOTP 原版匯出密碼對話框 -->
  <div id="freeotpExportModal" class="modal fab-modal-sm">
    <div class="modal-content">
      <div class="modal-header">
        <h2>🔒 FreeOTP 加密匯出</h2>
        <button class="close-btn" onclick="hideFreeOTPExportModal()">&times;</button>
      </div>

      <div style="margin-bottom: 20px; padding: 15px; background: var(--bg-secondary); border-radius: 8px; font-size: 14px;">
        <p style="margin: 0 0 10px 0; color: var(--text-primary);">
          📱 <strong>匯出 <span id="freeotpExportCount">0</span> 個金鑰到 FreeOTP</strong>
        </p>
        <p style="margin: 0; font-size: 13px; color: var(--text-secondary);">
          設定加密密碼保護您的備份檔案。<br>
          匯入到 FreeOTP 時需要輸入相同的密碼。
        </p>
      </div>

      <div class="form-group">
        <label for="freeotpExportPassword">加密密碼</label>
        <input type="password" id="freeotpExportPassword" class="form-control" placeholder="輸入加密密碼" autocomplete="new-password">
      </div>

      <div class="form-actions">
        <button type="button" class="btn btn-secondary" onclick="hideFreeOTPExportModal()">取消</button>
        <button type="button" class="btn btn-primary" onclick="executeFreeOTPExport()">🔐 加密匯出</button>
      </div>
    </div>
  </div>

  <!-- TOTP Authenticator 匯出密碼對話框 -->
  <div id="totpAuthExportModal" class="modal fab-modal-sm">
    <div class="modal-content">
      <div class="modal-header">
        <h2>⏱️ TOTP Authenticator 加密匯出</h2>
        <button class="close-btn" onclick="hideTOTPAuthExportModal()">&times;</button>
      </div>

      <div style="margin-bottom: 20px; padding: 15px; background: var(--bg-secondary); border-radius: 8px; font-size: 14px;">
        <p style="margin: 0 0 10px 0; color: var(--text-primary);">
          📱 <strong>匯出 <span id="totpAuthExportCount">0</span> 個金鑰到 TOTP Authenticator</strong>
        </p>
        <p style="margin: 0; font-size: 13px; color: var(--text-secondary);">
          設定加密密碼保護您的備份檔案。<br>
          匯入到 TOTP Authenticator 時需要輸入相同的密碼。
        </p>
      </div>

      <div class="form-group">
        <label for="totpAuthExportPassword">加密密碼</label>
        <input type="password" id="totpAuthExportPassword" class="form-control" placeholder="輸入加密密碼" autocomplete="new-password">
      </div>

      <div class="form-actions">
        <button type="button" class="btn btn-secondary" onclick="hideTOTPAuthExportModal()">取消</button>
        <button type="button" class="btn btn-primary" onclick="executeTOTPAuthExport()">🔐 加密匯出</button>
      </div>
    </div>
  </div>

  <!-- 備份匯出格式選擇對話框 -->
  <div id="backupExportFormatModal" class="modal fab-modal">
    <div class="modal-content">
      <div class="modal-header">
        <h2>📤 選擇備份匯出格式</h2>
        <button class="close-btn" onclick="hideBackupExportFormatModal()">&times;</button>
      </div>

      <div class="export-instructions" style="margin-bottom: 20px; padding: 15px; background: var(--bg-secondary); border-radius: 8px; font-size: 14px;">
        <p style="margin: 0; color: var(--text-primary);">
          💡 <strong>匯出選中的備份檔案</strong><br>
          <small style="color: var(--text-secondary);">請選擇您需要的匯出格式，不同格式適用於不同的場景。設定頁中的預設匯出格式也會用於新建立的備份檔案和遠端自動備份。</small>
        </p>
        <div style="display: flex; justify-content: flex-end; margin-top: 12px;">
          <button id="backupUseDefaultBtn" class="btn btn-sm" onclick="exportSelectedBackupUsingDefaultFormat()">按預設格式匯出</button>
        </div>
      </div>

      <div class="export-formats">
        <div class="format-option" onclick="selectBackupExportFormat('txt')" style="cursor: pointer; padding: 15px; margin-bottom: 12px; border: 2px solid var(--border-primary); border-radius: 8px; transition: all 0.2s; background: var(--bg-primary);" onmouseover="this.style.borderColor='#4CAF50'; this.style.background='var(--bg-hover)'" onmouseout="this.style.borderColor='var(--border-primary)'; this.style.background='var(--bg-primary)'">
          <div style="display: flex; align-items: center; gap: 15px;">
            <div style="font-size: 32px;">📝</div>
            <div style="flex: 1;">
              <div style="font-weight: 600; font-size: 16px; margin-bottom: 4px; color: var(--text-primary);">OTPAuth 文本格式</div>
              <div style="font-size: 13px; color: var(--text-secondary);">標準 otpauth:// URLs，相容大多數2FA應用</div>
              <div style="font-size: 12px; color: var(--success); margin-top: 4px;">✓ Google Authenticator · Authy · Microsoft Authenticator</div>
            </div>
          </div>
        </div>

        <div class="format-option" onclick="selectBackupExportFormat('json')" style="cursor: pointer; padding: 15px; margin-bottom: 12px; border: 2px solid var(--border-primary); border-radius: 8px; transition: all 0.2s; background: var(--bg-primary);" onmouseover="this.style.borderColor='#4CAF50'; this.style.background='var(--bg-hover)'" onmouseout="this.style.borderColor='var(--border-primary)'; this.style.background='var(--bg-primary)'">
          <div style="display: flex; align-items: center; gap: 15px;">
            <div style="font-size: 32px;">📋</div>
            <div style="flex: 1;">
              <div style="font-weight: 600; font-size: 16px; margin-bottom: 4px; color: var(--text-primary);">JSON 資料格式</div>
              <div style="font-size: 13px; color: var(--text-secondary);">包含完整資訊的結構化資料，適合程式處理</div>
              <div style="font-size: 12px; color: var(--info); margin-top: 4px;">✓ 完整資料 · 易於解析 · 支援後設資料</div>
            </div>
          </div>
        </div>

        <div class="format-option" onclick="selectBackupExportFormat('csv')" style="cursor: pointer; padding: 15px; margin-bottom: 12px; border: 2px solid var(--border-primary); border-radius: 8px; transition: all 0.2s; background: var(--bg-primary);" onmouseover="this.style.borderColor='#4CAF50'; this.style.background='var(--bg-hover)'" onmouseout="this.style.borderColor='var(--border-primary)'; this.style.background='var(--bg-primary)'">
          <div style="display: flex; align-items: center; gap: 15px;">
            <div style="font-size: 32px;">📊</div>
            <div style="flex: 1;">
              <div style="font-weight: 600; font-size: 16px; margin-bottom: 4px; color: var(--text-primary);">CSV 表格格式</div>
              <div style="font-size: 13px; color: var(--text-secondary);">可用 Excel、Numbers 開啟，方便檢視和編輯</div>
              <div style="font-size: 12px; color: var(--warning); margin-top: 4px;">✓ Excel · Numbers · Google Sheets</div>
            </div>
          </div>
        </div>

        <div class="format-option" onclick="selectBackupExportFormat('html')" style="cursor: pointer; padding: 15px; margin-bottom: 12px; border: 2px solid var(--border-primary); border-radius: 8px; transition: all 0.2s; background: var(--bg-primary);" onmouseover="this.style.borderColor='#4CAF50'; this.style.background='var(--bg-hover)'" onmouseout="this.style.borderColor='var(--border-primary)'; this.style.background='var(--bg-primary)'">
          <div style="display: flex; align-items: center; gap: 15px;">
            <div style="font-size: 32px;">🌐</div>
            <div style="flex: 1;">
              <div style="font-weight: 600; font-size: 16px; margin-bottom: 4px; color: var(--text-primary);">HTML 網頁格式</div>
              <div style="font-size: 13px; color: var(--text-secondary);">優先生成內嵌QR 碼的獨立網頁，條目過多時會自動保留表格和可恢復資料</div>
              <div style="font-size: 12px; color: var(--danger); margin-top: 4px;">✓ 優先內嵌QR 碼 · 美觀排版 · 可列印</div>
            </div>
          </div>
        </div>
      </div>

      <div class="form-actions" style="margin-top: 20px; padding-top: 20px; border-top: 1px solid var(--border-primary);">
        <button type="button" class="btn btn-secondary" onclick="hideBackupExportFormatModal()" style="padding: 12px 24px; font-size: 14px;">取消</button>
      </div>
    </div>
  </div>

  <!-- 登入對話框 -->
  <div id="loginModal" class="modal login-modal">
    <div class="modal-content login-modal-content">
      <h2 class="login-modal-title">🔐 身份驗證</h2>
      <p class="login-modal-description">
        請輸入密碼以管理金鑰<br>
        <small class="login-modal-hint">或點選"取消"使用 OTP 生成功能</small>
      </p>
      <div class="form-group">
        <label for="loginToken">密碼</label>
        <div class="login-password-wrapper">
          <input type="password" id="loginToken" placeholder="請輸入您的密碼" autocomplete="current-password" name="password">
          <button
            type="button"
            id="loginPasswordToggle"
            class="login-password-toggle"
            onclick="toggleLoginPasswordVisibility()"
            aria-label="顯示密碼"
            title="顯示密碼"
          >
            <svg
              class="login-password-icon login-password-icon-show"
              viewBox="0 0 24 24"
              aria-hidden="true"
              focusable="false"
            >
              <path
                d="M12 5C7 5 2.7 8.1 1 12c1.7 3.9 6 7 11 7s9.3-3.1 11-7c-1.7-3.9-6-7-11-7Zm0 11.5A4.5 4.5 0 1 1 12 7a4.5 4.5 0 0 1 0 9.5Z"
                fill="currentColor"
              />
              <circle cx="12" cy="12" r="2.5" fill="currentColor" />
            </svg>
            <svg
              class="login-password-icon login-password-icon-hide"
              viewBox="0 0 24 24"
              aria-hidden="true"
              focusable="false"
            >
              <path
                d="M3.3 4.7 2 6l3.1 3.1A13.7 13.7 0 0 0 1 12c1.7 3.9 6 7 11 7 2 0 3.9-.5 5.5-1.3L20.7 21l1.3-1.3L3.3 4.7Zm8.7 12.3c-2.8 0-5-2.2-5-5 0-.8.2-1.6.5-2.3l6.8 6.8c-.7.3-1.5.5-2.3.5Zm0-10c5 0 9.3 3.1 11 7a12 12 0 0 1-3.9 4.7l-2-2a5 5 0 0 0-6.8-6.8l-2-2C9.5 7.3 10.7 7 12 7Z"
                fill="currentColor"
              />
            </svg>
          </button>
        </div>
        <div class="login-modal-hint">
          提示：輸入您設定的密碼
        </div>
      </div>
      <div class="button-group login-modal-actions">
        <button onclick="window.location.href='/otp'" class="btn btn-secondary login-modal-cancel-btn">
          取消
        </button>
        <button onclick="handleLoginSubmit()" class="btn btn-primary login-modal-submit-btn">
          登入
        </button>
      </div>
      <div id="loginError" class="login-modal-error"></div>
    </div>
  </div>

  <!-- 頁面底部連結 -->
  <footer class="page-footer">
    <div class="footer-content">
      <div class="footer-links">
        <a href="https://github.com/wuzf/2fa" target="_blank" rel="noopener noreferrer" class="footer-link">
          <svg class="github-icon" viewBox="0 0 16 16" width="16" height="16" fill="currentColor">
            <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"></path>
          </svg>
          GitHub
        </a>
        <span class="footer-separator">•</span>
        <a href="https://github.com/wuzf/2fa/issues" target="_blank" rel="noopener noreferrer" class="footer-link">
          反饋問題
        </a>
        <span class="footer-separator">•</span>
        <a href="https://github.com/wuzf/2fa/blob/main/README.md" target="_blank" rel="noopener noreferrer" class="footer-link">
          使用文件
        </a>
      </div>
      <div class="footer-info">
        Made with ❤️ by <a href="https://github.com/wuzf" target="_blank" rel="noopener noreferrer" class="footer-link">wuzf</a>
      </div>
    </div>
  </footer>

  <!-- 固定懸浮按鈕組 -->
  <!-- 操作選單按鈕 -->
  <div class="action-menu-float">
    <button class="main-action-button" id="mainActionBtn" onclick="toggleActionMenu()" title="操作選單">
      ➕
    </button>

    <div class="action-submenu" id="actionSubmenu">
      <div class="submenu-item" onclick="showQRScanner(); closeActionMenu();">
        <span class="item-icon">📷</span>
        <span class="item-text">掃QR 碼</span>
      </div>
      <div class="submenu-item" onclick="showAddModal(); closeActionMenu();">
        <span class="item-icon">➕</span>
        <span class="item-text">手動新增</span>
      </div>
      <div class="submenu-item" onclick="showImportModal(); closeActionMenu();">
        <span class="item-icon">📥</span>
        <span class="item-text">批次匯入</span>
      </div>
      <div class="submenu-item" onclick="exportAllSecrets(); closeActionMenu();">
        <span class="item-icon">📤</span>
        <span class="item-text">批次匯出</span>
      </div>
      <div class="submenu-item" onclick="showRestoreModal(); closeActionMenu();">
        <span class="item-icon">🔄</span>
        <span class="item-text">還原設定</span>
      </div>
      <div class="submenu-item" onclick="showToolsModal(); closeActionMenu();">
        <span class="item-icon">🔧</span>
        <span class="item-text">實用工具</span>
      </div>
      <div class="submenu-item" onclick="showSettingsModal(); closeActionMenu();">
        <span class="item-icon">⚙️</span>
        <span class="item-text">系統設定</span>
      </div>
    </div>
  </div>

`;
}

/**
 * JavaScript指令碼部分 - 引用外部指令碼檔案
 * @param {boolean} lazyLoad - 是否啟用懶載入模式
 */
function getHTMLScripts(lazyLoad = true) {
	const scriptContent = getInlineScripts(lazyLoad);
	// 🔄 使用 CDN 作為主要來源（Service Worker 會自動快取）
	// jsQR 用於QR 碼掃描，qrcode-generator 用於QR 碼生成
	return (
		'<script src="https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.min.js" crossorigin="anonymous"></script>\n<script src="https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js" crossorigin="anonymous"></script>\n<script>\n' +
		scriptContent +
		'\n</script>'
	);
}

/**
 * HTML結束部分
 */
function getHTMLEnd() {
	return `</body>
</html>`;
}

/**
 * 取得內聯JavaScript程式碼
 * @param {boolean} lazyLoad - 是否啟用懶載入（true=核心模組，false=完整模組）
 */
function getInlineScripts(lazyLoad = true) {
	if (lazyLoad) {
		console.log('📦 程式碼分割模式：僅載入核心模組');
		return getCoreScripts();
	} else {
		console.log('📦 傳統模式：載入完整模組');
		return getScripts();
	}
}
