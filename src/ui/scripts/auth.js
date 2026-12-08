/**
 * 認證模組
 * 包含認證相關函式
 */

/**
 * 取得認證相關程式碼
 * @returns {string} 認證 JavaScript 程式碼
 */
export function getAuthCode() {
	return `    // ========== 認證相關函式 ==========
    // 注意：現在使用 HttpOnly Cookie 儲存 token，不再使用 localStorage
    let loginModalHideTimer = null;

    // 取得儲存的令牌（已棄用 - Cookie 自動管理）
    function getAuthToken() {
      // Cookie 由瀏覽器自動管理，前端無需訪問
      return null;
    }

    // 儲存令牌（已棄用 - Cookie 自動設定）
    function saveAuthToken(token, expiresAt = null) {
      // HttpOnly Cookie 在服務端設定，前端無需操作
      // 保留此函式僅為向後相容
    }

    // 清除令牌（已棄用 - Cookie 自動管理）
    function clearAuthToken() {
      // Cookie 由服務端管理（通過設定過期的 Cookie）
      // 前端無需手動清除
    }

    // 檢查 token 是否即將過期（已棄用）
    function isTokenExpiringSoon() {
      // Cookie 過期由瀏覽器自動管理
      return false;
    }

    // 檢查 token 是否已過期（已棄用）
    function isTokenExpired() {
      // Cookie 過期由瀏覽器自動管理
      return false;
    }

    // 重新整理 Token
    async function refreshAuthToken() {
      // Token 由 Cookie 管理，重新整理請求會自動攜帶 Cookie
      try {
        console.log('🔄 正在重新整理 Token...');
        const response = await fetch('/api/refresh-token', {
          method: 'POST',
          credentials: 'include' // 🍪 自動攜帶 Cookie
        });

        if (response.ok) {
          const data = await response.json();
          if (data.success) {
            console.log('✅ Token 重新整理成功');
            return true;
          }
        }

        console.warn('⚠️ Token 重新整理失敗');
        return false;
      } catch (error) {
        console.error('Token 重新整理錯誤:', error);
        return false;
      }
    }

    function setLoginPasswordVisibility(visible) {
      const tokenInput = document.getElementById('loginToken');
      const toggleButton = document.getElementById('loginPasswordToggle');

      if (!tokenInput || !toggleButton) {
        return;
      }

      tokenInput.type = visible ? 'text' : 'password';
      toggleButton.classList.toggle('is-visible', visible);
      toggleButton.setAttribute('aria-label', visible ? '隱藏密碼' : '顯示密碼');
      toggleButton.title = visible ? '隱藏密碼' : '顯示密碼';
    }

    function toggleLoginPasswordVisibility() {
      const tokenInput = document.getElementById('loginToken');

      if (!tokenInput) {
        return;
      }

      setLoginPasswordVisibility(tokenInput.type === 'password');
    }

    // 顯示登入對話框
    function showLoginModal() {
      const modal = document.getElementById('loginModal');
      const tokenInput = document.getElementById('loginToken');
      const errorDiv = document.getElementById('loginError');

      if (!modal) {
        return;
      }

      if (loginModalHideTimer) {
        clearTimeout(loginModalHideTimer);
        loginModalHideTimer = null;
      }

      modal.style.display = 'flex';
      requestAnimationFrame(() => modal.classList.add('show'));

      errorDiv.style.display = 'none';
      tokenInput.value = '';
      setLoginPasswordVisibility(false);

      setTimeout(() => tokenInput.focus(), 100);

      // 回車鍵提交
      tokenInput.onkeypress = function(e) {
        if (e.key === 'Enter') {
          handleLoginSubmit();
        }
      };
    }

    // 隱藏登入對話框
    function hideLoginModal() {
      const modal = document.getElementById('loginModal');
      if (!modal) {
        return;
      }

      if (loginModalHideTimer) {
        clearTimeout(loginModalHideTimer);
      }

      modal.classList.remove('show');
      loginModalHideTimer = setTimeout(() => {
        modal.style.display = 'none';
        loginModalHideTimer = null;
      }, 300);
    }

    // 處理登入提交
    async function handleLoginSubmit() {
      const tokenInput = document.getElementById('loginToken');
      const errorDiv = document.getElementById('loginError');
      const credential = tokenInput.value.trim();

      if (!credential) {
        errorDiv.textContent = '請輸入密碼';
        errorDiv.style.display = 'block';
        return;
      }

      try {
        const response = await fetch('/api/login', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          credentials: 'include', // 🍪 攜帶 Cookie
          body: JSON.stringify({ credential })
        });

        const data = await response.json();

        if (response.ok && data.success) {
          // 登入成功 - token 已通過 HttpOnly Cookie 自動設定
          hideLoginModal();

          // 顯示登入成功資訊（包含過期時間）
          if (data.expiresIn) {
            showCenterToast('✅', '登入成功，有效期 ' + data.expiresIn);
          } else {
            showCenterToast('✅', '登入成功');
          }

          // 重新載入金鑰列表
          loadSecrets();
        } else {
          // 登入失敗
          errorDiv.textContent = data.message || '密碼錯誤，請重試';
          errorDiv.style.display = 'block';
          tokenInput.value = '';
          tokenInput.focus();
        }
      } catch (error) {
        console.error('登入失敗:', error);
        errorDiv.textContent = '登入失敗：' + error.message;
        errorDiv.style.display = 'block';
      }
    }

    // 檢查認證狀態
    function checkAuth() {
      // 🍪 Cookie 認證由伺服器驗證
      // 前端無法直接檢查 HttpOnly Cookie
      // 如果 Cookie 無效，API 請求會返回 401，觸發登入
      // 為了更好的使用者體驗，總是先嚐試載入，讓伺服器決定
      return true;
    }
    
    // 定時檢查 token 過期（每小時檢查一次）
    // 啟動 Token 過期檢查（已棄用 - Cookie 自動管理）
    function startTokenExpiryCheck() {
      // HttpOnly Cookie 過期由瀏覽器自動管理
      // 保留此函式僅為向後相容
    }

    // 處理未授權回應
    function handleUnauthorized() {
      clearAuthToken();

      // 清除快取的金鑰資料（安全考慮）
      try {
        localStorage.removeItem('2fa-secrets-cache');
      } catch (e) {
        console.warn('清除快取失敗:', e);
      }

      showCenterToast('⚠️', '登入已過期，請重新登入');
      setTimeout(() => {
        showLoginModal();
      }, 1500);
    }

    // 退出登入
    async function logout() {
      let serverSuccess = false;
      let serverErrorMessage = '';

      // 1. 嘗試通知服務端清除 Cookie；記錄結果但不因失敗中止
      try {
        const response = await fetch('/api/logout', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'X-Requested-With': 'XMLHttpRequest'
          }
        });

        if (response.ok) {
          serverSuccess = true;
        } else {
          // 透傳服務端錯誤資訊（包括 403 CSRF 拒絕、429 限流等）
          const data = await response.json().catch(() => ({}));
          serverErrorMessage = data.message || ('伺服器返回 ' + response.status);
          console.warn('退出登入服務端回應異常:', response.status, serverErrorMessage);
        }
      } catch (error) {
        // 網路錯誤不阻塞本地登出；HttpOnly Cookie 由瀏覽器最終隨過期清除
        console.error('退出登入網路錯誤:', error);
        serverErrorMessage = error.message || '網路錯誤';
      }

      // 2. 無論服務端是否確認，都清理本地狀態，確保使用者視覺上已登出
      try {
        localStorage.removeItem('2fa-secrets-cache');
      } catch (e) {
        console.warn('清除快取失敗:', e);
      }

      try {
        Object.keys(otpIntervals || {}).forEach(secretId => {
          clearInterval(otpIntervals[secretId]);
          delete otpIntervals[secretId];
        });
      } catch (e) {
        console.warn('清除驗證碼定時器失敗:', e);
      }

      secrets = [];
      filteredSecrets = [];
      currentSearchQuery = '';

      const secretsList = document.getElementById('secretsList');
      if (secretsList) {
        secretsList.innerHTML = '';
        secretsList.style.display = 'none';
      }

      if (typeof hideSettingsModal === 'function') {
        hideSettingsModal();
      }

      // 3. 反饋給使用者
      if (serverSuccess) {
        showCenterToast('👋', '已退出登入');
      } else {
        showCenterToast('⚠️', '已清除本地登入狀態：' + serverErrorMessage);
      }

      setTimeout(() => {
        showLoginModal();
      }, 500);

      return serverSuccess;
    }

    if (typeof window !== 'undefined') {
      window.logout = logout;
    }

    // 為 fetch 請求新增認證（使用 Cookie）並支援自動續期
    async function authenticatedFetch(url, options = {}) {
      // 🍪 使用 HttpOnly Cookie 進行認證，瀏覽器自動攜帶
      options.credentials = 'include'; // 自動攜帶 Cookie
      
      const response = await fetch(url, options);
      
      // 🔄 自動續期：檢查回應頭中是否有重新整理標記
      if (response.headers.get('X-Token-Refresh-Needed') === 'true') {
        const remainingDays = response.headers.get('X-Token-Remaining-Days');
        console.log('⏰ Token 即將過期（剩餘 ' + remainingDays + ' 天），正在自動重新整理...');
        
        // 非同步重新整理 Token（不阻塞當前請求）
        refreshAuthToken().then(success => {
          if (success) {
            console.log('✅ Token 自動續期成功，已延長30天');
          } else {
            console.warn('⚠️  Token 自動續期失敗，請稍後重試');
          }
        }).catch(error => {
          console.error('❌ Token 自動續期錯誤:', error);
        });
      }
      
      return response;
    }

`;
}
