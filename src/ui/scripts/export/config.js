/**
 * 匯出模組 - 格式設定
 * 包含二級格式選擇設定和排序函式
 */

/**
 * 取得匯出設定程式碼
 * @returns {string} JavaScript 程式碼
 */
export function getExportConfigCode() {
	return `
    // ========== 匯出設定模組 ==========

    // 需要二級選擇的格式設定
    const subFormatConfigs = {
      'freeotp-plus-multi': {
        title: '選擇 FreeOTP+ 匯出格式',
        options: [
          {
            id: 'freeotp-plus',
            icon: '🔓',
            name: 'FreeOTP+ 原生',
            ext: '.json',
            desc: '社群版原生格式，明文JSON檔案',
            compat: 'FreeOTP+ (Android)'
          },
          {
            id: 'freeotp-txt',
            icon: '🔓',
            name: '標準格式',
            ext: '.txt',
            desc: 'OTPAuth URL格式，相容所有驗證器',
            compat: '通用'
          }
        ]
      },
      'aegis-multi': {
        title: '選擇 Aegis 匯出格式',
        options: [
          {
            id: 'aegis',
            icon: '🔓',
            name: 'Aegis 原生',
            ext: '.json',
            desc: 'Aegis Authenticator 完整格式',
            compat: 'Aegis (Android)'
          },
          {
            id: 'aegis-txt',
            icon: '🔓',
            name: '標準格式',
            ext: '.txt',
            desc: 'OTPAuth URL格式，相容所有驗證器',
            compat: '通用'
          }
        ]
      },
      'authpro-multi': {
        title: '選擇 Authenticator Pro 匯出格式',
        options: [
          {
            id: 'authpro',
            icon: '🔓',
            name: 'Auth Pro 原生',
            ext: '.authpro',
            desc: 'Stratum 原生格式',
            compat: 'Authenticator Pro'
          },
          {
            id: 'authenticator-txt',
            icon: '🔓',
            name: '標準格式',
            ext: '.txt',
            desc: 'OTPAuth URL格式，相容所有驗證器',
            compat: '通用'
          }
        ]
      }
    };

    /**
     * 根據排序選項對金鑰進行排序
     * @param {Array} secretsArray - 金鑰陣列
     * @param {string} sortValue - 排序選項值 (如 'index-asc', 'name-desc')
     * @returns {Array} 排序後的金鑰陣列
     */
    function sortSecretsForExport(secretsArray, sortValue) {
      const [field, direction] = sortValue.split('-');
      const isAsc = direction === 'asc';

      // 新增順序：保持原陣列順序或倒序
      if (field === 'index') {
        return isAsc ? secretsArray : [...secretsArray].reverse();
      }

      return secretsArray.sort((a, b) => {
        let valueA, valueB;

        switch (field) {
          case 'name':
            valueA = (a.name || '').toLowerCase();
            valueB = (b.name || '').toLowerCase();
            break;
          case 'account':
            valueA = (a.account || '').toLowerCase();
            valueB = (b.account || '').toLowerCase();
            break;
          default:
            return 0;
        }

        if (valueA < valueB) return isAsc ? -1 : 1;
        if (valueA > valueB) return isAsc ? 1 : -1;
        return 0;
      });
    }

    // 選擇匯出格式
    function selectExportFormat(format) {
      // 隱藏格式選擇對話框
      hideExportFormatModal();

      try {
        // 取得排序選項
        const sortSelect = document.getElementById('exportSortOrder');
        const sortValue = sortSelect ? sortSelect.value : 'index-asc';

        // 複製並排序金鑰
        const secretsToExport = sortSecretsForExport([...secrets], sortValue);

        // 呼叫通用匯出函式
        exportSecretsAsFormat(secretsToExport, format);
      } catch (error) {
        console.error('匯出失敗:', error);
        showCenterToast('❌', '匯出失敗：' + error.message);
      }
    }
`;
}
