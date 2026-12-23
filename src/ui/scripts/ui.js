/**
 * UI 互動模組
 * 包含 Toast 提示、主題切換、模態框管理、滾動控制等 UI 互動功能
 */

/**
 * 取得 UI 互動相關程式碼
 * @returns {string} UI JavaScript 程式碼
 */
export function getUICode() {
	return `    // ========== UI 交互模块 ==========

    // Browsers can retain :focus-visible when a keyboard-focused button is
    // clicked again. Track input changes without blurring the current control.
    document.addEventListener('pointerdown', function() {
      document.documentElement.setAttribute('data-card-input', 'pointer');
    }, true);
    document.addEventListener('keydown', function(event) {
      if (!event.ctrlKey && !event.metaKey && !event.altKey) {
        document.documentElement.removeAttribute('data-card-input');
      }
    }, true);

    // Toast 提示相關變數
    let toastTimeout = null;
    let isToastVisible = false;
    let lastToastTime = 0;
    let toastGeneration = 0;

    function refreshToastLanguage() {
      toastGeneration += 1;
      if (toastTimeout) clearTimeout(toastTimeout);
      toastTimeout = null;
      isToastVisible = false;
      lastToastTime = 0;
      const toast = document.getElementById('centerToast');
      if (toast) {
        toast.classList.remove('show');
        toast.querySelector('.toast-message').textContent = '';
      }
    }

    // 顯示中間提示
    function showCenterToast(icon, message) {
      const now = Date.now();

      // 防止過於頻繁的toast呼叫（至少間隔100ms）
      if (now - lastToastTime < 100) {
        return;
      }
      lastToastTime = now;
      const generation = ++toastGeneration;
      const toast = document.getElementById('centerToast');
      const iconElement = toast.querySelector('.toast-icon');
      const messageElement = toast.querySelector('.toast-message');

      // 如果當前有toast正在顯示，先清除之前的定時器
      if (toastTimeout) {
        clearTimeout(toastTimeout);
        toastTimeout = null;
      }

      // 更新內容
      const feedbackIcon = icon === '✅' ? 'check' : icon === '❌' ? 'error' : icon === '⚠️' ? 'warning' : 'info';
      iconElement.innerHTML = dialogIcon(feedbackIcon);
      messageElement.textContent = message;

      // 如果toast已經顯示，先隱藏再顯示，確保動畫效果
      if (isToastVisible) {
        toast.classList.remove('show');
        // 等待隱藏動畫完成後再顯示新的toast
        setTimeout(() => {
          if (generation !== toastGeneration) return;
          toast.classList.add('show');
          isToastVisible = true;

          // 設定新的定時器
          toastTimeout = setTimeout(() => {
            if (generation !== toastGeneration) return;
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
          if (generation !== toastGeneration) return;
          toast.classList.remove('show');
          isToastVisible = false;
          toastTimeout = null;
        }, 2000);
      }
    }

    // Keep a single active change so an older cleanup cannot interrupt a newer fade.
    let themeChange = null;

    // 應用主題（支援過渡動畫）
    function applyTheme(theme, withTransition = false) {
      const root = document.documentElement;
      const nextTheme = theme === 'dark' || (theme !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches)
        ? 'dark' : 'light';
      if (nextTheme === (themeChange ? themeChange.theme : root.getAttribute('data-theme'))) return;

      const animate = withTransition && !document.hidden && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      // Only visible cards and group headings need a fade. Offscreen transitions
      // otherwise keep style/paint work running throughout the transition.
      // Read bounds BEFORE removing existing transition styles. A layout read
      // between removal and reapplication would finish the old fade immediately,
      // making a rapid reversal jump to the previous target color first.
      const surfaces = animate ? Array.from(document.querySelectorAll('.secret-card, .service-group-header')).filter(surface => {
        const rect = surface.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.right > 0 &&
          rect.top < window.innerHeight && rect.left < window.innerWidth;
      }) : [];

      const previous = themeChange;
      themeChange = null;
      if (previous) {
        if (previous.timer !== null) clearTimeout(previous.timer);
        if (previous.frame !== null) cancelAnimationFrame(previous.frame);
        previous.surfaces.forEach(surface => surface.classList.remove('theme-viewport-transition'));
      }
      root.classList.remove('theme-transition', 'theme-instant');
      surfaces.forEach(surface => surface.classList.add('theme-viewport-transition'));
      const change = { theme: nextTheme, timer: null, frame: null, surfaces };
      themeChange = change;
      const finish = () => {
        if (themeChange !== change) return;
        themeChange = null;
        surfaces.forEach(surface => surface.classList.remove('theme-viewport-transition'));
        root.classList.remove('theme-transition', 'theme-instant');
      };
      const afterPaint = (callback) => {
        change.frame = requestAnimationFrame(() => {
          if (themeChange !== change) return;
          change.frame = requestAnimationFrame(() => {
            change.frame = null;
            if (themeChange === change) callback();
          });
        });
      };

      root.classList.add(animate ? 'theme-transition' : 'theme-instant');
      root.setAttribute('data-theme', nextTheme);
      if (typeof notifyThemeRuntimeEnvironment === 'function') notifyThemeRuntimeEnvironment('theme');
      // Start cleanup after styles have painted, with a small margin over 180ms.
      afterPaint(() => {
        if (animate) change.timer = setTimeout(finish, 220);
        else finish();
      });
    }

    function initTheme() {
      // 主題已在 head 內聯指令碼中應用，這裡僅監聽系統主題變化
      window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
        const currentTheme = localStorage.getItem('theme') || 'auto';
        if (currentTheme === 'auto') {
          applyTheme('auto', true);
        }
      });
    }

    // 模態框管理
    function hideQRModal() {
      hideModal('qrModal');
    }

    function syncSecretDialogTranslations() {
      const title = document.getElementById('modalTitle');
      const titleKey = editingId ? 'editSecretTitle' : 'addSecretTitle';
      title.setAttribute('data-i18n', titleKey);
      title.textContent = typeof t === 'function' ? t(titleKey) : (editingId ? '编辑密钥' : '添加新密钥');

      const submitBtn = document.getElementById('submitBtn');
      const submitKey = secretDialogSubmission ? 'saving' : (editingId ? 'update' : 'save');
      submitBtn.setAttribute('data-i18n', submitKey);
      submitBtn.textContent = typeof t === 'function' ? t(submitKey)
        : (secretDialogSubmission ? '保存中...' : (editingId ? '更新' : '保存'));
      syncSecretAdvancedInfo();
    }

    function syncSecretAdvancedInfo() {
      const advancedInfo = document.getElementById('advancedInfo');
      const typeSelect = document.getElementById('secretType');
      if (!advancedInfo || !typeSelect) return;
      const selectedType = String(typeSelect.value || 'TOTP').toUpperCase();
      const key = selectedType === 'HOTP' ? 'secretAdvancedHotpHelp'
        : selectedType === 'STEAM' ? 'secretAdvancedSteamHelp'
          : 'secretAdvancedHelp';
      advancedInfo.setAttribute('data-i18n', key);
      advancedInfo.textContent = typeof t === 'function' ? t(key)
        : (selectedType === 'HOTP' ? 'HOTP使用计数器基准，每次生成后计数器自动递增'
          : selectedType === 'STEAM' ? 'Steam Guard 验证码固定为5位字符、30秒周期、SHA1算法'
            : '大多数2FA应用使用默认设置：TOTP、6位、30秒、SHA1算法');
    }

    // Options added by selectSecretFormValue() for the account being shown.
    function removeTemporarySecretFormOptions() {
      const form = document.getElementById('secretForm');
      if (!form) return;
      form.querySelectorAll('option[data-temporary-value]').forEach(option => option.remove());
    }

    function showSecretModal(onShow) {
      secretDialogCommandGuard = null;
      const modal = document.getElementById('secretModal');
      if (!modal) return;
      if (typeof trackModalClosed === 'function') trackModalClosed(modal);
      const generation = ++secretDialogGeneration;
      secretDialogSubmission = null;
      secretDialogQueuedOperationId = null;
      secretDialogStoredParams = null;
      removeTemporarySecretFormOptions();
      clearTimeout(secretDialogShowTimer);
      clearTimeout(secretDialogHideTimer);
      secretDialogShowTimer = null;
      secretDialogHideTimer = null;
      document.getElementById('submitBtn').disabled = false;
      modal.style.display = 'flex';
      if (!secretDialogOpen) disableBodyScroll();
      secretDialogOpen = true;
      onShow();
      syncSecretDialogTranslations();
      if (typeof trackModalOpen === 'function') trackModalOpen(modal);
      secretDialogShowTimer = setTimeout(() => {
        if (!secretDialogOpen || secretDialogGeneration !== generation) return;
        secretDialogShowTimer = null;
        modal.classList.add('show');
      }, 10);
    }

    function showAddModal(guard = {}) {
      showSecretModal(() => {
        secretDialogCommandGuard = guard;
        editingId = null;
        document.getElementById('secretForm').reset();
        document.getElementById('secretId').value = '';
      });
    }

    // 隱藏新增/編輯金鑰模態框
    function hideSecretModal() {
      const modal = document.getElementById('secretModal');
      if (!modal || !secretDialogOpen) return;
      secretDialogCommandGuard = null;
      if (typeof trackModalClosed === 'function') trackModalClosed(modal);
      const generation = ++secretDialogGeneration;
      secretDialogOpen = false;
      const submitBtn = document.getElementById('submitBtn');
      submitBtn.disabled = false;
      secretDialogSubmission = null;
      syncSecretDialogTranslations();
      clearTimeout(secretDialogShowTimer);
      clearTimeout(secretDialogHideTimer);
      secretDialogShowTimer = null;
      modal.classList.remove('show');
      secretDialogHideTimer = setTimeout(() => {
        if (secretDialogGeneration !== generation || secretDialogOpen) return;
        secretDialogHideTimer = null;
        modal.style.display = 'none';
        // Removed after the fade so the closing dialog never flips to a default.
        removeTemporarySecretFormOptions();
      }, 300);
      enableBodyScroll();
    }

    // 實用工具相關函式
    function showToolsModal() {
      showModal('toolsModal');
    }

    function hideToolsModal() {
      hideModal('toolsModal');
    }

    // 設定模態框相關函式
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
      if (actionPresentation === 'toolbar') return;
      // 剛剛結束拖拽時忽略本次點選，避免拖完立刻彈選單
      if (fabDragJustHappened) return;
      const mainBtn = document.getElementById('mainActionBtn');
      const submenu = document.getElementById('actionSubmenu');
      const overlay = document.getElementById('menuOverlay');

      if (!mainBtn || !submenu || !overlay) return;
      const isActive = mainBtn.classList.contains('active');

      if (isActive) {
        closeActionMenu();
      } else {
        openActionMenu();
      }
    }

    function openActionMenu() {
      if (actionPresentation === 'toolbar') return;
      const mainBtn = document.getElementById('mainActionBtn');
      const submenu = document.getElementById('actionSubmenu');
      const overlay = document.getElementById('menuOverlay');

      if (!mainBtn || !submenu || !overlay) return;
      mainBtn.classList.add('active');
      mainBtn.setAttribute('aria-expanded', 'true');
      submenu.classList.add('show');
      overlay.classList.add('show');

      // 根據 FAB 當前位置調整子選單展開方向，避免溢位視口
      updateSubmenuDirection();

      // 防止點選事件冒泡
      if (typeof event !== 'undefined' && event && typeof event.stopPropagation === 'function') {
        event.stopPropagation();
      }
    }

    function closeActionMenu() {
      const mainBtn = document.getElementById('mainActionBtn');
      const submenu = document.getElementById('actionSubmenu');
      const overlay = document.getElementById('menuOverlay');

      mainBtn?.classList.remove('active');
      mainBtn?.setAttribute('aria-expanded', 'false');
      submenu?.classList.remove('show');
      overlay?.classList.remove('show');
    }

    // 進階選項切換函式
    function toggleAdvancedOptions() {
      const checkbox = document.getElementById('showAdvanced');
      const options = document.getElementById('advancedOptions');

      if (checkbox.checked) {
        options.style.display = 'block';
        updateAdvancedOptionsForType(); // 根據當前型別調整UI
      } else {
        options.style.display = 'none';
      }
    }

    // 根據OTP型別更新進階選項UI
    function updateAdvancedOptionsForType() {
      const typeSelect = document.getElementById('secretType');
      const digitsGroup = document.getElementById('digitsGroup');
      const periodGroup = document.getElementById('periodGroup');
      const algorithmGroup = document.getElementById('algorithmGroup');
      const counterRow = document.getElementById('counterRow');
      const digitsSelect = document.getElementById('secretDigits');
      const periodSelect = document.getElementById('secretPeriod');
      const algorithmSelect = document.getElementById('secretAlgorithm');

      const selectedType = typeSelect.value;
      syncSecretAdvancedInfo();

      switch (selectedType) {
        case 'HOTP':
          // HOTP: 顯示位數、演算法、計數器，隱藏週期
          if (digitsSelect && digitsSelect.value === '5') {
            digitsSelect.querySelectorAll('option[data-temporary-value][value="5"]').forEach(opt => opt.remove());
            digitsSelect.value = '6';
          }
          digitsGroup.style.display = 'block';
          periodGroup.style.display = 'none';
          algorithmGroup.style.display = 'block';
          counterRow.style.display = 'block';
          break;

        case 'TOTP':
        default:
          // TOTP: 顯示位數、週期、演算法，隱藏計數器
          if (digitsSelect && digitsSelect.value === '5') {
            digitsSelect.querySelectorAll('option[data-temporary-value][value="5"]').forEach(opt => opt.remove());
            digitsSelect.value = '6';
          }
          digitsGroup.style.display = 'block';
          periodGroup.style.display = 'block';
          algorithmGroup.style.display = 'block';
          counterRow.style.display = 'none';
          break;

        case 'STEAM':
          // Steam Guard: 位數(5)、週期(30秒)、演算法(SHA1) 均固定，無需展示
          digitsGroup.style.display = 'none';
          periodGroup.style.display = 'none';
          algorithmGroup.style.display = 'none';
          counterRow.style.display = 'none';
          break;
      }
    }

    // ESC鍵關閉選單
    document.addEventListener('keydown', function(event) {
      if (event.key === 'Escape') {
        closeActionMenu();
      }
    });

    // ========== FAB 拖拽：右下角"+"按鈕可拖動並記住位置 ==========
    const FAB_POSITION_STORAGE_KEY = '2fa-fab-position';
    let fabDragJustHappened = false;
    let actionPresentation = 'floating';
    let disposeFABDrag = null;

    function setActionPresentation(mode) {
      const nextMode = mode === 'toolbar' ? 'toolbar' : 'floating';
      if (disposeFABDrag) { disposeFABDrag(); disposeFABDrag = null; }
      actionPresentation = nextMode;
      document.documentElement.setAttribute('data-actions-mode', nextMode);
      fabDragJustHappened = false;
      const fab = document.querySelector('.action-menu-float');
      const submenu = document.getElementById('actionSubmenu');
      if (fab) {
        fab.classList.remove('dragging');
        ['left','top','right','bottom'].forEach(name => fab.style.removeProperty(name));
      }
      if (submenu) ['left','top','right','bottom'].forEach(name => submenu.style.removeProperty(name));
      const initial = document.getElementById('fab-init-position');
      if (initial) initial.remove();
      if (document.getElementById('mainActionBtn') && submenu && document.getElementById('menuOverlay')) closeActionMenu();
      if (nextMode === 'floating') initFABDrag();
    }


    function loadFABPosition() {
      try {
        const raw = localStorage.getItem(FAB_POSITION_STORAGE_KEY);
        if (!raw) return null;
        const pos = JSON.parse(raw);
        if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.y)) return pos;
      } catch (e) {}
      return null;
    }

    function saveFABPosition(x, y) {
      if (actionPresentation !== 'floating') return;
      try {
        localStorage.setItem(FAB_POSITION_STORAGE_KEY, JSON.stringify({ x: x, y: y }));
      } catch (e) {}
    }

    function clampFABPosition(x, y, w, h) {
      const margin = 8;
      const vw = window.innerWidth || document.documentElement.clientWidth;
      const vh = window.innerHeight || document.documentElement.clientHeight;
      const maxX = Math.max(margin, vw - w - margin);
      const maxY = Math.max(margin, vh - h - margin);
      const clampedX = Math.min(Math.max(x, margin), maxX);
      const clampedY = Math.min(Math.max(y, margin), maxY);
      const headerControls = document.querySelector('.search-action-row');
      if (headerControls) {
        const controlsRect = headerControls.getBoundingClientRect();
        const overlapsHeader =
          clampedX < controlsRect.right + margin &&
          clampedX + w > controlsRect.left - margin &&
          clampedY < controlsRect.bottom + margin &&
          clampedY + h > controlsRect.top - margin;
        if (overlapsHeader) {
          // Move only as far as needed to clear the controls; never reset to the bottom.
          const candidates = [
            { x: clampedX, y: controlsRect.bottom + margin },
            { x: clampedX, y: controlsRect.top - h - margin },
            { x: controlsRect.left - w - margin, y: clampedY },
            { x: controlsRect.right + margin, y: clampedY }
          ].filter(pos => pos.x >= margin && pos.x <= maxX && pos.y >= margin && pos.y <= maxY);
          if (candidates.length) {
            return candidates.reduce((nearest, pos) =>
              Math.hypot(pos.x - clampedX, pos.y - clampedY) < Math.hypot(nearest.x - clampedX, nearest.y - clampedY)
                ? pos : nearest
            );
          }
        }
      }
      return {
        x: clampedX,
        y: clampedY
      };
    }

    function applyFABPosition(x, y) {
      if (actionPresentation !== 'floating') return null;
      const fab = document.querySelector('.action-menu-float');
      if (!fab) return null;
      const w = fab.offsetWidth || 48;
      const h = fab.offsetHeight || 48;
      const c = clampFABPosition(x, y, w, h);
      fab.style.left = c.x + 'px';
      fab.style.top = c.y + 'px';
      fab.style.right = 'auto';
      fab.style.bottom = 'auto';
      return c;
    }

    // 根據 FAB 位置自適應子選單展開方向（上/下、左/右）
    function updateSubmenuDirection() {
      if (actionPresentation !== 'floating') return;
      const fab = document.querySelector('.action-menu-float');
      const submenu = document.getElementById('actionSubmenu');
      if (!fab || !submenu) return;
      const fabRect = fab.getBoundingClientRect();
      const submenuW = submenu.offsetWidth || 180;
      const submenuH = submenu.offsetHeight || 350;
      const gap = 12;

      // 垂直方向：上方空間足夠時向上展開（保持預設行為），否則向下
      if (fabRect.top >= submenuH + gap) {
        submenu.style.top = 'auto';
        submenu.style.bottom = (fabRect.height + gap) + 'px';
      } else {
        submenu.style.bottom = 'auto';
        submenu.style.top = (fabRect.height + gap) + 'px';
      }

      // 水平方向：預設右對齊；FAB 偏左導致溢位時改為左對齊
      if (fabRect.right >= submenuW + 4) {
        submenu.style.right = '0';
        submenu.style.left = 'auto';
      } else {
        submenu.style.right = 'auto';
        submenu.style.left = '0';
      }
    }

    function initFABDrag() {
      if (actionPresentation !== 'floating' || disposeFABDrag) return;
      const fab = document.querySelector('.action-menu-float');
      const btn = document.getElementById('mainActionBtn');
      if (!fab || !btn) return;

      // 移除預注入的 FOUC 防閃 style（用了 !important，會勝過下方的 inline style）
      const initStyle = document.getElementById('fab-init-position');
      if (initStyle && initStyle.parentNode) {
        initStyle.parentNode.removeChild(initStyle);
      }

      // 還原上次儲存的位置
      const saved = loadFABPosition();
      if (saved) {
        const restored = applyFABPosition(saved.x, saved.y);
        if (restored && (restored.x !== saved.x || restored.y !== saved.y)) {
          saveFABPosition(restored.x, restored.y);
        }
      }

      let dragging = false;
      let moved = false;
      let startPx = 0;
      let startPy = 0;
      let startFx = 0;
      let startFy = 0;
      const DRAG_THRESHOLD = 5;
      let dragClickSuppressTimer = null;

      function getPoint(e) {
        if (e.touches && e.touches[0]) return e.touches[0];
        if (e.changedTouches && e.changedTouches[0]) return e.changedTouches[0];
        return e;
      }

      function onDown(e) {
        if (actionPresentation !== 'floating') return;
        if (e.button !== undefined && e.button !== 0) return;
        const p = getPoint(e);
        const rect = fab.getBoundingClientRect();
        dragging = true;
        moved = false;
        startPx = p.clientX;
        startPy = p.clientY;
        startFx = rect.left;
        startFy = rect.top;
        fab.classList.add('dragging');
      }

      function onMove(e) {
        if (!dragging || actionPresentation !== 'floating') return;
        const p = getPoint(e);
        const dx = p.clientX - startPx;
        const dy = p.clientY - startPy;
        if (!moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
        if (!moved) {
          moved = true;
          // 一旦判定為拖動，關閉已展開的選單
          const submenu = document.getElementById('actionSubmenu');
          if (submenu && submenu.classList.contains('show')) {
            closeActionMenu();
          }
        }
        if (e.cancelable) e.preventDefault();
        applyFABPosition(startFx + dx, startFy + dy);
      }

      function onUp(e) {
        if (!dragging || actionPresentation !== 'floating') return;
        dragging = false;
        fab.classList.remove('dragging');
        if (moved) {
          const rect = fab.getBoundingClientRect();
          saveFABPosition(rect.left, rect.top);
          // 觸控結束時阻止瀏覽器合成 click，避免拖完立刻彈選單
          if (e && e.cancelable && e.type && e.type.indexOf('touch') === 0) {
            e.preventDefault();
          }
          // 對滑鼠場景：通過下方 capture-phase click 守衛攔截即將到來的 click
          fabDragJustHappened = true;
          // 500ms 兜底超時，避免標誌位被卡住
          if (dragClickSuppressTimer) clearTimeout(dragClickSuppressTimer);
          dragClickSuppressTimer = setTimeout(function() {
            fabDragJustHappened = false;
            dragClickSuppressTimer = null;
          }, 500);
        }
      }

      btn.addEventListener('mousedown', onDown);
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);

      btn.addEventListener('touchstart', onDown, { passive: true });
      document.addEventListener('touchmove', onMove, { passive: false });
      document.addEventListener('touchend', onUp);
      document.addEventListener('touchcancel', onUp);

      // capture-phase 攔截拖拽結束後第一個 click，保證不會誤觸選單
      function onDragClick(e) {
        if (!fabDragJustHappened || !fab.contains(e.target)) {
          return;
        }
        fabDragJustHappened = false;
        if (dragClickSuppressTimer) {
          clearTimeout(dragClickSuppressTimer);
          dragClickSuppressTimer = null;
        }
        e.stopPropagation();
        e.preventDefault();
      }
      document.addEventListener('click', onDragClick, true);

      // 視窗尺寸變化時重新約束位置，並把約束後的座標寫回 storage，
      // 保證下次進入顯示的位置與上次可見狀態一致
      function onFABResize() {
        if (actionPresentation !== 'floating') return;
        if (fab.style.left || fab.style.top) {
          const rect = fab.getBoundingClientRect();
          const next = applyFABPosition(rect.left, rect.top);
          if (next) saveFABPosition(next.x, next.y);
        }
      }
      window.addEventListener('resize', onFABResize);
      disposeFABDrag = function() {
        dragging = false;
        moved = false;
        fab.classList.remove('dragging');
        if (dragClickSuppressTimer) clearTimeout(dragClickSuppressTimer);
        btn.removeEventListener('mousedown', onDown);
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
        btn.removeEventListener('touchstart', onDown);
        document.removeEventListener('touchmove', onMove);
        document.removeEventListener('touchend', onUp);
        document.removeEventListener('touchcancel', onUp);
        document.removeEventListener('click', onDragClick, true);
        window.removeEventListener('resize', onFABResize);
      };
    }
`;
}

