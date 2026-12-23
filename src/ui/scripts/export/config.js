/**
 * 匯出模組 - 格式配置
 * 包含二級格式選擇配置和排序函式
 */

/**
 * 取得匯出配置程式碼
 * @returns {string} JavaScript 程式碼
 */
export function getExportConfigCode() {
	return `
    // ========== 匯出配置模組 ==========

    // 需要二級選擇的格式配置
    function getSubFormatConfigs() { return {
      'freeotp-plus-multi': {
        title: t('transferFreeOTPFormat'),
        options: [
          {
            id: 'freeotp-plus',
            icon: '🔓',
            name: t('transferFreeOTPNative'),
            ext: '.json',
            desc: t('transferFreeOTPDesc'),
            compat: 'FreeOTP+ (Android)'
          },
          {
            id: 'freeotp-txt',
            icon: '🔓',
            name: t('transferStandardFormat'),
            ext: '.txt',
            desc: t('transferOTPAuthDesc'),
            compat: t('transferUniversal')
          }
        ]
      },
      'aegis-multi': {
        title: t('transferAegisFormat'),
        options: [
          {
            id: 'aegis',
            icon: '🔓',
            name: t('transferAegisNative'),
            ext: '.json',
            desc: t('transferAegisDesc'),
            compat: 'Aegis (Android)'
          },
          {
            id: 'aegis-txt',
            icon: '🔓',
            name: t('transferStandardFormat'),
            ext: '.txt',
            desc: t('transferOTPAuthDesc'),
            compat: t('transferUniversal')
          }
        ]
      },
      'authpro-multi': {
        title: t('transferAuthProFormat'),
        options: [
          {
            id: 'authpro',
            icon: '🔓',
            name: t('transferAuthProNative'),
            ext: '.authpro',
            desc: t('transferStratumDesc'),
            compat: 'Authenticator Pro'
          },
          {
            id: 'authenticator-txt',
            icon: '🔓',
            name: t('transferStandardFormat'),
            ext: '.txt',
            desc: t('transferOTPAuthDesc'),
            compat: t('transferUniversal')
          }
        ]
      },
      'bitwarden-auth-multi': {
        title: t('transferBitwardenFormat'),
        options: [
          {
            id: 'bitwarden-auth-csv',
            icon: '🔓',
            name: t('transferCSVFormat'),
            ext: '.csv',
            desc: t('transferCSVDesc'),
            compat: 'Bitwarden Authenticator'
          },
          {
            id: 'bitwarden-auth-json',
            icon: '🔓',
            name: t('transferJSONFormat'),
            ext: '.json',
            desc: t('transferJSONDesc'),
            compat: 'Bitwarden Authenticator'
          }
        ]
      }
    }; }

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
      // 隱藏格式選擇模態框
      hideExportFormatModal();

      if (typeof isExportEncryptionEnabled === 'function' && isExportEncryptionEnabled() &&
          typeof isBuiltInEncryptedOrQrFormat === 'function' && !isBuiltInEncryptedOrQrFormat(format)) {
        showEncryptedExportModal({ mode: 'secrets', format: format });
        return;
      }

      try {
        // 取得排序選項
        const sortSelect = document.getElementById('exportSortOrder');
        const sortValue = sortSelect ? sortSelect.value : 'index-asc';

        // 複製並排序金鑰
        const secretsToExport = sortSecretsForExport([...secrets], sortValue);

        // 呼叫通用匯出函式
        exportSecretsAsFormat(secretsToExport, format);
      } catch (error) {
        console.error('导出失败:', error);
        showCenterToast('❌', t('transferExportFailedPrefix') + error.message);
      }
    }
`;
}
