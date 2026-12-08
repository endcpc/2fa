/**
 * UI 互動模組
 * 包含 Toast 提示、主題切換、對話框管理、滾動控制等 UI 互動功能
 */

/**
 * 取得 UI 互動相關程式碼
 * @returns {string} UI JavaScript 程式碼
 */
export function getUICode() {
	return `    // ========== UI 互動模組 ==========

    // Toast 提示相關變數
    let toastTimeout = null;
    let isToastVisible = false;
    let lastToastTime = 0;

    // 顯示中間提示
    function showCenterToast(icon, message) {
      const now = Date.now();

      // 防止過於頻繁的toast呼叫（至少間隔100ms）
      if (now - lastToastTime < 100) {
        return;
      }
      lastToastTime = now;
      const toast = document.getElementById('centerToast');
      const iconElement = toast.querySelector('.toast-icon');
      const messageElement = toast.querySelector('.toast-message');

      // 如果當前有toast正在顯示，先清除之前的定時器
      if (toastTimeout) {
        clearTimeout(toastTimeout);
        toastTimeout = null;
      }

      // 更新內容
      iconElement.textContent = icon;
      messageElement.textContent = message;

      // 如果toast已經顯示，先隱藏再顯示，確保動畫效果
      if (isToastVisible) {
        toast.classList.remove('show');
        // 等待隱藏動畫完成後再顯示新的toast
        setTimeout(() => {
          toast.classList.add('show');
          isToastVisible = true;

          // 設定新的定時器
          toastTimeout = setTimeout(() => {
            toast.classList.remove('show');
            isToastVisible = false;
            toastTimeout = null;
          }, 2000);
        }, 125); // 等待隱藏動畫的一半時間 (0.25s / 2)
      } else {
        // 直接顯示toast
        toast.classList.add('show');
        isToastVisible = true;

        // 設定定時器
        toastTimeout = setTimeout(() => {
          toast.classList.remove('show');
          isToastVisible = false;
          toastTimeout = null;
        }, 2000);
      }
    }

    // 應用主題（支援過渡動畫）
    function applyTheme(theme, withTransition = false) {
      const root = document.documentElement;

      // 新增過渡類（如果需要動畫）
      if (withTransition && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        root.classList.add('theme-transition');

        // 過渡完成後移除類
        setTimeout(() => {
          root.classList.remove('theme-transition');
        }, 300);
      }

      // 設定主題屬性
      if (theme === 'dark') {
        root.setAttribute('data-theme', 'dark');
      } else if (theme === 'light') {
        root.setAttribute('data-theme', 'light');
      } else {
        // auto 模式：跟隨系統
        const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
        root.setAttribute('data-theme', prefersDark ? 'dark' : 'light');
      }
    }

    function initTheme() {
      // 主題已在 head 內聯指令碼中應用，這裡僅監聽系統主題變化
      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
        const currentTheme = localStorage.getItem('theme') || 'auto';
        if (currentTheme === 'auto') {
          applyTheme('auto');
        }
      });
    }

    // 對話框管理
    function hideQRModal() {
      const modal = document.getElementById('qrModal');
      if (!modal || !modal.classList.contains('show')) return;
      modal.classList.remove('show');
      setTimeout(() => modal.style.display = 'none', 300);
      enableBodyScroll();
    }

    function showAddModal() {
      showModal('secretModal', () => {
        editingId = null;
        document.getElementById('modalTitle').textContent = '新增新金鑰';
        document.getElementById('submitBtn').textContent = '儲存';
        document.getElementById('secretForm').reset();
        document.getElementById('secretId').value = '';
      });
    }

    // 隱藏新增/編輯金鑰對話框
    function hideSecretModal() {
      const modal = document.getElementById('secretModal');
      if (!modal || !modal.classList.contains('show')) return;
      modal.classList.remove('show');
      setTimeout(() => modal.style.display = 'none', 300);
      enableBodyScroll();
    }

    // 實用工具相關函式
    function showToolsModal() {
      showModal('toolsModal');
    }

    function hideToolsModal() {
      hideModal('toolsModal');
    }

    // 設定對話框相關函式
    function showSettingsModal() {
      showModal('settingsModal', () => {
        // 重置到第一個標籤頁
        switchSettingsTab('security');
      });
    }

    function hideSettingsModal() {
      hideModal('settingsModal');
    }

    // 摺疊式選單控制函式
    function toggleActionMenu() {
      const mainBtn = document.getElementById('mainActionBtn');
      const submenu = document.getElementById('actionSubmenu');
      const overlay = document.getElementById('menuOverlay');

      const isActive = mainBtn.classList.contains('active');

      if (isActive) {
        closeActionMenu();
      } else {
        openActionMenu();
      }
    }

    function openActionMenu() {
      const mainBtn = document.getElementById('mainActionBtn');
      const submenu = document.getElementById('actionSubmenu');
      const overlay = document.getElementById('menuOverlay');

      mainBtn.classList.add('active');
      submenu.classList.add('show');
      overlay.classList.add('show');

      // 防止點選事件冒泡
      event.stopPropagation();
    }

    function closeActionMenu() {
      const mainBtn = document.getElementById('mainActionBtn');
      const submenu = document.getElementById('actionSubmenu');
      const overlay = document.getElementById('menuOverlay');

      mainBtn.classList.remove('active');
      submenu.classList.remove('show');
      overlay.classList.remove('show');
    }

    // 進階選項切換函式
    function toggleAdvancedOptions() {
      const checkbox = document.getElementById('showAdvanced');
      const options = document.getElementById('advancedOptions');

      if (checkbox.checked) {
        options.style.display = 'block';
        updateAdvancedOptionsForType(); // 根據當前類型調整UI
      } else {
        options.style.display = 'none';
      }
    }

    // 根據OTP類型更新進階選項UI
    function updateAdvancedOptionsForType() {
      const typeSelect = document.getElementById('secretType');
      const digitsGroup = document.getElementById('digitsGroup');
      const periodGroup = document.getElementById('periodGroup');
      const algorithmGroup = document.getElementById('algorithmGroup');
      const counterRow = document.getElementById('counterRow');
      const advancedInfo = document.getElementById('advancedInfo');
      const digitsSelect = document.getElementById('secretDigits');
      const periodSelect = document.getElementById('secretPeriod');
      const algorithmSelect = document.getElementById('secretAlgorithm');

      const selectedType = typeSelect.value;

      switch (selectedType) {
        case 'HOTP':
          // HOTP: 顯示位數、演算法、計數器，隱藏週期
          digitsGroup.style.display = 'block';
          periodGroup.style.display = 'none';
          algorithmGroup.style.display = 'block';
          counterRow.style.display = 'block';
          advancedInfo.textContent = 'HOTP使用計數器基準，每次生成後計數器自動遞增';
          break;

        case 'TOTP':
        default:
          // TOTP: 顯示位數、週期、演算法，隱藏計數器
          digitsGroup.style.display = 'block';
          periodGroup.style.display = 'block';
          algorithmGroup.style.display = 'block';
          counterRow.style.display = 'none';
          advancedInfo.textContent = '大多數2FA應用使用預設設定：TOTP、6位、30秒、SHA1演算法';
          break;
      }
    }

    // ESC鍵關閉選單
    document.addEventListener('keydown', function(event) {
      if (event.key === 'Escape') {
        closeActionMenu();
      }
    });
`;
}