/** Host-owned flows remain reachable when the account view uses a different DOM. */
export function getHostFlowsCode() {
	return `
    const themeHostDialogOwners = new Map();
    const themeHostChildren = new Map();
    const themeHostSuspensions = new WeakMap();
    function themeModalVisible(modal) {
      return Boolean(modal && modal.isConnected && !modal.hidden && !modal.inert && modal.style.display !== 'none'
        && (modal.style.display === 'flex' || modal.classList.contains('show')));
    }
    function focusThemeHostControl(target) {
      if (!target?.isConnected || target.disabled || target.closest?.('[hidden],[inert]')) return;
      const modal = target.closest?.('.modal');
      if (modal && (!themeModalVisible(modal) || modal.style.visibility === 'hidden')) return;
      target.focus?.({preventScroll:true});
    }
    // Keep the parent flow alive while its child is open. No delayed callback
    // can resurrect a dismissed parent or an invalidated application scope.
    function openThemeHostChild(parentId, childId, open, close, moduleName = 'tools') {
      const parent = document.getElementById(parentId);
      if (!themeModalVisible(parent)) return {status:'rejected',reason:'parent-unavailable'};
      const owner = themeHostDialogOwners.get(parentId);
      const parentSession = typeof modalSessions !== 'undefined' ? modalSessions.get(parent) : null;
      const session = typeof secretSessionGeneration === 'number' ? secretSessionGeneration : null;
      const trigger = parent.contains(document.activeElement) ? document.activeElement : parent.querySelector('.close-btn');
      const valid = () => themeModalVisible(parent)
        && (typeof modalSessions === 'undefined' || modalSessions.get(parent) === parentSession)
        && (session === null || secretSessionGeneration === session)
        && (!owner || (owner.active && owner.context.isCurrent() && themeHostDialogOwners.get(parentId) === owner));
      const pending = {};
      owner?.pendingChildren.add(pending);
      const invoke = () => {
        if (!valid()) return {status:'rejected',reason:'mount-invalidated'};
        if (themeHostChildren.has(childId) || themeModalVisible(document.getElementById(childId))) return {status:'rejected',reason:'dialog-busy'};
        const previousVisibility = parent.style.visibility;
        let observer, unsubscribe, ended = false;
        const child = document.getElementById(childId);
        const relation = {
          cancel() { finish(false); },
          owner
        };
        function finish(returning) {
          if (ended) return;
          ended = true; observer?.disconnect(); unsubscribe?.();
          if (themeHostChildren.get(childId) === relation) themeHostChildren.delete(childId);
          owner?.children.delete(relation);
          const ownsSuspension = themeHostSuspensions.get(parent) === relation;
          try {
            if (ownsSuspension && parent.style.visibility === 'hidden') {
              if (previousVisibility) parent.style.visibility = previousVisibility; else parent.style.removeProperty('visibility');
            }
            if (!returning && themeModalVisible(child)) close();
            if (ownsSuspension) {
              // Resolve inherited visibility with transitions still suspended.
              // Otherwise transition:all can leave the trigger unfocusable.
              const visibility = getComputedStyle(trigger?.isConnected ? trigger : parent).visibility;
              if (returning && valid() && visibility !== 'hidden' && visibility !== 'collapse') focusThemeHostControl(trigger);
            }
          } finally {
            // A focus/close handler can synchronously start a newer relation.
            if (themeHostSuspensions.get(parent) === relation) {
              themeHostSuspensions.delete(parent);
              parent.removeAttribute('data-theme-host-suspended');
            }
          }
        }
        try {
          open();
          if (!valid() || !themeModalVisible(child)) { finish(false); return {status:'rejected',reason:'dialog-unavailable'}; }
          themeHostChildren.set(childId, relation); owner?.children.add(relation);
          themeHostSuspensions.set(parent, relation);
          parent.setAttribute('data-theme-host-suspended', '');
          parent.style.visibility = 'hidden';
          const inspect = () => {
            if (!valid()) finish(false);
            else if (!themeModalVisible(child)) finish(true);
          };
          observer = new MutationObserver(records => {
            if (records.some(record => record.target === child || record.target === parent)) inspect();
          });
          observer.observe(document.body,{subtree:true,attributes:true,attributeFilter:['style','class','hidden','inert']});
          if (typeof accountStore !== 'undefined') unsubscribe = accountStore.subscribe(inspect);
          return {status:'opening'};
        } catch (error) { finish(false); throw error; }
      };
      const ready = () => { try { return invoke(); } finally { owner?.pendingChildren.delete(pending); } };
      if (moduleName && typeof loadModule === 'function') return loadModule(moduleName).then(ready, () => {
        owner?.pendingChildren.delete(pending);return {status:'rejected',reason:'module-unavailable'};
      });
      return ready();
    }
    function openThemeToolChild(childId, open, close) {
      if (themeModalVisible(document.getElementById('toolsModal'))) return openThemeHostChild('toolsModal',childId,open,close,null);
      return open();
    }
    function openToolsFromMenu(kind) {
      const entries = {
        'qr-decode':['qrDecodeModal',()=>{if(typeof ensureJsQR==='function')ensureJsQR().catch(()=>{});showQRDecodeModal();},()=>hideQRDecodeModal()],
        'qr-generate':['qrGenerateModal',()=>{if(typeof ensureQRCodeGen==='function')ensureQRCodeGen().catch(()=>{});showQRGenerateModal();},()=>hideQRGenerateModal()],
        base32:['base32Modal',()=>showBase32Modal(),()=>hideBase32Modal()],
        timestamp:['timestampModal',()=>showTimestampModal(),()=>hideTimestampModal()],
        'key-check':['keyCheckModal',()=>showKeyCheckModal(),()=>hideKeyCheckModal()],
        'key-generate':['keyGeneratorModal',()=>showKeyGeneratorModal(),()=>hideKeyGeneratorModal()]
      };
      const entry=entries[kind];
      return entry ? openThemeHostChild('toolsModal',...entry) : {status:'rejected',reason:'invalid-tool'};
    }
    function openThemeHostDialog(modalId, open, context, moduleName = null) {
      const invoke = () => {
        if (!context.isCurrent()) return { status: 'session-invalidated' };
        if (themeHostDialogOwners.get(modalId)?.active) return {status:'rejected',reason:'dialog-busy'};
        const owner = {active:true,context,children:new Set(),pendingChildren:new Set()};
        themeHostDialogOwners.set(modalId,owner);
        let observer = null;
        let opened = false;
        let settled = false;
        let finish;
        let ownedSecretGeneration = null;
        const originalSecretGeneration = typeof secretDialogGeneration === 'number' ? secretDialogGeneration : null;
        const captureSecretOwnership = () => { if (ownedSecretGeneration === null && modalId === 'secretModal' && typeof secretDialogGeneration === 'number' && secretDialogGeneration !== originalSecretGeneration && typeof secretDialogCommandGuard !== 'undefined' && secretDialogCommandGuard?.isCurrent === context.isCurrent) ownedSecretGeneration = secretDialogGeneration; };
        const invalidated = () => {
          const navigating = owner.children.size > 0 || owner.pendingChildren.size > 0;
          owner.active = false;
          for (const child of [...owner.children]) child.cancel();
          if (ownedSecretGeneration !== null && secretDialogGeneration === ownedSecretGeneration && typeof hideSecretModal === 'function') hideSecretModal();
          // An ordinary open settings form outlives its observer. Only a
          // still-owned aggregate transition is withdrawn with its child.
          if (navigating && ['settingsModal','toolsModal'].includes(modalId) && typeof hideModal === 'function') hideModal(modalId);
          finish({ status: 'rejected', reason: 'mount-invalidated' });
        };
        const closed = new Promise(resolve => { finish = result => {
          if (settled) return; settled = true; owner.active=false;
          owner.pendingChildren.clear();
          for (const child of [...owner.children]) child.cancel();
          if(themeHostDialogOwners.get(modalId)===owner)themeHostDialogOwners.delete(modalId);
          observer?.disconnect(); context.signal?.removeEventListener('abort', invalidated); resolve(result);
        }; });
        context.signal?.addEventListener('abort', invalidated, { once: true });
        const inspect = () => {
          const modal = document.getElementById(modalId);
          const visible = Boolean(modal && !modal.hidden && modal.style.display !== 'none' && (modal.style.display || modal.classList.contains('show')));
          if (visible) opened = true;
          else if (opened) finish({ status: 'closed' });
        };
        if (typeof MutationObserver === 'function') {
          observer = new MutationObserver(inspect);
          observer.observe(document.body, { attributes: true, childList: true, subtree: true, attributeFilter: ['style', 'class', 'hidden'] });
        }
        let result;
        try { result = open(); captureSecretOwnership(); inspect(); } catch { finish({ status: 'rejected', reason: 'flow-failed' }); return { closed }; }
        Promise.resolve(result).then(value => {
          captureSecretOwnership();
          inspect();
          if (value && ['rejected', 'session-invalidated', 'cancelled'].includes(value.status)) finish(value);
          else if (!opened) finish({ status: 'rejected', reason: 'dialog-unavailable' });
          else if (!observer) finish({ status: 'unknown', reason: 'dialog-observer-unavailable' });
        }, () => finish({ status: 'rejected', reason: 'flow-failed' }));
        return { closed };
      };
      if (moduleName && typeof loadModule === 'function') return loadModule(moduleName).then(invoke);
      return invoke();
    }

    function openThemeHostPanel(panelId, title, context) {
      const panel = document.getElementById(panelId);
      if (!panel) return { status: 'rejected', reason: 'panel-unavailable' };
      const oldParent = panel.parentNode;
      const oldNext = panel.nextSibling;
      let modal = document.getElementById('themeHostStatusModal');
      if (!modal) {
        modal = document.createElement('div'); modal.id = 'themeHostStatusModal'; modal.className = 'modal'; modal.style.display = 'none';
        modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal', 'true'); modal.dataset.part = 'dialog'; modal.dataset.dialogKind = 'passive';
        const content = document.createElement('div'); content.className = 'modal-content';
        const heading = document.createElement('h2'); heading.id = 'themeHostStatusTitle'; content.append(heading); modal.setAttribute('aria-labelledby', heading.id);
        const body = document.createElement('div'); body.id = 'themeHostStatusBody'; content.append(body);
        const close = document.createElement('button'); close.type = 'button'; close.className = 'btn btn-secondary'; close.setAttribute('data-dialog-dismiss',''); close.textContent = t('close'); close.onclick = () => hideModal('themeHostStatusModal'); content.append(close);
        modal.append(content); document.body.append(modal);
      }
      if (modal.style.display !== 'none') return { status: 'rejected', reason: 'dialog-busy' };
      document.getElementById('themeHostStatusTitle').textContent = title;
      const flow = openThemeHostDialog('themeHostStatusModal', () => {
        document.getElementById('themeHostStatusBody').append(panel);
        showModal('themeHostStatusModal');
      }, context);
      flow.closed?.then(() => {
        if (oldParent?.isConnected) oldParent.insertBefore(panel, oldNext?.parentNode === oldParent ? oldNext : null);
        else document.getElementById('hostThemePanels')?.append(panel);
      });
      return flow;
    }

    function getThemeHostHandlers() {
      const dialog = (id, open, context, moduleName) => openThemeHostDialog(id, open, context, moduleName);
      const tools = {
        'qr-decode': ['qrDecodeModal', () => showQRScanAndDecode()], 'qr-generate': ['qrGenerateModal', () => showQRGenerateTool()],
        'base32': ['base32Modal', () => showBase32Tool()], 'timestamp': ['timestampModal', () => showTimestampTool()],
        'key-check': ['keyCheckModal', () => showKeyCheckTool()], 'key-generate': ['keyGeneratorModal', () => showKeyGeneratorTool()]
      };
      const providers = { webdav: ['webdavModal', () => showWebdavTool()], s3: ['s3Modal', () => showS3Tool()], onedrive: ['oneDriveModal', () => showOneDriveTool()], gdrive: ['googleDriveModal', () => showGoogleDriveTool()] };
      return {
        login: (request, context) => dialog('loginModal', () => showLoginModal(), context),
        logout: async () => { const serverConfirmed = await logout(); return { status: serverConfirmed ? 'completed' : 'unknown', reason: serverConfirmed ? 'logout-server-confirmed' : 'logout-local-only' }; },
        'account-add': (request, context) => dialog('secretModal', () => showAddModal({ isCurrent: context.isCurrent }), context),
        'account-edit': (request, context) => dialog('secretModal', () => editSecret(request.account.id, { isCurrent: context.isCurrent }), context),
        'account-delete': (request, context) => deleteSecret(request.account.id, { isCurrent: context.isCurrent }),
        'account-qr': (request, context) => dialog('qrModal', () => showQRCode(request.account.id), context, 'qrcode'),
        'scan-import': (request, context) => dialog('qrScanModal', () => showQRScanner(), context, 'qrcode'),
        import: (request, context) => dialog('importModal', () => showImportModal(), context, 'import'),
        export: (request, context) => dialog('exportFormatModal', () => showExportFormatModal(), context, 'export'),
        backup: (request, context) => dialog('restoreModal', () => showRestoreModal(), context, 'backup'),
        tools: (request, context) => dialog('toolsModal', () => showToolsModal(), context),
        tool: (request, context) => { const [id, open] = tools[request.tool]; return dialog(id, open, context, 'tools'); },
        settings: (request, context) => dialog('settingsModal', () => { showSettingsModal(); switchSettingsTab(request.section); }, context),
        'sync-provider': (request, context) => { const [id, open] = providers[request.provider]; return dialog(id, open, context, 'tools'); },
        appearance: (request, context) => dialog('appearanceModal', () => window.showAppearanceEditor(), context, 'appearance'),
        recovery: () => { const result = getThemeRuntime().sdk.lifecycle.requestReload('recovery'); return result; },
        'hidden-accounts': (request, context) => { hiddenSecretsExpanded = true; renderHiddenSecretsNotice(); return openThemeHostPanel('hiddenSecrets', t('pageHiddenAccounts'), context); },
        'offline-queue': (request, context) => { offlineQueueExpanded = true; renderOfflineQueue(); void refreshOfflineQueue(); return openThemeHostPanel('offlineQueue', t('offlineQueueView'), context); },
        'offline-queue-edit': (request, context) => dialog('secretModal', () => openOfflineQueueEditor(request.operationId, { isCurrent: context.isCurrent }), context),
        'offline-queue-retry': (request, context) => changeOfflineQueueOperation('OFFLINE_QUEUE_RETRY', request.operationId, { isCurrent: context.isCurrent }),
        'offline-queue-cancel': (request, context) => changeOfflineQueueOperation('OFFLINE_QUEUE_CANCEL', request.operationId, { isCurrent: context.isCurrent }),
        'offline-queue-status-retry': () => refreshOfflineQueue(),
        extension: (request, context) => dialog('browserExtensionModal', () => showBrowserExtensionModal(), context),
        'pwa-install': () => triggerPwaInstallFromSettings(),
        'quick-otp': () => { window.location.assign('/otp'); return { status: 'completed' }; }
      };
    }
  `;
}
