/**
 * Core 核心業務邏輯模組
 * 包含金鑰管理、OTP生成、QR 碼、備份等所有核心功能
 */

import { SERVICE_LOGOS } from '../config/serviceLogos.js';

/**
 * 取得 Core 相關程式碼
 * @returns {string} Core JavaScript 程式碼
 */
export function getCoreCode() {
	// 將 SERVICE_LOGOS 設定序列化為客戶端程式碼
	const serviceLogosJSON = JSON.stringify(SERVICE_LOGOS, null, 2);

	return `    // ========== Service Logos 設定 ==========
    // 服務名稱到域名的對映資料（從 serviceLogos.js 匯入）
    const SERVICE_LOGOS = ${serviceLogosJSON};

    // ========== Service Logo 處理邏輯（唯一實現） ==========
    // 注意：邏輯只在客戶端實現，伺服器端的 serviceLogos.js 只是純資料設定

    /**
     * 將服務名拆分為單詞陣列（處理空格、連字元、點號等分隔符）
     * @param {string} text - 文本
     * @returns {string[]} 單詞陣列
     */
    function splitWords(text) {
      // 將連字元放在字元類最後，避免被解析為範圍運算子
      return text.toLowerCase().trim().split(/[\\\\s._-]+/).filter(Boolean);
    }

    /**
     * 檢查 keyWords 是否是 serviceWords 的連續子序列
     * 例如：['google', 'drive'] 匹配 ['google', 'drive', 'backup']
     * @param {string[]} serviceWords - 服務名單詞陣列
     * @param {string[]} keyWords - 鍵名單詞陣列
     * @returns {boolean} 是否匹配
     */
    function isWordSequenceMatch(serviceWords, keyWords) {
      if (keyWords.length > serviceWords.length) return false;

      for (let i = 0; i <= serviceWords.length - keyWords.length; i++) {
        let match = true;
        for (let j = 0; j < keyWords.length; j++) {
          if (serviceWords[i + j] !== keyWords[j]) {
            match = false;
            break;
          }
        }
        if (match) return true;
      }
      return false;
    }

    /**
     * 根據服務名稱取得對應的 logo URL
     * @param {string} serviceName - 服務名稱
     * @returns {string|null} Logo URL 或 null
     */
    function getServiceLogo(serviceName) {
      if (!serviceName) return null;

      const normalizedName = serviceName.toLowerCase().trim();

      // 1. 精確匹配（最快）
      if (SERVICE_LOGOS[normalizedName]) {
        return \`/api/favicon/\${SERVICE_LOGOS[normalizedName]}\`;
      }

      // 2. 單詞序列匹配（處理 "Google Drive Backup" 匹配 "google drive" 等場景）
      const serviceWords = splitWords(serviceName);

      for (const [key, domain] of Object.entries(SERVICE_LOGOS)) {
        const keyWords = splitWords(key);

        // 檢查 key 的單詞是否作為連續子序列出現在服務名中
        if (isWordSequenceMatch(serviceWords, keyWords)) {
          return \`/api/favicon/\${domain}\`;
        }
      }

      // 3. 未找到匹配，返回 null（將顯示首字母圖示）
      return null;
    }

    // ========== 原有函式 ==========

    // 客戶端驗證Base32金鑰格式
    function validateBase32(secret) {
      const base32Regex = /^[A-Z2-7]+=*$/;
      return base32Regex.test(secret.toUpperCase()) && secret.length >= 8;
    }

    // 頁面載入時取得金鑰列表
    document.addEventListener('DOMContentLoaded', function() {
        // 先檢查認證狀態
        if (checkAuth()) {
          loadSecrets();
          // Cookie 過期由瀏覽器自動管理，無需定時檢查
        }
        initTheme();
        
        // 恢復使用者的排序選擇
        restoreSortPreference();

        // 排序 popover 外部點選 / Escape 關閉
        if (typeof initSortDropdownOutsideClose === 'function') {
          initSortDropdownOutsideClose();
        }

        // 頁面載入後立即重新整理所有OTP，確保時間同步
        setTimeout(() => {
          if (secrets && secrets.length > 0) {
            console.log('頁面載入完成，立即重新整理所有OTP');
            secrets.forEach(secret => {
              updateOTP(secret.id);
            });
          }
        }, 500);
      });

    // 載入金鑰列表
    async function loadSecrets() {
      const CACHE_KEY = '2fa-secrets-cache';
      try {
        const response = await authenticatedFetch('/api/secrets');

        if (response.status === 401) {
          handleUnauthorized();
          return;
        }

        if (!response.ok) {
          throw new Error('載入失敗: ' + response.statusText);
        }

        secrets = await response.json();

        // 成功取得資料後，儲存到 localStorage 作為快取
        try {
          localStorage.setItem(CACHE_KEY, JSON.stringify({
            data: secrets,
            timestamp: Date.now()
          }));
        } catch (e) {
          console.warn('快取資料失敗:', e);
        }

        await renderSecrets();
      } catch (error) {
        console.error('載入金鑰失敗:', error);

        // 嘗試從快取中讀取資料
        try {
          const cached = localStorage.getItem(CACHE_KEY);
          if (cached) {
            const { data, timestamp } = JSON.parse(cached);
            secrets = data;

            // 顯示快取資料
            await renderSecrets();

            // 提示使用者正在使用快取資料
            const cacheTime = new Date(timestamp).toLocaleString('zh-TW');
            showCenterToast('💾', '網路異常，顯示快取資料（' + cacheTime + '）');

            console.log('使用快取資料，快取時間:', cacheTime);
            return;
          }
        } catch (e) {
          console.warn('讀取快取失敗:', e);
        }

        // 既沒有網路資料也沒有快取資料，顯示空狀態
        document.getElementById('loading').style.display = 'none';
        document.getElementById('emptyState').style.display = 'block';
      }
    }

    // 渲染金鑰列表
    async function renderSecrets() {
      filteredSecrets = [...secrets];
      const searchInput = document.getElementById('searchInput');
      if (searchInput && searchInput.value.trim()) {
        filterSecrets(searchInput.value);
      } else {
        await renderFilteredSecrets();
      }
    }

    // 取得服務商顏色
    function getServiceColor(serviceName) {
      const colors = [
        '#007bff', '#28a745', '#dc3545', '#ffc107', '#17a2b8',
        '#6f42c1', '#e83e8c', '#fd7e14', '#20c997', '#6c757d',
        '#343a40', '#007bff', '#28a745', '#dc3545', '#ffc107'
      ];
      
      let hash = 0;
      for (let i = 0; i < serviceName.length; i++) {
        hash = serviceName.charCodeAt(i) + ((hash << 5) - hash);
      }
      
      return colors[Math.abs(hash) % colors.length];
    }

    // 建立金鑰卡片
    function createSecretCard(secret) {
      const logoUrl = getServiceLogo(secret.name);
      const isHOTP = secret.type && secret.type.toUpperCase() === 'HOTP';

      return '<div class="secret-card" onclick="copyOTPFromCard(event, &quot;' + secret.id + '&quot;)" title="點選卡片複製驗證碼">' +
        // TOTP 顯示進度條，HOTP 不顯示
        (isHOTP ? '' :
          '<div class="progress-top">' +
            '<div class="progress-top-fill" id="progress-' + secret.id + '"></div>' +
          '</div>'
        ) +
        '<div class="card-header">' +
          '<div class="secret-info">' +
            '<div class="service-icon">' +
              (logoUrl ?
                '<img src="' + logoUrl + '" alt="' + secret.name + '" style="width: 30px; height: 30px; object-fit: contain; border-radius: 6px;" onerror="this.style.display=&quot;none&quot;; this.nextElementSibling.style.display=&quot;block&quot;;">' +
                '<span style="display: none;">' + secret.name.charAt(0).toUpperCase() + '</span>' :
                '<span>' + secret.name.charAt(0).toUpperCase() + '</span>'
              ) +
            '</div>' +
            '<div class="secret-text">' +
            '<h3>' + secret.name + (isHOTP ? ' <span style="font-size: 11px; color: var(--text-tertiary); font-weight: 500;">[HOTP]</span>' : '') + '</h3>' +
            (secret.account ? '<p>' + secret.account + '</p>' : '') +
            (isHOTP ? '<p style="font-size: 11px; color: var(--text-tertiary); margin-top: 2px;">計數器: ' + (secret.counter || 0) + '</p>' : '') +
            '</div>' +
          '</div>' +
          '<div class="card-menu" onclick="event.stopPropagation(); toggleCardMenu(&quot;' + secret.id + '&quot;)">' +
            '<div class="menu-dots">⋮</div>' +
            '<div class="card-menu-dropdown" id="menu-' + secret.id + '">' +
              '<div class="menu-item" onclick="event.stopPropagation(); showQRCode(&quot;' + secret.id + '&quot;); closeAllCardMenus();">QR 碼</div>' +
              '<div class="menu-item" onclick="event.stopPropagation(); copyOTPAuthURL(&quot;' + secret.id + '&quot;); closeAllCardMenus();">複製連結</div>' +
              '<div class="menu-item" onclick="event.stopPropagation(); editSecret(&quot;' + secret.id + '&quot;); closeAllCardMenus();">編輯</div>' +
              '<div class="menu-item menu-item-danger" onclick="event.stopPropagation(); deleteSecret(&quot;' + secret.id + '&quot;); closeAllCardMenus();">刪除</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="otp-preview">' +
          '<div class="otp-main">' +
            '<div class="otp-code-container">' +
              '<div class="otp-code" id="otp-' + secret.id + '" onclick="event.stopPropagation(); copyOTP(&quot;' + secret.id + '&quot;)" title="點選複製驗證碼">------</div>' +
            '</div>' +
            // HOTP 不顯示"下一個"驗證碼（因為不是時間基準）
            (isHOTP ? '' :
              '<div class="otp-next-container" onclick="event.stopPropagation(); copyNextOTP(&quot;' + secret.id + '&quot;)" title="點選複製下一個驗證碼">' +
                '<div class="otp-next-label">下一個</div>' +
                '<div class="otp-next-code" id="next-otp-' + secret.id + '">------</div>' +
              '</div>'
            ) +
          '</div>' +
        '</div>' +
      '</div>';
    }

    // 渲染過濾後的金鑰列表
    async function renderFilteredSecrets() {
      const loading = document.getElementById('loading');
      const secretsList = document.getElementById('secretsList');
      const emptyState = document.getElementById('emptyState');

      loading.style.display = 'none';

      if (currentSearchQuery && filteredSecrets.length === 0) {
        secretsList.style.display = 'none';
        emptyState.innerHTML =
          '<div class="icon">🔍</div>' +
          '<h3>未找到匹配的金鑰</h3>' +
          '<p>嘗試使用不同的關鍵字搜尋</p>' +
          '<button style="margin-top: 15px; padding: 8px 16px; background: #3498db; color: white; border: none; border-radius: 6px; cursor: pointer;" onclick="clearSearch()">清除搜尋</button>';
        emptyState.style.display = 'block';
        return;
      }

      if (secrets.length === 0) {
        secretsList.style.display = 'none';
        emptyState.innerHTML =
          '<div class="icon">🔑</div>' +
          '<h3>還沒有金鑰</h3>' +
          '<p>點選上方按鈕新增您的第一個2FA金鑰</p>' +
          '<div style="margin-top: 20px; font-size: 12px; color: #95a5a6;">' +
          '快捷鍵：Ctrl+D 除錯模式 | Ctrl+R 重新整理驗證碼<br>' +
          '資料儲存：Cloudflare Workers KV' +
          '</div>';
        emptyState.style.display = 'block';
        return;
      }

      emptyState.style.display = 'none';
      secretsList.style.display = 'grid';

      // 應用排序
      const sortedSecrets = sortSecrets(filteredSecrets, currentSortType);

      secretsList.innerHTML = sortedSecrets.map(secret => createSecretCard(secret)).join('');

      // 🚀 效能最佳化：併發計算所有OTP
      const perfStart = performance.now();

      // 併發計算所有金鑰的OTP（等待全部完成）
      await Promise.all(
        sortedSecrets.map(secret => updateOTP(secret.id))
      );

      // 效能監控日誌
      const perfEnd = performance.now();
      const duration = (perfEnd - perfStart).toFixed(2);
      console.log('[效能最佳化] ' + sortedSecrets.length + '個金鑰的OTP併發計算完成，耗時: ' + duration + 'ms');

      // OTP計算完成後再啟動定時器
      sortedSecrets.forEach(secret => {
        startOTPInterval(secret.id);
      });

      Object.keys(otpIntervals).forEach(secretId => {
        if (!filteredSecrets.find(s => s.id === secretId)) {
          if (otpIntervals[secretId]) {
            clearInterval(otpIntervals[secretId]);
            delete otpIntervals[secretId];
          }
        }
      });
    }

    // 從卡片點選複製OTP驗證碼
    async function copyOTPFromCard(event, secretId) {
      // 檢查點選的目標元素，避免在點選互動元素時觸發
      const target = event.target;
      const isInteractiveElement = target.closest('.card-menu') || 
                                   target.closest('.otp-code') || 
                                   target.closest('.otp-next-container') ||
                                   target.closest('.secret-actions') ||
                                   target.closest('.action-btn');
      
      // 如果點選的是互動元素，不執行復制
      if (isInteractiveElement) {
        return;
      }
      
      // 執行復制操作
      await copyOTP(secretId);
    }

    // 複製OTP驗證碼
    async function copyOTP(secretId) {
      // 關閉所有開啟的卡片選單
      closeAllCardMenus();

      const otpElement = document.getElementById('otp-' + secretId);
      if (!otpElement) return;

      const otpText = otpElement.textContent;
      if (otpText === '------') return;

      try {
        await navigator.clipboard.writeText(otpText);
        showOTPCopyFeedback(secretId);
      } catch (err) {
        const textArea = document.createElement('textarea');
        textArea.value = otpText;
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand('copy');
        document.body.removeChild(textArea);
        showOTPCopyFeedback(secretId);
      }
    }

    function showOTPCopyFeedback(secretId) {
      const secret = secrets.find(s => s.id === secretId);
      const serviceName = secret ? secret.name : '驗證碼';
      
      showCenterToast('✅', serviceName + ' 驗證碼已複製到剪貼簿');
    }

    async function copyNextOTP(secretId) {
      // 關閉所有開啟的卡片選單
      closeAllCardMenus();

      const nextOtpElement = document.getElementById('next-otp-' + secretId);
      if (!nextOtpElement) return;

      const nextOtpText = nextOtpElement.textContent;
      if (nextOtpText === '------') return;

      try {
        await navigator.clipboard.writeText(nextOtpText);
        showNextOTPCopyFeedback(secretId);
      } catch (err) {
        const textArea = document.createElement('textarea');
        textArea.value = nextOtpText;
        document.body.appendChild(textArea);
        textArea.select();
        document.execCommand('copy');
        document.body.removeChild(textArea);
        showNextOTPCopyFeedback(secretId);
      }
    }

    function showNextOTPCopyFeedback(secretId) {
      const secret = secrets.find(s => s.id === secretId);
      const serviceName = secret ? secret.name : '驗證碼';

      showCenterToast('⏭️', serviceName + ' 下一個驗證碼已複製到剪貼簿');
    }

    // 複製OTP連結（otpauth://格式）
    async function copyOTPAuthURL(secretId) {
      const secret = secrets.find(s => s.id === secretId);
      if (!secret) {
        showCenterToast('❌', '未找到金鑰');
        return;
      }

      try {
        // 建置標籤
        const serviceName = secret.name.trim();
        const accountName = secret.account ? secret.account.trim() : '';
        let label;
        if (accountName) {
          label = encodeURIComponent(serviceName) + ':' + encodeURIComponent(accountName);
        } else {
          label = encodeURIComponent(serviceName);
        }

        // 根據類型建置不同的引數
        const type = secret.type || 'TOTP';
        let params;

        switch (type.toUpperCase()) {
          case 'HOTP':
            params = new URLSearchParams({
              secret: secret.secret.toUpperCase(),
              issuer: serviceName,
              algorithm: secret.algorithm || 'SHA1',
              digits: (secret.digits || 6).toString(),
              counter: (secret.counter || 0).toString()
            });
            break;
          case 'TOTP':
          default:
            params = new URLSearchParams({
              secret: secret.secret.toUpperCase(),
              issuer: serviceName,
              algorithm: secret.algorithm || 'SHA1',
              digits: (secret.digits || 6).toString(),
              period: (secret.period || 30).toString()
            });
            break;
        }

        // 根據類型選擇正確的scheme
        const scheme = type.toUpperCase() === 'HOTP' ? 'hotp' : 'totp';
        const otpauthURL = 'otpauth://' + scheme + '/' + label + '?' + params.toString();

        // 複製到剪貼簿
        await navigator.clipboard.writeText(otpauthURL);
        showCenterToast('🔗', secret.name + ' 連結已複製到剪貼簿');
      } catch (err) {
        console.error('複製連結失敗:', err);
        showCenterToast('❌', '複製連結失敗: ' + err.message);
      }
    }

    // 切換卡片選單
    function toggleCardMenu(secretId) {
      const dropdown = document.getElementById('menu-' + secretId);
      if (!dropdown) return;
      
      document.querySelectorAll('.card-menu-dropdown').forEach(menu => {
        if (menu.id !== 'menu-' + secretId) {
          menu.classList.remove('show');
        }
      });
      
      dropdown.classList.toggle('show');
    }
    
    function closeAllCardMenus() {
      document.querySelectorAll('.card-menu-dropdown').forEach(menu => {
        menu.classList.remove('show');
      });
    }

    document.addEventListener('click', function(event) {
      if (!event.target.closest('.card-menu')) {
        document.querySelectorAll('.card-menu-dropdown').forEach(menu => {
          menu.classList.remove('show');
        });
      }
    });


    // 編輯金鑰
    function editSecret(id) {
      const secret = secrets.find(s => s.id === id);
      if (!secret) return;
      
      editingId = id;
      document.getElementById('modalTitle').textContent = '編輯金鑰';
      document.getElementById('submitBtn').textContent = '更新';
      document.getElementById('secretId').value = id;
      document.getElementById('secretName').value = secret.name;
      document.getElementById('secretService').value = secret.account || '';
      document.getElementById('secretKey').value = secret.secret;
      
      // 填充高階引數
      document.getElementById('secretType').value = secret.type || 'TOTP';
      document.getElementById('secretDigits').value = secret.digits || 6;
      document.getElementById('secretPeriod').value = secret.period || 30;
      document.getElementById('secretAlgorithm').value = secret.algorithm || 'SHA1';
      document.getElementById('secretCounter').value = secret.counter || 0;
      
      // 如果有非預設的高階引數，顯示進階選項
      const hasAdvancedOptions = (secret.type && secret.type !== 'TOTP') ||
                                (secret.digits && secret.digits !== 6) || 
                                (secret.period && secret.period !== 30) || 
                                (secret.algorithm && secret.algorithm !== 'SHA1') ||
                                (secret.counter && secret.counter !== 0);
      
      const checkbox = document.getElementById('showAdvanced');
      if (hasAdvancedOptions) {
        checkbox.checked = true;
        toggleAdvancedOptions();
      } else {
        checkbox.checked = false;
        toggleAdvancedOptions();
      }
      
      const modal = document.getElementById('secretModal');
      modal.style.display = 'flex';
      setTimeout(() => modal.classList.add('show'), 10);
      disableBodyScroll();
    }
    
    async function deleteSecret(id) {
      const secret = secrets.find(s => s.id === id);
      if (!secret) return;

      const confirmed = await showConfirmDialog({
        title: '刪除金鑰',
        message: '確定要刪除 "' + secret.name + '" 嗎？\\n該操作無法撤銷。',
        confirmText: '刪除',
        cancelText: '取消',
        danger: true
      });
      if (!confirmed) {
        return;
      }

      // 🔒 刪除操作也使用佇列，避免與編輯操作產生競態條件
      saveQueue = saveQueue.then(async () => {
        try {
          console.log('🗑️ [儲存佇列] 提交刪除請求:', secret.name);

          const response = await authenticatedFetch('/api/secrets/' + id, {
            method: 'DELETE'
          });

          if (response.ok) {
            const result = await response.json();

            // 檢查是否為離線排隊回應
            if (result.queued && result.offline) {
              console.log('📥 [離線模式] 刪除操作已排隊，等待同步:', result.operationId);
              showCenterToast('📥', result.message || '操作已儲存，網路恢復後自動同步');

              // 離線模式下，暫時不更新本地狀態，等待同步完成後由 PWA 模組重新整理
              return;
            }

            // 正常線上回應，立即刪除本地資料
            secrets = secrets.filter(s => s.id !== id);
            await renderSecrets();

            if (otpIntervals[id]) {
              clearInterval(otpIntervals[id]);
              delete otpIntervals[id];
            }

            console.log('✅ [儲存佇列] 刪除成功:', secret.name);
          } else {
            showCenterToast('❌', '刪除失敗，請重試');
          }
        } catch (error) {
          console.error('❌ [儲存佇列] 刪除失敗:', error);
          showCenterToast('❌', '刪除失敗：' + error.message);
        }
      }).catch(err => {
        console.error('❌ [儲存佇列] 佇列執行錯誤:', err);
      });
    }
    
    // QR 碼解析工具
    function showQRScanAndDecode() {
      hideToolsModal();
      showQRDecodeModal();
    }
    
    // QR 碼生成工具
    function showQRGenerateTool() {
      hideToolsModal();
      showQRGenerateModal();
    }
    
    // Base32編解碼工具
    function showBase32Tool() {
      hideToolsModal();
      showBase32Modal();
    }
    
    // 時間戳工具
    function showTimestampTool() {
      hideToolsModal();
      showTimestampModal();
    }
    
    // 金鑰檢查器
    function showKeyCheckTool() {
      hideToolsModal();
      showKeyCheckModal();
    }
    
    // 金鑰生成器
    function showKeyGeneratorTool() {
      hideToolsModal();
      showKeyGeneratorModal();
    }
    
    async function handleSubmit(event) {
      event.preventDefault();

      const name = document.getElementById('secretName').value.trim();
      const account = document.getElementById('secretService').value.trim();
      const secret = document.getElementById('secretKey').value.trim().toUpperCase();

      // 取得高階引數
      const type = document.getElementById('secretType').value || 'TOTP';
      const digits = parseInt(document.getElementById('secretDigits').value) || 6;
      const period = parseInt(document.getElementById('secretPeriod').value) || 30;
      const algorithm = document.getElementById('secretAlgorithm').value || 'SHA1';
      const counter = parseInt(document.getElementById('secretCounter').value) || 0;

      if (!name || !secret) {
        showCenterToast('❌', '請填寫服務名稱和金鑰');
        return;
      }

      const submitBtn = document.getElementById('submitBtn');
      const originalText = submitBtn.textContent;
      submitBtn.textContent = '儲存中...';
      submitBtn.disabled = true;

      // 🔒 關鍵修復：使用佇列確保儲存操作序列執行，避免併發覆蓋
      // 當快速連續編輯多個金鑰時，後端的讀-修改-寫操作會產生race condition
      // 通過Promise鏈式呼叫，確保前一個儲存完成後再執行下一個
      saveQueue = saveQueue.then(async () => {
        try {
          let response;
          const data = {
            name,
            account: account,
            secret,
            type,
            digits,
            period,
            algorithm,
            counter
          };

          const action = editingId ? '更新' : '新增';
          console.log('🔄 [儲存佇列] 提交儲存請求:', action, name, { period, digits, algorithm });

          if (editingId) {
            response = await authenticatedFetch('/api/secrets/' + editingId, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(data)
            });
          } else {
            response = await authenticatedFetch('/api/secrets', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(data)
            });
          }

          if (response.ok) {
            const result = await response.json();

            // 檢查是否為離線排隊回應
            if (result.queued && result.offline) {
              console.log('📥 [離線模式] 操作已排隊，等待同步:', result.operationId);
              showCenterToast('📥', result.message || '操作已儲存，網路恢復後自動同步');

              // 離線模式下，暫時不更新本地狀態，等待同步完成後由 PWA 模組重新整理
              hideSecretModal();
              return;
            }

            // 正常線上回應，更新本地狀態
            console.log('✅ [儲存佇列] 儲存成功:', result.data ? result.data.secret.name : result.name, '- period:', result.data ? result.data.secret.period : result.period);

            if (editingId) {
              const index = secrets.findIndex(s => s.id === editingId);
              if (index !== -1) {
                secrets[index] = result.data ? result.data.secret : result;
                console.log('✅ [本地更新] 金鑰已更新:', secrets[index].name, '- period:', secrets[index].period);
              }
            } else {
              secrets.push(result.data ? result.data.secret : result);
            }

            await renderSecrets();
            hideSecretModal();
          } else {
            const error = await response.json();
            const errorMessage = error.message || error.error || '儲存失敗，請重試';
            showCenterToast('❌', errorMessage);
          }
        } catch (error) {
          console.error('❌ [儲存佇列] 儲存失敗:', error);
          showCenterToast('❌', '儲存失敗：' + error.message);
        } finally {
          submitBtn.textContent = originalText;
          submitBtn.disabled = false;
        }
      }).catch(err => {
        // 佇列執行失敗的最終兜底
        console.error('❌ [儲存佇列] 佇列執行錯誤:', err);
        submitBtn.textContent = originalText;
        submitBtn.disabled = false;
      });
    }


    // 鍵盤快捷鍵
    document.addEventListener('keydown', function(e) {
      if (e.key === 'Escape') {
        hideSecretModal();
        hideQRModal();
        hideQRScanner();
        hideImportModal();
      }
      
      if (e.ctrlKey && e.key === 'd') {
        e.preventDefault();
        debugMode = !debugMode;
        console.log('Debug mode ' + (debugMode ? 'enabled' : 'disabled'));
        
        const debugInfo = document.createElement('div');
        debugInfo.style.cssText = 
          'position: fixed;' +
          'top: 20px;' +
          'right: 20px;' +
          'background: ' + (debugMode ? '#27ae60' : '#e74c3c') + ';' +
          'color: white;' +
          'padding: 10px 15px;' +
          'border-radius: 6px;' +
          'z-index: 9999;' +
          'font-size: 14px;';
        debugInfo.textContent = '除錯模式: ' + (debugMode ? '開啟' : '關閉');
        document.body.appendChild(debugInfo);
        
        setTimeout(() => {
          if (debugInfo.parentNode) {
            debugInfo.parentNode.removeChild(debugInfo);
          }
        }, 2000);
      }
      
      if (e.ctrlKey && e.key === 'r') {
        e.preventDefault();
        console.log('Manually refreshing all OTP codes');
        secrets.forEach(secret => {
          updateOTP(secret.id);
        });
        
        const refreshInfo = document.createElement('div');
        refreshInfo.style.cssText = 
          'position: fixed;' +
          'top: 20px;' +
          'right: 20px;' +
          'background: #3498db;' +
          'color: white;' +
          'padding: 10px 15px;' +
          'border-radius: 6px;' +
          'z-index: 9999;' +
          'font-size: 14px;';
        refreshInfo.textContent = '已手動重新整理所有驗證碼';
        document.body.appendChild(refreshInfo);
        
        setTimeout(() => {
          if (refreshInfo.parentNode) {
            refreshInfo.parentNode.removeChild(refreshInfo);
          }
        }, 2000);
      }
    });

    // 頁面解除安裝時清理定時器
    window.addEventListener('beforeunload', function() {
      Object.values(otpIntervals).forEach(interval => {
        clearInterval(interval);
      });
    });

    // 🛡️ 安全機制：定期檢查所有驗證碼是否需要更新
    // 防止定時器失效導致驗證碼過期
    // 每5秒檢查一次（不會影響效能）
    setInterval(() => {
      if (document.hidden) {
        // 如果頁面在後臺，跳過檢查（節省資源）
        return;
      }

      const currentTime = Math.floor(Date.now() / 1000);
      
      secrets.forEach(secret => {
        // 只檢查TOTP類型
        if (secret.type && secret.type.toUpperCase() === 'HOTP') {
          return;
        }

        const otpElement = document.getElementById('otp-' + secret.id);
        if (!otpElement) return;

        // 檢查驗證碼是否為預設值（未初始化或更新失敗）
        if (otpElement.textContent === '------') {
          console.warn('⚠️  [安全檢查] 發現未初始化的驗證碼:', secret.name);
          updateOTP(secret.id);
          return;
        }

        // 檢查當前時間視窗，判斷驗證碼是否應該更新
        const timeStep = secret.period || 30;
        const currentWindow = Math.floor(currentTime / timeStep);
        
        // 在時間視窗剛切換時（前3秒），強制重新整理驗證碼
        const secondsInWindow = currentTime % timeStep;
        if (secondsInWindow <= 2) {
          // 避免重複重新整理：檢查上次重新整理時間
          const lastRefreshKey = 'lastRefresh-' + secret.id;
          const lastRefreshWindow = window[lastRefreshKey];
          
          if (lastRefreshWindow !== currentWindow) {
            console.log('🔄 [安全檢查] 時間視窗已切換，重新整理驗證碼:', secret.name, '視窗:', currentWindow);
            updateOTP(secret.id);
            window[lastRefreshKey] = currentWindow;
          }
        }
      });
    }, 5000); // 每5秒檢查一次
`;
}
