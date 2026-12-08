import { serverMessages, getServerTranslations } from '../../utils/server-messages.js';

/**
 * 認證模組
 * 包含認證相關函式
 */

/**
 * 取得認證相關程式碼
 * @returns {string} 認證 JavaScript 程式碼
 */
export function getAuthCode() {
	// Only authentication/settings diagnostics need to remain live while these
	// forms are open. Do not ship unrelated server messages to the browser.
	const messages = serverMessages.filter(([source]) =>
		/密码|登录|^备份保留数量|^默认导出格式|^语言偏好|^保存设置|^读取设置|^获取设置|^请求过于频繁|^您的请求次数过多|^身份验证失败|^认证失败|^服务器内部错误|^请先完成首次设置|^服务器未配置 KV|^未提供认证凭证|^JWT|^\{0\}天$/.test(
			source,
		),
	);
	const translatedMessages = messages.map(getServerTranslations);
	const messagePatterns = translatedMessages.flatMap((translations, messageIndex) =>
		Object.values(translations).map((template) => {
			const parameters = [...template.matchAll(/\{(\w+)\}/g)];
			let position = 0;
			let pattern = '^';
			const escapePattern = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
			for (const parameter of parameters) {
				pattern += escapePattern(template.slice(position, parameter.index)) + (translations.en === '{0} days' ? '(\\d+)' : '([\\s\\S]*?)');
				position = parameter.index + parameter[0].length;
			}
			pattern += escapePattern(template.slice(position)) + '$';
			return { pattern, parameters: parameters.map((parameter) => parameter[1]), messageIndex };
		}),
	);
	return `    // ========== 认证相关函数 ==========
    // 注意：現在使用 HttpOnly Cookie 儲存 token，不再使用 localStorage
    let loginModalHideTimer = null;
    let loginAttemptGeneration = 0;
    let authRequestQueue = Promise.resolve();
    let authRefreshRequest = null;
    const AUTH_REQUEST_TIMEOUT_MS = 15000;
    let loginErrorState = null;
    const authMessages = ${JSON.stringify(translatedMessages).replace(/</g, '\\u003c')};
    const authMessagePatterns = ${JSON.stringify(messagePatterns)}.map(item => ({ ...item, regex: new RegExp(item.pattern) }));

    function localizeAuthMessage(message) {
      if (typeof message !== 'string') return message;
      const language = getLanguage();
      for (const entry of authMessagePatterns) {
        const match = entry.regex.exec(message);
        if (!match) continue;
        return (authMessages[entry.messageIndex][language] || authMessages[entry.messageIndex].en).replace(/\\{(\\w+)\\}/g, (_, key) => match[entry.parameters.indexOf(key) + 1] || '');
      }
      if (message.includes('; ')) return message.split('; ').map(localizeAuthMessage).join('; ');
      return message;
    }

    function languageRequestHeaders(headers = {}) {
      const result = {};
      if (Array.isArray(headers)) {
        headers.forEach(([name, value]) => { result[name] = value; });
      } else if (headers && typeof headers.forEach === 'function') {
        headers.forEach((value, name) => { result[name] = value; });
      } else {
        Object.assign(result, headers);
      }
      Object.keys(result).forEach(name => {
        if (name.toLowerCase() === 'x-language') delete result[name];
      });
      result['X-Language'] = getLanguage();
      return result;
    }

    function showLoginError(key, params = {}, serverMessage = '') {
      loginErrorState = { key, params, serverMessage };
      const error = document.getElementById('loginError');
      if (!error) return;
      error.textContent = serverMessage ? localizeAuthMessage(serverMessage) : t(key, params);
      error.style.display = 'block';
    }

    function refreshAuthLanguage() {
      const input = document.getElementById('loginToken');
      if (input) setLoginPasswordVisibility(input.type === 'text');
      if (loginErrorState) {
        const { key, params, serverMessage } = loginErrorState;
        showLoginError(key, params, serverMessage);
      }
    }

    function enqueueAuthenticationRequest(operation) {
      // Cookie-setting login/logout responses must settle in order, otherwise
      // an older logout can clear the Cookie just set by a newer login.
      const request = authRequestQueue.catch(() => {}).then(async () => {
        const controller = new AbortController();
        let timeoutId;
        const deadline = new Promise((_, reject) => {
          timeoutId = setTimeout(() => {
            // Cancel the actual fetch before advancing the queue, so its late
            // response cannot apply a stale Cookie after a newer login/logout.
            controller.abort();
            reject(new Error(t('networkError')));
          }, AUTH_REQUEST_TIMEOUT_MS);
        });
        try {
          return await Promise.race([operation(controller.signal), deadline]);
        } finally {
          clearTimeout(timeoutId);
        }
      });
      authRequestQueue = request.catch(() => {});
      return request;
    }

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

    // 刷新 Token
    async function refreshAuthToken() {
      const sessionGeneration = secretSessionGeneration;
      if (!isSecretSessionCurrent(sessionGeneration)) return false;
      // Several API responses can request renewal at once. One slow renewal
      // must not create a backlog in front of an explicit login or logout.
      if (authRefreshRequest) return authRefreshRequest;
      const pending = requestAuthTokenRefresh(sessionGeneration);
      authRefreshRequest = pending;
      try {
        return await pending;
      } finally {
        if (authRefreshRequest === pending) authRefreshRequest = null;
      }
    }

    async function requestAuthTokenRefresh(sessionGeneration) {
      // Token 由 Cookie 管理，重新整理請求會自動攜帶 Cookie
      try {
        console.log('🔄 正在刷新 Token...');
        const result = await enqueueAuthenticationRequest(async signal => {
          if (!isSecretSessionCurrent(sessionGeneration)) return null;
          const response = await fetch('/api/refresh-token', {
            method: 'POST',
            credentials: 'include', // 🍪 自動攜帶 Cookie
            headers: languageRequestHeaders(),
            signal
          });
          return { response, data: response.ok ? await response.json() : null };
        });
        if (!isSecretSessionCurrent(sessionGeneration) || !result) return false;
        const { response, data } = result;

        if (response.ok) {
          if (data.success) {
            console.log('✅ Token 刷新成功');
            return true;
          }
        }

        console.warn('⚠️ Token 刷新失败');
        return false;
      } catch (error) {
        if (!isSecretSessionCurrent(sessionGeneration)) return false;
        console.error('Token 刷新错误:', error);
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
      toggleButton.setAttribute('aria-label', t(visible ? 'setupHidePassword' : 'setupShowPassword'));
      toggleButton.title = t(visible ? 'setupHidePassword' : 'setupShowPassword');
    }

    function toggleLoginPasswordVisibility() {
      const tokenInput = document.getElementById('loginToken');

      if (!tokenInput) {
        return;
      }

      setLoginPasswordVisibility(tokenInput.type === 'password');
    }

    // 檢測是否處於無法儲存 Secure Cookie 的不安全上下文（HTTP 且非本機地址）
    // 登入 Cookie 帶有 Secure 屬性，HTTP 訪問時瀏覽器會拒絕儲存，導致反覆要求登入
    function isInsecureCookieContext() {
      if (typeof window.isSecureContext === 'boolean') {
        return !window.isSecureContext;
      }
      const localHosts = ['localhost', '127.0.0.1', '[::1]'];
      return location.protocol === 'http:' && !localHosts.includes(location.hostname);
    }

    // 顯示登入模態框
    function showLoginModal() {
      const modal = document.getElementById('loginModal');
      const tokenInput = document.getElementById('loginToken');
      const errorDiv = document.getElementById('loginError');
      const insecureWarning = document.getElementById('loginInsecureWarning');

      if (!modal) {
        return;
      }

      if (insecureWarning) {
        insecureWarning.style.display = isInsecureCookieContext() ? 'block' : 'none';
      }

      if (loginModalHideTimer) {
        clearTimeout(loginModalHideTimer);
        loginModalHideTimer = null;
      }

      modal.style.display = 'flex';
      requestAnimationFrame(() => modal.classList.add('show'));

      loginErrorState = null;
      errorDiv.style.display = 'none';
      tokenInput.value = '';
      setLoginPasswordVisibility(false);
      if (typeof trackModalOpen === 'function') trackModalOpen(modal);

      setTimeout(() => tokenInput.focus(), 100);

      // 回車鍵提交由 <form> 原生 submit 事件處理（loginForm 的 onsubmit）
    }

    // 隱藏登入模態框
    function hideLoginModal() {
      const modal = document.getElementById('loginModal');
      if (!modal) {
        return;
      }

      if (loginModalHideTimer) {
        clearTimeout(loginModalHideTimer);
      }

      if (typeof trackModalClosed === 'function') trackModalClosed(modal);
      modal.classList.remove('show');
      loginModalHideTimer = setTimeout(() => {
        modal.style.display = 'none';
        loginModalHideTimer = null;
      }, 300);
    }

    // 處理登入提交
    async function handleLoginSubmit() {
      const tokenInput = document.getElementById('loginToken');
      const credential = tokenInput.value.trim();

      if (!credential) {
        showLoginError('loginPasswordRequired');
        return;
      }

      const attempt = ++loginAttemptGeneration;
      invalidateSecretReads();
      // A current login is allowed to recover from an older operation's 401.
      // Logout and newer login attempts explicitly cancel this login intent.
      const isCurrentAttempt = () => attempt === loginAttemptGeneration;
      try {
        const result = await enqueueAuthenticationRequest(async signal => {
          if (!isCurrentAttempt()) return null;
          const response = await fetch('/api/login', {
            method: 'POST',
            headers: languageRequestHeaders({
              'Content-Type': 'application/json'
            }),
            credentials: 'include', // 🍪 攜帶 Cookie
            body: JSON.stringify({ credential }),
            signal
          });
          return { response, data: await response.json() };
        });
        if (!isCurrentAttempt() || !result) return;
        const { response, data } = result;

        if (response.ok && data.success) {
          invalidateSecretSession({ blocked: false });
          markSecretAccessVerified();
          if (typeof resetLanguagePreferenceSync === 'function') resetLanguagePreferenceSync();
          if (typeof syncLanguagePreferenceAfterAuth === 'function') void syncLanguagePreferenceAfterAuth();
          // 登入成功 - token 已通過 HttpOnly Cookie 自動設定
          loginErrorState = null;
          hideLoginModal();

          // 顯示登入成功資訊（包含過期時間）
          if (data.expiresIn) {
            showCenterToast('✅', t('loginSuccessWithExpiry', { expiry: localizeAuthMessage(data.expiresIn) }));
          } else {
            showCenterToast('✅', t('loginSuccessToast'));
          }

          // 重新載入金鑰列表
          loadSecrets();
          // Queue recovery is independent of login and must not delay access
          // while a service worker is starting or unavailable.
          if (typeof resumeOfflineQueueAfterLogin === 'function') {
            void resumeOfflineQueueAfterLogin();
          }
        } else {
          // 登入失敗
          showLoginError('loginFailedRetry', {}, data.message);
          tokenInput.value = '';
          tokenInput.focus();
        }
      } catch (error) {
        if (!isCurrentAttempt()) return;
        console.error('登录失败:', error);
        showLoginError('networkError');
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

    // 處理未授權響應
    function handleUnauthorized(expectedSession = secretSessionGeneration) {
      if (!isSecretSessionCurrent(expectedSession)) return;
      const sessionGeneration = invalidateSecretSession();
      if (typeof resetLanguagePreferenceSync === 'function') resetLanguagePreferenceSync();
      clearAuthToken();
      if (typeof hideSecretModal === 'function') hideSecretModal();

      // 清除快取的金鑰資料（安全考慮）
      try {
        localStorage.removeItem('2fa-secrets-cache');
      } catch (e) {
        console.warn('清除缓存失败:', e);
      }

      filteredSecrets = [];
      currentSearchQuery = '';


      showCenterToast('⚠️', t('loginExpired'));
      setTimeout(() => {
        if (secretReadsBlocked && sessionGeneration === secretSessionGeneration) showLoginModal();
      }, 1500);
    }

    // 退出登入
    async function logout() {
      const sessionGeneration = invalidateSecretSession();
      if (typeof resetLanguagePreferenceSync === 'function') resetLanguagePreferenceSync();
      loginAttemptGeneration += 1;
      if (typeof hideSecretModal === 'function') hideSecretModal();
      let serverSuccess = false;
      let serverErrorMessage = '';

      // Clear the view immediately; a pending network request must not keep
      // codes visible or let older reads restore the local cache.
      try {
        localStorage.removeItem('2fa-secrets-cache');
      } catch (e) {
        console.warn('清除缓存失败:', e);
      }

      filteredSecrets = [];
      currentSearchQuery = '';



      if (typeof hideSettingsModal === 'function') {
        hideSettingsModal();
      }

      try {
        const { response, data } = await enqueueAuthenticationRequest(async signal => {
          const response = await fetch('/api/logout', {
            method: 'POST',
            credentials: 'include',
            headers: languageRequestHeaders({ 'X-Requested-With': 'XMLHttpRequest' }),
            signal
          });
          return { response, data: response.ok ? null : await response.json().catch(() => ({})) };
        });
        if (sessionGeneration !== secretSessionGeneration) return false;

        if (response.ok) {
          serverSuccess = true;
        } else {
          serverErrorMessage = data.message || t('serverResponseStatus', { status: response.status });
          console.warn('退出登录服务端响应异常:', response.status, serverErrorMessage);
        }
      } catch (error) {
        if (sessionGeneration !== secretSessionGeneration) return false;
        console.error('退出登录网络错误:', error);
        serverErrorMessage = t('networkError');
      }

      if (sessionGeneration !== secretSessionGeneration) return false;
      if (serverSuccess) {
        showCenterToast('👋', t('loggedOut'));
      } else {
        showCenterToast('⚠️', t('loggedOutLocally', { error: serverErrorMessage }));
      }

      setTimeout(() => {
        if (secretReadsBlocked && sessionGeneration === secretSessionGeneration) showLoginModal();
      }, 500);

      return serverSuccess;
    }

    if (typeof window !== 'undefined') {
      window.logout = logout;
    }

    // 為 fetch 請求新增認證（使用 Cookie）並支援自動續期
    async function authenticatedFetch(url, options = {}) {
      const sessionGeneration = secretSessionGeneration;
      // 🍪 使用 HttpOnly Cookie 進行認證，瀏覽器自動攜帶
      options = { ...options, credentials: 'include', headers: languageRequestHeaders(options.headers) };
      
      const response = await fetch(url, options);
      
      // 🔄 自動續期：檢查響應頭中是否有重新整理標記
      if (isSecretSessionCurrent(sessionGeneration) && response.headers.get('X-Token-Refresh-Needed') === 'true') {
        const remainingDays = response.headers.get('X-Token-Remaining-Days');
        console.log('⏰ Token 即将过期（剩余 ' + remainingDays + ' 天），正在自动刷新...');
        
        // 非同步重新整理 Token（不阻塞當前請求）
        refreshAuthToken().then(success => {
          if (success) {
            console.log('✅ Token 自动续期成功，已延长30天');
          } else {
            console.warn('⚠️  Token 自动续期失败，请稍后重试');
          }
        }).catch(error => {
          console.error('❌ Token 自动续期错误:', error);
        });
      }
      
      return response;
    }

`;
}
