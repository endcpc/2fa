/**
 * PWA (Progressive Web App) 功能模組
 * Service Worker 註冊、PWA 檢測、安裝提示
 */

/**
 * 取得 PWA 相關程式碼
 * @returns {string} PWA JavaScript 程式碼
 */
export function getPWACode() {
	return `// ==================== PWA Service Worker 註冊 ====================

    /**
     * 註冊 Service Worker 以支援 PWA 和離線功能
     */
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', async () => {
        try {
          const registration = await navigator.serviceWorker.register('/sw.js', {
            scope: '/'
          });

          console.log('✅ Service Worker 註冊成功:', registration.scope);

          // 監聽更新（僅記錄日誌，不顯示通知）
          registration.addEventListener('updatefound', () => {
            const newWorker = registration.installing;
            console.log('🔄 發現 Service Worker 更新');

            newWorker.addEventListener('statechange', () => {
              if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                console.log('✨ 新的 Service Worker 已安裝，下次訪問時自動使用新版本');
              }
            });
          });

          // 監聽控制器變化
          navigator.serviceWorker.addEventListener('controllerchange', () => {
            console.log('🔄 Service Worker 控制器已更新');
          });

          // 📨 監聽 Service Worker 訊息（離線同步通知）
          navigator.serviceWorker.addEventListener('message', (event) => {
            console.log('[PWA] 收到 Service Worker 訊息:', event.data);
            handleServiceWorkerMessage(event.data);
          });

          // 定期檢查更新（每小時）
          setInterval(() => {
            registration.update().catch(err => {
              console.warn('檢查 Service Worker 更新失敗:', err);
            });
          }, 60 * 60 * 1000);

        } catch (error) {
          console.warn('⚠️  Service Worker 註冊失敗:', error);
          // PWA 功能不可用，但不影回應用正常執行
        }
      });
    } else {
      console.log('ℹ️  當前瀏覽器不支援 Service Worker');
    }

    /**
     * 處理 Service Worker 訊息
     * @param {Object} message - 訊息物件
     */
    function handleServiceWorkerMessage(message) {
      const { type } = message;

      switch (type) {
        case 'SYNC_SUCCESS':
          // 單個操作同步成功
          console.log('✅ 離線操作已同步:', message.operationType, message.operationId);
          // 重新整理金鑰列表
          if (typeof loadSecrets === 'function') {
            loadSecrets();
          }
          break;

        case 'SYNC_FAILED':
          // 單個操作同步失敗
          console.error('❌ 離線操作同步失敗:', message.operationType, message.error);
          showCenterToast('⚠️', \`同步失敗: \${message.operationType}\`);
          break;

        case 'SYNC_COMPLETE':
          // 所有操作同步完成
          console.log(\`🎉 同步完成: 成功 \${message.successCount} 個, 失敗 \${message.failCount} 個\`);

          if (message.successCount > 0) {
            showCenterToast('✅', \`已同步 \${message.successCount} 個離線操作\`);
            // 重新整理金鑰列表
            if (typeof loadSecrets === 'function') {
              loadSecrets();
            }
          }

          if (message.failCount > 0) {
            showCenterToast('⚠️', \`\${message.failCount} 個操作同步失敗\`);
          }
          break;

        default:
          console.log('[PWA] 未知訊息類型:', type);
      }
    }

    /**
     * 監聽PWA安裝提示事件
     * 僅儲存事件，實際觸發通過系統設定 › 偏好中的按鈕
     */
    let deferredPrompt = null;
    window.addEventListener('beforeinstallprompt', (e) => {
      console.log('💡 PWA 安裝提示事件觸發');
      e.preventDefault();
      deferredPrompt = e;
      updateSettingsPwaInstallButton();
    });

    /**
     * 同步 系統設定 › 偏好 的 PWA 安裝按鈕狀態
     * - PWA 模式下：隱藏整節
     * - 已捕獲 beforeinstallprompt：啟用按鈕
     * - 未捕獲：停用並用 title 提示
     */
    function updateSettingsPwaInstallButton() {
      const section = document.getElementById('settingsPwaSection');
      const btn = document.getElementById('settingsPwaInstallBtn');
      if (!section || !btn) return;

      if (isPWAMode()) {
        section.style.display = 'none';
        return;
      }

      section.style.display = '';
      btn.textContent = '📱 安裝到桌面';

      if (deferredPrompt) {
        btn.disabled = false;
        btn.title = '點選安裝到桌面';
      } else {
        btn.disabled = true;
        btn.title = '暫不可用（瀏覽器未觸發安裝提示）';
      }
    }

    /**
     * 從 系統設定 觸發 PWA 安裝
     */
    async function triggerPwaInstallFromSettings() {
      const btn = document.getElementById('settingsPwaInstallBtn');
      if (!deferredPrompt) return;

      if (btn) {
        btn.disabled = true;
        btn.textContent = '⏳ 安裝中…';
      }

      try {
        deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        console.log(\`使用者選擇: \${outcome}\`);

        if (outcome === 'accepted') {
          showCenterToast('✅', '已發起安裝');
        } else {
          showCenterToast('❌', '已取消安裝');
        }
      } finally {
        deferredPrompt = null;
        updateSettingsPwaInstallButton();
      }
    }

    /**
     * 監聽PWA安裝成功事件
     */
    window.addEventListener('appinstalled', () => {
      console.log('✅ PWA 應用已成功安裝');
      deferredPrompt = null;
      updateSettingsPwaInstallButton();
      showCenterToast('✅', '應用已安裝到桌面');
    });

    /**
     * 檢測是否在PWA模式下執行
     */
    function isPWAMode() {
      return window.matchMedia('(display-mode: standalone)').matches ||
             window.navigator.standalone === true;
    }

    if (isPWAMode()) {
      console.log('🚀 應用正在 PWA 模式下執行');
      // 可以根據PWA模式調整UI
    }

    /**
     * 監聽線上/離線狀態變化
     */
    window.addEventListener('online', () => {
      console.log('🌐 網路已連線');

      // 移除離線橫幅
      document.body.classList.remove('offline-mode');
      const offlineBanner = document.getElementById('offline-banner');
      if (offlineBanner) {
        offlineBanner.classList.remove('show');
        setTimeout(() => offlineBanner.remove(), 300);
      }

      showCenterToast('🌐', '網路已恢復，正在同步...');

      // 手動觸發同步（作為備用，如果 Background Sync 不可用）
      if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
        navigator.serviceWorker.ready.then(registration => {
          if (registration.sync) {
            return registration.sync.register('sync-operations');
          }
        }).catch(err => {
          console.warn('手動觸發同步失敗:', err);
        });
      }
    });

    window.addEventListener('offline', () => {
      console.log('📡 網路已斷開');

      // 新增離線橫幅
      document.body.classList.add('offline-mode');
      showOfflineBanner();

      showCenterToast('📡', '已離線，操作將儲存待同步');
    });

    /**
     * 顯示離線橫幅
     */
    function showOfflineBanner() {
      // 檢查是否已經顯示過
      if (document.getElementById('offline-banner')) {
        return;
      }

      // 建立離線橫幅
      const banner = document.createElement('div');
      banner.id = 'offline-banner';
      banner.className = 'offline-banner';
      banner.innerHTML = \`
        <span class="offline-banner-icon">📡</span>
        <span class="offline-banner-text">離線模式 - 操作將在網路恢復後自動同步</span>
      \`;
      document.body.prepend(banner); // 新增到頁面頂部

      // 新增顯示動畫
      setTimeout(() => banner.classList.add('show'), 100);
    }

    // 初始化時檢查網路狀態
    if (!navigator.onLine) {
      console.log('📡 應用啟動時處於離線狀態');
      document.body.classList.add('offline-mode');
      showOfflineBanner();
    }

    // ==================== 頁面可見性處理 ====================
    // 解決手機切後臺/鎖屏後驗證碼不準確的問題
    
    /**
     * 當頁面從後臺切回前臺時，重新整理所有驗證碼
     * 原因：移動瀏覽器會暫停後臺頁面的定時器，導致驗證碼和倒計時不同步
     */
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        // 頁面變為可見（從後臺切回前臺）
        console.log('📱 頁面恢復可見，重新整理所有驗證碼');
        
        // 立即重新整理所有OTP驗證碼，確保時間同步
        if (typeof secrets !== 'undefined' && secrets && secrets.length > 0) {
          console.log('🔄 正在重新整理 ' + secrets.length + ' 個驗證碼...');
          
          // 併發重新整理所有驗證碼
          Promise.all(
            secrets.map(secret => {
              if (typeof updateOTP === 'function') {
                return updateOTP(secret.id);
              }
              return Promise.resolve();
            })
          ).then(() => {
            console.log('✅ 所有驗證碼已重新整理完成');
          }).catch(err => {
            console.error('❌ 重新整理驗證碼時出錯:', err);
          });
        }
      } else {
        // 頁面變為隱藏（切到後臺）
        console.log('📱 頁面進入後臺');
      }
    });

    /**
     * 監聽頁面獲得焦點事件（備用方案）
     * 某些瀏覽器在鎖屏解鎖時只會觸發focus而不觸發visibilitychange
     */
    window.addEventListener('focus', () => {
      console.log('📱 視窗獲得焦點');
      
      // 延遲100ms執行，避免與visibilitychange重複
      setTimeout(() => {
        if (typeof secrets !== 'undefined' && secrets && secrets.length > 0) {
          console.log('🔄 視窗焦點恢復，檢查並重新整理驗證碼');
          
          secrets.forEach(secret => {
            if (typeof updateOTP === 'function') {
              updateOTP(secret.id);
            }
          });
        }
      }, 100);
    });

    /**
     * 監聽頁面失去焦點事件
     */
    window.addEventListener('blur', () => {
      console.log('📱 視窗失去焦點');
    });

    /**
     * 使用 Page Visibility API 監控頁面活躍狀態
     * 提供更詳細的日誌用於除錯
     */
    if (typeof document.hidden !== 'undefined') {
      console.log('✅ Page Visibility API 已啟用');
      console.log('📊 當前頁面狀態:', document.hidden ? '隱藏' : '可見');
    } else {
      console.warn('⚠️  瀏覽器不支援 Page Visibility API');
    }

`;
}
