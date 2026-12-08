/**
 * 搜尋和排序模組
 * 包含搜尋和排序金鑰的功能
 */

/**
 * 取得搜尋和排序相關程式碼
 * @returns {string} 搜尋 JavaScript 程式碼
 */
export function getSearchCode() {
	return `    // ========== 搜尋和排序模組 ==========

    // 排序相關變數
    let currentSortType = 'oldest-first';

    // 從 localStorage 恢復排序選擇
    function restoreSortPreference() {
      try {
        const savedSort = localStorage.getItem('2fa-sort-preference');
        if (savedSort) {
          currentSortType = savedSort;
          const sortSelect = document.getElementById('sortSelect');
          if (sortSelect) {
            sortSelect.value = savedSort;
          }
          markActiveSortOption(savedSort);
          console.log('✅ 已恢復排序設定:', savedSort);
        }
      } catch (e) {
        console.warn('⚠️  恢復排序設定失敗:', e);
      }
    }

    // 同步 popover 中的 active 高亮
    function markActiveSortOption(value) {
      document.querySelectorAll('.sort-option').forEach(o => {
        const match = o.dataset.sort === value;
        o.classList.toggle('active', match);
        o.setAttribute('aria-checked', match ? 'true' : 'false');
      });
    }

    // popover 選擇事件：寫入隱藏 select、關閉 popover、觸發排序
    function selectSort(value) {
      const sortSelect = document.getElementById('sortSelect');
      if (sortSelect) sortSelect.value = value;
      markActiveSortOption(value);
      const dropdown = document.getElementById('sortDropdown');
      if (dropdown) dropdown.removeAttribute('open');
      applySorting();
    }

    // 點選 popover 外或按 Escape 關閉
    function initSortDropdownOutsideClose() {
      document.addEventListener('click', (e) => {
        const dropdown = document.getElementById('sortDropdown');
        if (!dropdown || !dropdown.hasAttribute('open')) return;
        if (!dropdown.contains(e.target)) {
          dropdown.removeAttribute('open');
        }
      });
      document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        const dropdown = document.getElementById('sortDropdown');
        if (dropdown && dropdown.hasAttribute('open')) {
          dropdown.removeAttribute('open');
        }
      });
    }

    // 儲存排序選擇到 localStorage
    function saveSortPreference(sortType) {
      try {
        localStorage.setItem('2fa-sort-preference', sortType);
        console.log('💾 已儲存排序設定:', sortType);
      } catch (e) {
        console.warn('⚠️  儲存排序設定失敗:', e);
      }
    }

    // 搜尋過濾功能
    async function filterSecrets(query) {
      const trimmedQuery = query.trim().toLowerCase();
      currentSearchQuery = trimmedQuery;

      const searchClear = document.getElementById('searchClear');
      const searchStats = document.getElementById('searchStats');

      if (trimmedQuery) {
        searchClear.style.display = 'block';
      } else {
        searchClear.style.display = 'none';
      }

      if (!trimmedQuery) {
        filteredSecrets = [...secrets];
        searchStats.style.display = 'none';
        await renderFilteredSecrets();
        return;
      }

      filteredSecrets = secrets.filter(secret => {
        const serviceName = secret.name.toLowerCase();
        const accountName = (secret.account || '').toLowerCase();
        return serviceName.includes(trimmedQuery) || accountName.includes(trimmedQuery);
      });

      const totalCount = secrets.length;
      const foundCount = filteredSecrets.length;

      if (foundCount === 0) {
        searchStats.textContent = '未找到匹配的金鑰';
        searchStats.style.color = '#e74c3c';
      } else if (foundCount === totalCount) {
        searchStats.textContent = '顯示所有 ' + totalCount + ' 個金鑰';
        searchStats.style.color = '#27ae60';
      } else {
        searchStats.textContent = '找到 ' + foundCount + ' 個匹配金鑰（共 ' + totalCount + ' 個）';
        searchStats.style.color = '#3498db';
      }
      searchStats.style.display = 'block';

      await renderFilteredSecrets();
    }

    // 清除搜尋
    function clearSearch() {
      document.getElementById('searchInput').value = '';
      filterSecrets('');
      document.getElementById('searchInput').focus();
    }

    // 應用排序
    async function applySorting() {
      const sortSelect = document.getElementById('sortSelect');
      currentSortType = sortSelect.value;
      
      // 儲存使用者的排序選擇
      saveSortPreference(currentSortType);
      
      await renderFilteredSecrets();
    }

    // 排序金鑰
    function sortSecrets(secretsToSort, sortType) {
      if (!secretsToSort || secretsToSort.length === 0) {
        return secretsToSort;
      }

      const sortedSecrets = [...secretsToSort];

      switch (sortType) {
        case 'name-asc':
          return sortedSecrets.sort((a, b) => {
            const nameA = (a.name || '').toLowerCase();
            const nameB = (b.name || '').toLowerCase();
            return nameA.localeCompare(nameB, 'zh-TW');
          });

        case 'name-desc':
          return sortedSecrets.sort((a, b) => {
            const nameA = (a.name || '').toLowerCase();
            const nameB = (b.name || '').toLowerCase();
            return nameB.localeCompare(nameA, 'zh-TW');
          });

        case 'account-asc':
          return sortedSecrets.sort((a, b) => {
            const accountA = (a.account || '').toLowerCase();
            const accountB = (b.account || '').toLowerCase();
            return accountA.localeCompare(accountB, 'zh-TW');
          });

        case 'account-desc':
          return sortedSecrets.sort((a, b) => {
            const accountA = (a.account || '').toLowerCase();
            const accountB = (b.account || '').toLowerCase();
            return accountB.localeCompare(accountA, 'zh-TW');
          });

        case 'oldest-first':
          // 最早新增：按新增順序（保持原有順序）
          return sortedSecrets;

        case 'newest-first':
          // 最晚新增：按新增順序倒序
          return sortedSecrets.reverse();

        case 'default':
        default:
          // 相容舊版本，預設使用最早新增
          return sortedSecrets;
      }
    }
`;
}
