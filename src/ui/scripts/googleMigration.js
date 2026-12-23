/**
 * Google Authenticator 遷移模組
 * 支援 Google Authenticator 的匯入匯出功能
 *
 * 功能：
 * - 解析 otpauth-migration:// 格式的遷移QR 碼（匯入）
 * - 生成 otpauth-migration:// 格式的遷移QR 碼（匯出）
 * - Protobuf 編解碼
 */

import { LIMITS } from '../../utils/constants.js';
import { getTransferMessageLocalizerCode } from './transferMessages.js';

/**
 * 取得 Google 遷移相關程式碼
 * @returns {string} JavaScript 程式碼
 */
export function getGoogleMigrationCode() {
	return `${getTransferMessageLocalizerCode('localizeMigrationMessage')}
    // ========== Google Authenticator 遷移模組 ==========
    // 支援 otpauth-migration:// 格式的匯入匯出

    // ==================== Protobuf 解碼（匯入）====================

    /**
     * 處理 Google Authenticator 遷移QR 碼
     * 格式: otpauth-migration://offline?data=<base64-encoded-protobuf>
     */
    function processGoogleMigration(qrCodeData) {
      try {
        console.log('检测到 Google Authenticator 迁移格式');

        // 提取 data 引數
        const url = new URL(qrCodeData);
        const dataParam = url.searchParams.get('data');

        if (!dataParam) {
          showScannerError(() => t('transferMigrationNoData'));
          return;
        }

        // URLSearchParams.get 已完成 URL 解碼；將未編碼的 '+' 被還原出的空格恢復為 '+'
        const base64Data = dataParam.replace(/ /g, '+');
        const binaryData = atob(base64Data);
        const bytes = new Uint8Array(binaryData.length);
        for (let i = 0; i < binaryData.length; i++) {
          bytes[i] = binaryData.charCodeAt(i);
        }

        // 解析 Protobuf 資料
        const secrets = parseGoogleMigrationPayload(bytes);

        if (secrets.length === 0) {
          showScannerError(() => t('transferMigrationNoKeys'));
          return;
        }

        console.log('成功解析 ' + secrets.length + ' 个密钥:', secrets);

        // 關閉掃描器
        hideQRScanner();

        // 顯示匯入預覽。A new scan starts a new import, not a resumed one.
        window.pendingMigrationPriorSuccessCount = 0;
        window.pendingMigrationPriorFailCount = 0;
        window.pendingMigrationPriorFailures = [];
        window.pendingMigrationPriorQueuedCount = 0;
        showGoogleMigrationPreview(secrets);

      } catch (error) {
        console.error('解析 Google 迁移二维码失败:', error);
        showScannerError(() => t('transferMigrationParseFailed') + error.message);
      }
    }

    /**
     * 解析 Google Migration Payload (Protobuf 格式)
     * 簡化的 Protobuf 解碼器，專門用於解析 Google Authenticator 遷移格式
     */
    function parseGoogleMigrationPayload(bytes) {
      const secrets = [];

      // 使用 BigInt 讀取無符號 varint（最多 10 位元組，避免 32 位位運算溢位與負數長度死迴圈）
      function readVarintFrom(buf, state) {
        let result = 0n;
        let shift = 0n;
        for (let i = 0; i < 10; i++) {
          if (state.pos >= buf.length) {
            throw new Error('Unexpected end of protobuf varint');
          }
          const byte = buf[state.pos++];
          result |= BigInt(byte & 0x7F) << shift;
          if ((byte & 0x80) === 0) {
            return result;
          }
          shift += 7n;
        }
        throw new Error('Protobuf varint exceeds 64-bit limit');
      }

      function readLengthFrom(buf, state) {
        const lenBig = readVarintFrom(buf, state);
        if (lenBig < 0n || lenBig > BigInt(buf.length - state.pos)) {
          throw new Error('Invalid protobuf field length');
        }
        return Number(lenBig);
      }

      function skipUnknownWireType(buf, state, wireType) {
        if (wireType === 0) {
          readVarintFrom(buf, state);
        } else if (wireType === 1) {
          if (state.pos + 8 > buf.length) throw new Error('Truncated 64-bit field');
          state.pos += 8;
        } else if (wireType === 2) {
          const length = readLengthFrom(buf, state);
          state.pos += length;
        } else if (wireType === 5) {
          if (state.pos + 4 > buf.length) throw new Error('Truncated 32-bit field');
          state.pos += 4;
        } else {
          throw new Error('Unsupported protobuf wire type: ' + wireType);
        }
      }

      // 解析單個 OTP 引數
      function parseOtpParameters(data) {
        const otp = {
          secret: '',
          name: '',
          issuer: '',
          algorithm: 'SHA1',
          digits: 6,
          type: 'TOTP',
          counter: 0
        };

        const state = { pos: 0 };

        while (state.pos < data.length) {
          const tag = readVarintFrom(data, state);
          const fieldNumber = Number(tag >> 3n);
          const wireType = Number(tag & 0x07n);

          if (wireType === 0) {
            const valueBig = readVarintFrom(data, state);
            const value = Number(valueBig);

            switch (fieldNumber) {
              case 4: // algorithm
                otp.algorithm = ['SHA1', 'SHA1', 'SHA256', 'SHA512', 'MD5'][value] || 'SHA1';
                break;
              case 5: // digits
                otp.digits = value === 2 ? 8 : 6;
                break;
              case 6: // type
                otp.type = value === 1 ? 'HOTP' : 'TOTP';
                break;
              case 7: // counter (int64)
                otp.counter = valueBig <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(valueBig) : Number.MAX_SAFE_INTEGER;
                break;
            }
          } else if (wireType === 2) {
            const length = readLengthFrom(data, state);
            const fieldData = data.slice(state.pos, state.pos + length);
            state.pos += length;

            switch (fieldNumber) {
              case 1: // secret (bytes)
                otp.secret = bytesToBase32(fieldData);
                break;
              case 2: // name (string)
                otp.name = new TextDecoder().decode(fieldData);
                break;
              case 3: // issuer (string)
                otp.issuer = new TextDecoder().decode(fieldData);
                break;
            }
          } else {
            skipUnknownWireType(data, state, wireType);
          }
        }

        return otp;
      }

      // 解析主 payload
      const rootState = { pos: 0 };
      while (rootState.pos < bytes.length) {
        const tag = readVarintFrom(bytes, rootState);
        const fieldNumber = Number(tag >> 3n);
        const wireType = Number(tag & 0x07n);

        if (wireType === 2 && fieldNumber === 1) {
          const length = readLengthFrom(bytes, rootState);
          const otpData = bytes.slice(rootState.pos, rootState.pos + length);
          rootState.pos += length;
          const otp = parseOtpParameters(otpData);
          if (otp.secret) {
            secrets.push(otp);
          }
        } else {
          skipUnknownWireType(bytes, rootState, wireType);
        }
      }

      return secrets;
    }

    /**
     * 將位元組陣列轉換為 Base32 字串
     */
    function bytesToBase32(bytes) {
      const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
      let result = '';
      let bits = 0;
      let value = 0;

      for (let i = 0; i < bytes.length; i++) {
        value = (value << 8) | bytes[i];
        bits += 8;

        while (bits >= 5) {
          bits -= 5;
          result += alphabet[(value >> bits) & 0x1F];
        }
      }

      if (bits > 0) {
        result += alphabet[(value << (5 - bits)) & 0x1F];
      }

      return result;
    }

    // ==================== Protobuf 編碼（匯出）====================

    /**
     * 將 Base32 字串轉換為位元組陣列（bytesToBase32 的逆操作）
     */
    function base32ToBytes(base32String) {
      const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
      const cleanedInput = base32String.replace(/[\\s=]/g, '').toUpperCase();
      const bytes = [];
      let bits = 0;
      let value = 0;

      for (let i = 0; i < cleanedInput.length; i++) {
        const char = cleanedInput[i];
        const index = alphabet.indexOf(char);
        if (index === -1) continue; // 跳過無效字元

        value = (value << 5) | index;
        bits += 5;

        if (bits >= 8) {
          bits -= 8;
          bytes.push((value >> bits) & 0xFF);
        }
      }

      return new Uint8Array(bytes);
    }

    /**
     * 編碼 Protobuf Varint
     */
    function encodeVarint(value) {
      let v = typeof value === 'bigint' ? value : BigInt(Math.max(0, Math.trunc(Number(value) || 0)));
      const bytes = [];
      while (v > 0x7Fn) {
        bytes.push(Number((v & 0x7Fn) | 0x80n));
        v >>= 7n;
      }
      bytes.push(Number(v & 0x7Fn));
      return bytes;
    }

    /**
     * 編碼 Protobuf 長度字首欄位
     */
    function encodeLengthDelimited(fieldNumber, data) {
      const tag = (fieldNumber << 3) | 2; // wire type 2 = length-delimited
      const result = [];
      result.push(...encodeVarint(tag));
      result.push(...encodeVarint(data.length));
      for (let i = 0; i < data.length; i++) {
        result.push(data[i]);
      }
      return result;
    }

    /**
     * 編碼 Protobuf Varint 欄位
     */
    function encodeVarintField(fieldNumber, value) {
      const tag = (fieldNumber << 3) | 0; // wire type 0 = varint
      const result = [];
      result.push(...encodeVarint(tag));
      result.push(...encodeVarint(value));
      return result;
    }

    /**
     * 編碼單個 OTP 引數為 Protobuf 格式
     */
    function encodeOtpParameters(secret) {
      const result = [];

      // Field 1: secret (bytes) - Base32 解碼後的二進位制
      const secretBytes = base32ToBytes(secret.secret || '');
      result.push(...encodeLengthDelimited(1, secretBytes));

      // Field 2: name (string) - 帳戶名
      const name = secret.account || secret.name || '';
      const nameBytes = new TextEncoder().encode(name);
      result.push(...encodeLengthDelimited(2, nameBytes));

      // Field 3: issuer (string) - 服務名
      const issuer = secret.name || '';
      const issuerBytes = new TextEncoder().encode(issuer);
      result.push(...encodeLengthDelimited(3, issuerBytes));

      // Field 4: algorithm (varint)
      // Google: 0=UNSPECIFIED, 1=SHA1, 2=SHA256, 3=SHA512, 4=MD5
      const algorithmMap = { 'SHA1': 1, 'SHA256': 2, 'SHA512': 3, 'MD5': 4 };
      const algorithm = algorithmMap[(secret.algorithm || 'SHA1').toUpperCase()] || 1;
      result.push(...encodeVarintField(4, algorithm));

      // Field 5: digits (varint)
      // Google: 0=UNSPECIFIED, 1=SIX, 2=EIGHT
      const digitsValue = (secret.digits || 6) === 8 ? 2 : 1;
      result.push(...encodeVarintField(5, digitsValue));

      // Field 6: type (varint)
      // Google: 0=UNSPECIFIED, 1=HOTP, 2=TOTP
      const typeValue = (secret.type || 'TOTP').toUpperCase() === 'HOTP' ? 1 : 2;
      result.push(...encodeVarintField(6, typeValue));

      // Field 7: counter (varint) - 僅 HOTP 需要
      if ((secret.type || 'TOTP').toUpperCase() === 'HOTP') {
        result.push(...encodeVarintField(7, secret.counter || 0));
      }

      return new Uint8Array(result);
    }

    /**
     * 生成 Google Migration Payload
     * @param {Array} secrets - 金鑰陣列
     * @param {Object} batchInfo - 批次信息
     * @param {number} batchInfo.totalBatches - 總QR 碼數量
     * @param {number} batchInfo.batchIndex - 當前QR 碼索引 (0-based)
     * @param {number} batchInfo.batchId - 批次ID (所有QR 碼使用相同ID)
     * @returns {Uint8Array} Protobuf 編碼的 payload
     */
    function generateGoogleMigrationPayload(secrets, batchInfo = {}) {
      const result = [];

      // 每個金鑰作為 Field 1 (repeated otp_parameters)
      for (const secret of secrets) {
        const otpData = encodeOtpParameters(secret);
        result.push(...encodeLengthDelimited(1, otpData));
      }

      // Field 2: version (int32) = 1
      result.push(...encodeVarintField(2, 1));

      // Field 3: batch_size (int32) = 總QR 碼數量
      const totalBatches = batchInfo.totalBatches || 1;
      result.push(...encodeVarintField(3, totalBatches));

      // Field 4: batch_index (int32) = 當前QR 碼索引
      const batchIndex = batchInfo.batchIndex || 0;
      result.push(...encodeVarintField(4, batchIndex));

      // Field 5: batch_id (int32) - 批次ID (所有QR 碼使用相同ID)
      const batchId = batchInfo.batchId || Math.floor(Math.random() * 1000000);
      result.push(...encodeVarintField(5, batchId));

      return new Uint8Array(result);
    }

    /**
     * 生成 Google Migration URL
     * @param {Array} secrets - 金鑰陣列
     * @param {Object} batchInfo - 批次信息
     * @returns {string} otpauth-migration:// URL
     */
    function generateGoogleMigrationURL(secrets, batchInfo = {}) {
      const payload = generateGoogleMigrationPayload(secrets, batchInfo);

      // 轉換為 Base64
      let binary = '';
      for (let i = 0; i < payload.length; i++) {
        binary += String.fromCharCode(payload[i]);
      }
      const base64Data = btoa(binary);

      // URL 編碼
      const encodedData = encodeURIComponent(base64Data);

      return 'otpauth-migration://offline?data=' + encodedData;
    }

    // ==================== 匯出 UI ====================

    /**
     * 顯示匯出到 Google Authenticator 的模態框
     */
    let currentGoogleImportResult = null;
    let googleQRCodeRenderId = 0;
    let googleMigrationImportInProgress = false;
    // Counts previews opened for new selections. An import that finishes after
    // another preview opened must leave that preview and its selection alone.
    let googleMigrationPreviewGeneration = 0;
    // A request that never answers would otherwise keep every later import waiting.
    const GOOGLE_MIGRATION_IMPORT_TIMEOUT_MS = 60000;

    // Replace a dialog of the same kind. One still on screen holds a scroll
    // lock, which is released unless the replacement keeps using it.
    function replaceGoogleMigrationModal(id, keepLock) {
      document.querySelectorAll('#' + id).forEach(function(modal) {
        const holdsLock = modal.dataset.closing !== 'true';
        modal.remove();
        if (holdsLock && !keepLock) enableBodyScroll();
      });
    }

    function revealGoogleMigrationModal(modal) {
      modal.dataset.dialogKind = modal.id === 'migrationPreviewModal' ? 'form' : 'passive';
      if (typeof trackModalOpen === 'function') trackModalOpen(modal);
      setTimeout(function() {
        if (modal.isConnected && modal.dataset.closing !== 'true') modal.classList.add('show');
      }, 10);
    }

    function dismissGoogleMigrationModal(id) {
      const modal = document.getElementById(id);
      if (!modal || modal.dataset.closing === 'true') return;
      // The exit animation keeps display:flex until removal; treat it as closed immediately.
      if (typeof trackModalClosed === 'function') trackModalClosed(modal);
      modal.dataset.closing = 'true';
      modal.inert = true;
      modal.classList.remove('show');
      setTimeout(function() { modal.remove(); }, 300);
      enableBodyScroll();
    }

    function refreshGoogleMigrationTranslations() {
      function rerender(id, render) {
        const modal = document.getElementById(id);
        if (!modal || modal.dataset.closing === 'true' || !(modal.classList.contains('show') || modal.style.display === 'flex')) return;
        const selections = Array.from(modal.querySelectorAll('input[type="checkbox"]')).map(input => [input.id, input.checked]);
        const list = modal.querySelector('.export-secret-list, .migration-preview-list');
        const scrollTop = list?.scrollTop || 0;
        render();
        selections.forEach(([inputId, checked]) => { const input = document.getElementById(inputId); if (input) input.checked = checked; });
        const refreshedList = document.getElementById(id)?.querySelector('.export-secret-list, .migration-preview-list');
        if (refreshedList) refreshedList.scrollTop = scrollTop;
      }
      rerender('exportToGoogleModal', () => showExportToGoogleModal(true));
      // The preview uses data-i18n so applyTranslations updates it in place.
      // Replacing it would promote it above a pending discard confirmation and
      // disconnect the close button that the original dismissal is waiting on.
      if (currentGoogleImportResult) rerender('importResultModal', () => showImportResultModal(...currentGoogleImportResult, true));
      if (window.exportQRCodeBatches) rerender('exportQRCodeModal', () => showExportQRCodeModal(window.exportQRCodeBatches, window.exportQRCodeCurrentPage || 0, window.exportQRCodeBatchId));
    }

    // The label the account card shows, also for older blank names. Display
    // only: the data itself keeps the stored name.
    function googleExportDisplayName(secret) {
      if (typeof getSecretDisplayName === 'function') return getSecretDisplayName(secret);
      const name = secret && typeof secret.name === 'string' ? secret.name : '';
      return name.trim() ? name : t('transferUnnamed');
    }

    function showExportToGoogleModal(refreshOnly = false) {
      if (!secrets || secrets.length === 0) {
        showCenterToast('⚠️', t('transferNoExportAlt'));
        return;
      }

      if (refreshOnly) document.getElementById('exportToGoogleModal')?.remove();

      // 建立匯出選擇模態框
      const modal = document.createElement('div');
      modal.id = 'exportToGoogleModal';
      modal.className = 'modal fab-modal';
      modal.style.display = 'flex';

      const content = document.createElement('div');
      content.className = 'modal-content fab-modal-content';

      content.innerHTML =
        '<div class="modal-header">' +
          '<h2>' + escapeHTML(t('transferGoogleExport')) + '</h2>' +
          '<button class="close-btn" type="button" aria-label="' + escapeHTML(t('transferCloseDialog')) + '" data-dialog-dismiss onclick="closeExportToGoogleModal()">' + dialogIcon('close') + '</button>' +
        '</div>' +
        '<div class="modal-body">' +
          '<p style="margin-bottom: 15px; color: var(--text-secondary);">' + escapeHTML(t('transferSelectExportPrefix')) + '<strong>' + secrets.length + '</strong>' + escapeHTML(t('transferCountClose')) + '</p>' +
          '<div style="margin-bottom: 15px; display: flex; gap: 10px;">' +
            '<button class="btn btn-secondary btn-sm" onclick="selectAllExportSecrets(true)">' + escapeHTML(t('transferSelectAll')) + '</button>' +
            '<button class="btn btn-secondary btn-sm" onclick="selectAllExportSecrets(false)">' + escapeHTML(t('transferDeselectAll')) + '</button>' +
          '</div>' +
          '<div class="export-secret-list dialog-transfer-list">' +
            secrets.map(function(s, i) {
              const isSteam = String(s.type || 'TOTP').toUpperCase() === 'STEAM';
              return '<div class="export-secret-item" style="padding: 12px; border-bottom: 1px solid var(--border-primary); display: flex; align-items: center; gap: 10px;' + (isSteam ? ' opacity: 0.65;' : '') + '">' +
                '<input type="checkbox" id="export-' + i + '" ' + (isSteam ? 'disabled' : 'checked') + ' style="width: 18px; height: 18px;">' +
                '<div style="flex: 1; min-width: 0;">' +
                  '<div style="font-weight: 600; color: var(--text-primary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">' + escapeHTML(googleExportDisplayName(s)) + '</div>' +
                  '<div style="font-size: var(--dialog-caption-size); color: var(--text-secondary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">' + escapeHTML(isSteam ? t('hiddenSecretUnsupported') : (s.account || '')) + '</div>' +
                '</div>' +
                '<span class="dialog-token-chip">' + escapeHTML(s.type || 'TOTP') + '</span>' +
              '</div>';
            }).join('') +
          '</div>' +
          '<div style="display: flex; gap: 10px;">' +
            '<button class="btn btn-secondary" style="flex: 1;" data-dialog-dismiss onclick="closeExportToGoogleModal()">' + escapeHTML(t('cancel')) + '</button>' +
            '<button class="btn btn-primary" style="flex: 1;" onclick="generateExportQRCodes()">' + escapeHTML(t('transferGenerateQR')) + '</button>' +
          '</div>' +
        '</div>';

      modal.appendChild(content);
      document.body.appendChild(modal);

      revealGoogleMigrationModal(modal);
      if (!refreshOnly) disableBodyScroll();
    }

    /**
     * 關閉匯出到 Google 模態框
     */
    function closeExportToGoogleModal() {
      dismissGoogleMigrationModal('exportToGoogleModal');
    }

    /**
     * 全選/取消全選匯出金鑰
     */
    function selectAllExportSecrets(selectAll) {
      const checkboxes = document.querySelectorAll('[id^="export-"]');
      checkboxes.forEach(function(cb) {
        if (!cb.disabled) {
          cb.checked = selectAll;
        }
      });
    }

    /**
     * 生成匯出QR 碼
     */
    async function generateExportQRCodes() {
      // 取得選中的金鑰（Google 遷移協議不支援 Steam Guard）
      const selectedSecrets = secrets.filter(function(s, i) {
        if (String(s.type || 'TOTP').toUpperCase() === 'STEAM') return false;
        const checkbox = document.getElementById('export-' + i);
        return checkbox && !checkbox.disabled && checkbox.checked;
      });

      if (selectedSecrets.length === 0) {
        showCenterToast('⚠️', t('transferSelectKey'));
        return;
      }

      // 關閉選擇模態框
      closeExportToGoogleModal();

      // 分批處理（每批最多 10 個）
      const batchSize = 10;
      const batches = [];
      for (let i = 0; i < selectedSecrets.length; i += batchSize) {
        batches.push(selectedSecrets.slice(i, i + batchSize));
      }

      // 生成一個批次ID，所有QR 碼使用同一個ID
      const batchId = Math.floor(Math.random() * 1000000);

      // 顯示QR 碼
      showExportQRCodeModal(batches, 0, batchId);
    }

    /**
     * 顯示匯出QR 碼模態框
     * @param {Array} batches - 分批後的金鑰陣列
     * @param {number} currentPage - 當前頁碼
     * @param {number} batchId - 批次ID (所有QR 碼使用相同ID)
     */
    async function showExportQRCodeModal(batches, currentPage, batchId) {
      const renderId = ++googleQRCodeRenderId;
      const totalPages = batches.length;
      const currentBatch = batches[currentPage];

      // 生成當前批次的遷移 URL，傳入批次資訊
      const batchInfo = {
        totalBatches: totalPages,
        batchIndex: currentPage,
        batchId: batchId
      };
      const migrationURL = generateGoogleMigrationURL(currentBatch, batchInfo);

      // 建立或更新模態框（翻頁時複用同一個 modal，避免重複鎖定 body scroll）
      let modal = document.getElementById('exportQRCodeModal');
      if (modal?.dataset.closing === 'true') {
        modal.remove();
        modal = null;
      }
      const wasAlreadyOpen = !!modal && (modal.classList.contains('show') || modal.style.display === 'flex');
      if (!modal) {
        modal = document.createElement('div');
        modal.id = 'exportQRCodeModal';
        modal.className = 'modal fab-modal-sm';
        modal.style.display = 'flex';
        document.body.appendChild(modal);
      }

      const startIndex = currentPage * 10 + 1;
      const endIndex = Math.min((currentPage + 1) * 10, (currentPage * 10) + currentBatch.length);
      const totalSecrets = batches.reduce(function(sum, b) { return sum + b.length; }, 0);

      modal.innerHTML =
        '<div class="modal-content fab-modal-sm-content">' +
          '<div class="modal-header">' +
            '<h2>' + escapeHTML(t('transferGoogleScan')) + '</h2>' +
            '<button class="close-btn" type="button" aria-label="' + escapeHTML(t('transferCloseDialog')) + '" data-dialog-dismiss onclick="closeExportQRCodeModal()">' + dialogIcon('close') + '</button>' +
          '</div>' +
          '<div class="modal-body">' +
            (totalPages > 1 ?
              '<p style="margin-bottom: 10px; color: var(--text-secondary);">' + escapeHTML(t('transferQRPage', { page: currentPage + 1, pages: totalPages, start: startIndex, end: endIndex, total: totalSecrets })) + '</p>' :
              '<p style="margin-bottom: 10px; color: var(--text-secondary);">' + escapeHTML(t('transferTotalPrefix')) + totalSecrets + escapeHTML(t('transferKeysSuffix')) + '</p>'
            ) +
            '<div class="qr-code-container dialog-qr-paper">' +
              '<div class="dialog-qr-loading">' + escapeHTML(t('transferGenerating')) + '</div>' +
            '</div>' +
            '<div style="margin-bottom: 15px; font-size: var(--dialog-caption-size); color: var(--text-tertiary);">' +
              t('transferGoogleScanHint') +
              (totalPages > 1 ? '<br>' + escapeHTML(t('transferScanAll', { count: totalPages })) : '') +
            '</div>' +
            (totalPages > 1 ?
              '<div style="display: flex; gap: 10px; margin-bottom: 15px;">' +
                '<button class="btn btn-secondary" style="flex: 1;" onclick="showExportQRCodePage(' + (currentPage - 1) + ')" ' + (currentPage === 0 ? 'disabled' : '') + '>' + escapeHTML(t('transferPrevious')) + '</button>' +
                '<button class="btn btn-secondary" style="flex: 1;" onclick="showExportQRCodePage(' + (currentPage + 1) + ')" ' + (currentPage === totalPages - 1 ? 'disabled' : '') + '>' + escapeHTML(t('transferNext')) + '</button>' +
              '</div>' : ''
            ) +
            '<button class="btn btn-primary" style="width: 100%;" data-dialog-dismiss onclick="closeExportQRCodeModal()">' + escapeHTML(t('completed')) + '</button>' +
          '</div>' +
        '</div>';

      // 儲存批次資料和batchId供翻頁使用
      window.exportQRCodeBatches = batches;
      window.exportQRCodeCurrentPage = currentPage;
      window.exportQRCodeBatchId = batchId;

      revealGoogleMigrationModal(modal);
      // 僅首次開啟時鎖 body scroll；翻頁複用同一 modal 不再重複加鎖
      if (!wasAlreadyOpen) {
        disableBodyScroll();
      }

      // 生成QR 碼
      try {
        const qrDataURL = await generateQRCodeDataURL(migrationURL, { width: 250, height: 250 });
        if (renderId !== googleQRCodeRenderId || document.getElementById('exportQRCodeModal') !== modal) return;
        const container = modal.querySelector('.qr-code-container');
        container.innerHTML = '<img class="dialog-migration-qr" src="' + qrDataURL + '" alt="' + escapeHTML(t('transferMigrationQRAlt')) + '">';
      } catch (error) {
        if (renderId !== googleQRCodeRenderId || document.getElementById('exportQRCodeModal') !== modal) return;
        console.error('生成二维码失败:', error);
        const container = modal.querySelector('.qr-code-container');
        container.innerHTML = '<div class="dialog-qr-failed">' + escapeHTML(t('transferGenerationFailed') + localizeMigrationMessage(error.message)) + '</div>';
      }
    }

    /**
     * 切換匯出QR 碼頁面
     */
    function showExportQRCodePage(page) {
      if (window.exportQRCodeBatches && page >= 0 && page < window.exportQRCodeBatches.length) {
        showExportQRCodeModal(window.exportQRCodeBatches, page, window.exportQRCodeBatchId);
      }
    }

    /**
     * 關閉匯出QR 碼模態框
     */
    function closeExportQRCodeModal() {
      googleQRCodeRenderId += 1;
      dismissGoogleMigrationModal('exportQRCodeModal');
      window.exportQRCodeBatches = null;
      window.exportQRCodeBatchId = null;
    }

    // ==================== 匯入 UI ====================

    /**
     * 顯示 Google 遷移匯入預覽
     */
    // The service name saved for an entry. The server trims names and rejects
    // blank ones, so a blank issuer falls back to the account label like a
    // text import does.
    function googleMigrationEntryNames(secret) {
      let serviceName = String(secret.issuer || '').trim();
      let accountName = String(secret.name || '').trim();

      if (!serviceName && accountName.includes(':')) {
        const parts = accountName.split(':');
        serviceName = parts[0].trim();
        accountName = parts.slice(1).join(':').trim();
      }

      return { serviceName: serviceName || accountName, accountName };
    }

    // The service name an entry is saved with. The preview shows the same one,
    // so an entry without issuer and name is not previewed as another label.
    function googleMigrationSavedServiceName(secret) {
      return googleMigrationEntryNames(secret).serviceName || t('transferImportedKey');
    }

    function showGoogleMigrationPreview(parsedSecrets) {
      // 冪等：若上一次 closeMigrationPreview 的 300ms 延遲移除還沒觸發，
      // 先立即移除舊 modal，避免新舊兩個同 id modal 在 DOM 中短暫共存
      replaceGoogleMigrationModal('migrationPreviewModal', false);
      googleMigrationPreviewGeneration += 1;

      // 建立預覽模態框
      const modal = document.createElement('div');
      modal.id = 'migrationPreviewModal';
      modal.className = 'modal fab-modal';
      modal.style.display = 'flex';

      const content = document.createElement('div');
      content.className = 'modal-content fab-modal-content';

      content.innerHTML =
        '<div class="modal-header">' +
          '<h2 data-i18n="transferGoogleImport">' + escapeHTML(t('transferGoogleImport')) + '</h2>' +
          '<button class="close-btn" type="button" aria-label="' + escapeHTML(t('transferCloseDialog')) + '" data-i18n-aria-label="transferCloseDialog" data-dialog-dismiss onclick="closeMigrationPreview()">' + dialogIcon('close') + '</button>' +
        '</div>' +
        '<div class="modal-body">' +
          '<p data-i18n="transferMigrationConfirm" data-i18n-params="' + escapeHTML(JSON.stringify({ count: parsedSecrets.length })) + '" style="margin-bottom: 15px; color: var(--text-secondary);">' + escapeHTML(t('transferMigrationConfirm', { count: parsedSecrets.length })) + '</p>' +
          '<div class="migration-preview-list dialog-transfer-list">' +
            parsedSecrets.map(function(s, i) {
              return '<div class="migration-preview-item" style="padding: 12px; border-bottom: 1px solid var(--border-primary); display: flex; align-items: center; gap: 10px;">' +
                '<input type="checkbox" id="migrate-' + i + '" checked style="width: 18px; height: 18px;">' +
                '<div style="flex: 1; min-width: 0;">' +
                  '<div' + (googleMigrationEntryNames(s).serviceName ? '' : ' data-i18n="transferImportedKey"') + ' style="font-weight: 600; color: var(--text-primary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">' + escapeHTML(googleMigrationSavedServiceName(s)) + '</div>' +
                  '<div style="font-size: var(--dialog-caption-size); color: var(--text-secondary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">' + escapeHTML(s.name || '') + '</div>' +
                '</div>' +
                '<span class="dialog-token-chip">' + escapeHTML(s.type || 'TOTP') + '</span>' +
              '</div>';
            }).join('') +
          '</div>' +
          '<div style="display: flex; gap: 10px;">' +
            '<button class="btn btn-secondary" style="flex: 1;" data-i18n="cancel" data-dialog-dismiss onclick="closeMigrationPreview()">' + escapeHTML(t('cancel')) + '</button>' +
            '<button class="btn btn-primary" style="flex: 1;" data-i18n="transferImportSelected" onclick="confirmGoogleMigration()">' + escapeHTML(t('transferImportSelected')) + '</button>' +
          '</div>' +
        '</div>';

      modal.appendChild(content);
      document.body.appendChild(modal);

      // 儲存金鑰資料供匯入使用
      window.pendingMigrationSecrets = parsedSecrets;

      revealGoogleMigrationModal(modal);
      disableBodyScroll();
    }

    /**
     * 關閉遷移預覽模態框
     */
    function closeMigrationPreview(preservePendingSecrets) {
      dismissGoogleMigrationModal('migrationPreviewModal');
      if (!preservePendingSecrets) {
        // 續傳未觸發 / 使用者主動取消時，連帶清掉累計的失敗明細，避免下一次匯入串入舊狀態
        window.pendingMigrationSecrets = null;
        window.pendingMigrationPriorSuccessCount = 0;
        window.pendingMigrationPriorFailCount = 0;
        window.pendingMigrationPriorFailures = [];
        window.pendingMigrationPriorQueuedCount = 0;
      }
    }

    /**
     * 顯示匯入結果模態框（包含失敗詳情）
     */
    function showImportResultModal(successCount, failCount, failedDetails, refreshOnly = false) {
      currentGoogleImportResult = [successCount, failCount, failedDetails];
      const localizedDetails = Array.isArray(failedDetails)
        ? failedDetails.map(item => typeof item === 'string' ? localizeMigrationMessage(item) : '• ' + (item.name || t('transferUnknown')) + ': ' + localizeMigrationMessage(item.error || t('transferUnknownError'))).join('\\n')
        : localizeMigrationMessage(failedDetails);
      replaceGoogleMigrationModal('importResultModal', refreshOnly);
      // 建立結果模態框
      const modal = document.createElement('div');
      modal.id = 'importResultModal';
      modal.className = 'modal fab-modal-sm';
      modal.style.display = 'flex';

      const content = document.createElement('div');
      content.className = 'modal-content fab-modal-sm-content';

      content.innerHTML =
        '<div class="modal-header">' +
          '<h2>' + escapeHTML(t('transferImportResult')) + '</h2>' +
          '<button class="close-btn" type="button" aria-label="' + escapeHTML(t('transferCloseDialog')) + '" data-dialog-dismiss onclick="closeImportResultModal()">' + dialogIcon('close') + '</button>' +
        '</div>' +
        '<div class="modal-body">' +
          '<div style="text-align: center; margin-bottom: 20px;">' +
            '<div class="dialog-result-icon">' + dialogIcon(failCount ? 'warning' : 'check') + '</div>' +
            '<div style="font-size: var(--dialog-body-size); color: var(--text-primary);">' +
              escapeHTML(t('transferSuccessfulLabel')) + '<span style="color: var(--dialog-success); font-weight: bold;">' + successCount + '</span>' + escapeHTML(t('transferCountComma')) +
              escapeHTML(t('transferFailedLabel')) + '<span style="color: var(--dialog-danger); font-weight: bold;">' + failCount + '</span>' + escapeHTML(t('transferCountUnit')) +
            '</div>' +
          '</div>' +
          '<div class="dialog-transfer-summary">' +
            '<div style="font-weight: 600; margin-bottom: 10px; color: var(--dialog-danger);">' + escapeHTML(t('transferFailureDetails')) + '</div>' +
            '<div style="font-size: var(--dialog-caption-size); color: var(--text-secondary); white-space: pre-wrap; line-height: 1.6;">' + escapeHTML(localizedDetails) + '</div>' +
          '</div>' +
          '<div class="dialog-result-actions">' +
            '<button class="btn btn-primary" data-dialog-dismiss onclick="closeImportResultModal()">' + escapeHTML(t('ok')) + '</button>' +
          '</div>' +
        '</div>';

      modal.appendChild(content);
      document.body.appendChild(modal);

      revealGoogleMigrationModal(modal);
      if (!refreshOnly) disableBodyScroll();
    }

    /**
     * 關閉匯入結果模態框
     */
    function closeImportResultModal() {
      dismissGoogleMigrationModal('importResultModal');
    }

    /**
     * 確認匯入 Google 遷移的金鑰
     */
    // 由構建期從 LIMITS.BULK_IMPORT_CHUNK_SIZE 注入，與後端 batch.js/validation.js 保持一致
    const GOOGLE_MIGRATION_IMPORT_CHUNK_SIZE = ${LIMITS.BULK_IMPORT_CHUNK_SIZE};

    function splitGoogleMigrationImportItems(items, chunkSize) {
      const chunks = [];
      for (let i = 0; i < items.length; i += chunkSize) {
        chunks.push(items.slice(i, i + chunkSize));
      }
      return chunks;
    }

    async function readGoogleMigrationImportErrorMessage(response) {
      try {
        const error = await response.clone().json();
        return error.message || error.error || ('HTTP ' + response.status);
      } catch (jsonError) {
        try {
          const text = await response.text();
          return text || ('HTTP ' + response.status);
        } catch (textError) {
          return 'HTTP ' + response.status;
        }
      }
    }

    function createGoogleMigrationImportError(message, meta) {
      const error = new Error(message);
      Object.assign(error, meta);
      return error;
    }

    async function importGoogleMigrationSecretsIndividually(items, startIndex) {
      let successCount = 0;
      let failCount = 0;
      const results = [];

      for (let index = 0; index < items.length; index++) {
        const item = items[index];
        const globalIndex = startIndex + index;

        try {
          const response = await authenticatedFetch('/api/secrets', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(item)
          });

          if (response.ok) {
            successCount++;
            results.push({
              index: globalIndex,
              success: true,
              secret: {
                name: item.name
              }
            });
          } else {
            failCount++;
            const errorMessage = await readGoogleMigrationImportErrorMessage(response);
            results.push({
              index: globalIndex,
              success: false,
              error: errorMessage
            });
          }
        } catch (error) {
          failCount++;
          const errorMessage = error && error.message ? error.message : t('transferUnknownError');
          results.push({
            index: globalIndex,
            success: false,
            error: errorMessage
          });
        }
      }

      return { successCount, failCount, results };
    }

    async function importGoogleMigrationSecretsInChunks(items) {
      let successCount = 0;
      let failCount = 0;
      let queuedCount = 0;
      const results = [];
      const chunks = splitGoogleMigrationImportItems(items, GOOGLE_MIGRATION_IMPORT_CHUNK_SIZE);

      const sessionGeneration = typeof secretSessionGeneration === 'number' ? secretSessionGeneration : null;
      const isSessionStale = function() {
        return sessionGeneration !== null && typeof isSecretSessionCurrent === 'function' && !isSecretSessionCurrent(sessionGeneration);
      };

      for (let chunkIndex = 0; chunkIndex < chunks.length; chunkIndex++) {
        if (isSessionStale()) {
          throw createGoogleMigrationImportError(t('loginExpired'), {
            partialSuccessCount: successCount,
            partialFailCount: failCount,
            partialQueuedCount: queuedCount,
            processedItems: successCount + failCount + queuedCount,
            results: results.slice(),
            chunkIndex: chunkIndex + 1,
            chunkCount: chunks.length,
            authExpired: true
          });
        }
        const chunk = chunks[chunkIndex];
        const startIndex = chunkIndex * GOOGLE_MIGRATION_IMPORT_CHUNK_SIZE;
        // Covers the response body too. The server may still save a batch whose
        // request timed out, so that batch is reported with an unknown outcome.
        const controller = new AbortController();
        const timeoutId = setTimeout(function() { controller.abort(); }, GOOGLE_MIGRATION_IMPORT_TIMEOUT_MS);

        try {
          const response = await authenticatedFetch('/api/secrets/batch', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              secrets: chunk,
              immediateBackup: chunkIndex === chunks.length - 1,
              chunkIndex: chunkIndex + 1,
              chunkCount: chunks.length
            }),
            signal: controller.signal
          });

          if (isSessionStale()) {
            throw createGoogleMigrationImportError(t('loginExpired'), {
              partialSuccessCount: successCount,
              partialFailCount: failCount,
              partialQueuedCount: queuedCount,
              processedItems: successCount + failCount + queuedCount,
              results: results.slice(),
              chunkIndex: chunkIndex + 1,
              chunkCount: chunks.length,
              authExpired: true
            });
          }

          if (response.ok) {
            const result = await response.json();

            if (isSessionStale()) {
              throw createGoogleMigrationImportError(t('loginExpired'), {
                partialSuccessCount: successCount,
                partialFailCount: failCount,
                partialQueuedCount: queuedCount,
                processedItems: successCount + failCount + queuedCount,
                results: results.slice(),
                chunkIndex: chunkIndex + 1,
                chunkCount: chunks.length,
                authExpired: true
              });
            }

            // 離線時 Service Worker 只把這一片放進本機佇列（202），聯網後才真正匯入
            if (result && result.queued && result.offline) {
              queuedCount += chunk.length;
              continue;
            }

            const chunkSuccessCount = typeof result.successCount === 'number' ? result.successCount : chunk.length;
            const chunkFailCount = typeof result.failCount === 'number' ? result.failCount : 0;

            successCount += chunkSuccessCount;
            failCount += chunkFailCount;

            if (Array.isArray(result.results)) {
              result.results.forEach(function(itemResult, index) {
                results.push(Object.assign({}, itemResult, {
                  index: typeof itemResult.index === 'number' ? itemResult.index + startIndex : startIndex + index
                }));
              });
            }

            continue;
          }

          if (response.status === 401 || response.status === 403) {
            if (typeof handleUnauthorized === 'function') {
              if (sessionGeneration !== null) {
                handleUnauthorized(sessionGeneration);
              } else {
                handleUnauthorized();
              }
            }
            throw createGoogleMigrationImportError(t('transferBatchFailed', { index: (chunkIndex + 1), count: chunks.length, error: await readGoogleMigrationImportErrorMessage(response) }), {
              partialSuccessCount: successCount,
              partialFailCount: failCount,
              partialQueuedCount: queuedCount,
              processedItems: successCount + failCount + queuedCount,
              results: results.slice(),
              chunkIndex: chunkIndex + 1,
              chunkCount: chunks.length,
              authExpired: true
            });
          }

          if (response.status === 429) {
            throw createGoogleMigrationImportError(t('transferRateLimited'), {
              partialSuccessCount: successCount,
              partialFailCount: failCount,
              partialQueuedCount: queuedCount,
              processedItems: successCount + failCount + queuedCount,
              results: results.slice(),
              chunkIndex: chunkIndex + 1,
              chunkCount: chunks.length
            });
          }
          if (response.status >= 500) {
            throw createGoogleMigrationImportError(t('transferBatchResponseError', { index: (chunkIndex + 1), count: chunks.length }), {
              partialSuccessCount: successCount,
              partialFailCount: failCount,
              partialQueuedCount: queuedCount,
              processedItems: successCount + failCount + queuedCount,
              results: results.slice(),
              chunkIndex: chunkIndex + 1,
              chunkCount: chunks.length
            });
          }
          throw createGoogleMigrationImportError(t('transferBatchFailed', { index: (chunkIndex + 1), count: chunks.length, error: await readGoogleMigrationImportErrorMessage(response) }), {
            partialSuccessCount: successCount,
            partialFailCount: failCount,
            partialQueuedCount: queuedCount,
            processedItems: successCount + failCount + queuedCount,
            results: results.slice(),
            chunkIndex: chunkIndex + 1,
            chunkCount: chunks.length
          });

        } catch (error) {
          if (error && error.authExpired) {
            throw error;
          }
          throw createGoogleMigrationImportError(
            error instanceof Error && !controller.signal.aborted
              ? error.message
              : t('transferBatchRequestError', { index: (chunkIndex + 1), count: chunks.length }),
            {
              partialSuccessCount: successCount,
              partialFailCount: failCount,
              partialQueuedCount: queuedCount,
              processedItems: successCount + failCount + queuedCount,
              results: results.slice(),
              chunkIndex: chunkIndex + 1,
              chunkCount: chunks.length,
              cause: error
            }
          );
        } finally {
          clearTimeout(timeoutId);
        }
      }

      return { successCount, failCount, queuedCount, results };
    }

    async function confirmGoogleMigration() {
      if (googleMigrationImportInProgress) {
        // Keep this preview open; it can be imported once the current import ends.
        showCenterToast('⏳', t('transferImporting'));
        return;
      }
      const pendingSecrets = window.pendingMigrationSecrets;
      if (!pendingSecrets || pendingSecrets.length === 0) {
        showCenterToast('❌', t('transferNoImportKeys'));
        closeMigrationPreview();
        return;
      }

      const selectedSecrets = pendingSecrets.filter(function(s, i) {
        const checkbox = document.getElementById('migrate-' + i);
        return checkbox && checkbox.checked;
      });

      if (selectedSecrets.length === 0) {
        showCenterToast('⚠️', t('transferSelectKey'));
        return;
      }

      window.pendingMigrationSecrets = selectedSecrets.slice();
      closeMigrationPreview(true);
      const previewGeneration = googleMigrationPreviewGeneration;
      // False once another preview opened; its selection then owns the pending state.
      const ownsPendingState = () => googleMigrationPreviewGeneration === previewGeneration;
      showCenterToast('⏳', t('transferImportingCount', { count: selectedSecrets.length }));

      const secretsToImport = selectedSecrets.map(function(secret) {
        const accountName = googleMigrationEntryNames(secret).accountName;
        const serviceName = googleMigrationSavedServiceName(secret);

        return {
          name: serviceName,
          account: accountName,
          secret: secret.secret,
          type: secret.type,
          digits: secret.digits,
          algorithm: secret.algorithm,
          counter: secret.counter || 0
        };
      });

      // 本輪進入時從 prior 狀態繼承（續傳時非零），完成/部分失敗時再寫回。
      // 關鍵不變數：accumulate results across retries，讓最終 showImportResultModal 彙總整批（含早先分片裡被服務端拒絕的條目）
      const priorSuccessCountAtStart = typeof window.pendingMigrationPriorSuccessCount === 'number' ? window.pendingMigrationPriorSuccessCount : 0;
      const priorFailCountAtStart = typeof window.pendingMigrationPriorFailCount === 'number' ? window.pendingMigrationPriorFailCount : 0;
      const priorFailuresAtStart = Array.isArray(window.pendingMigrationPriorFailures) ? window.pendingMigrationPriorFailures.slice() : [];
      // 之前各輪離線時只進了本機佇列的條數，續傳完成後仍要提示它們待同步
      const priorQueuedCountAtStart = typeof window.pendingMigrationPriorQueuedCount === 'number' ? window.pendingMigrationPriorQueuedCount : 0;

      function buildFailureLine(originalSecret, errMsg) {
        const name = originalSecret ? googleMigrationSavedServiceName(originalSecret) : '';
        return { name, error: errMsg || '' };
      }

      googleMigrationImportInProgress = true;
      try {
        const importResult = await importGoogleMigrationSecretsInChunks(secretsToImport);
        const successCount = importResult.successCount;
        const failCount = importResult.failCount;
        const results = importResult.results;

        await loadSecrets();

        const thisRunFailures = (results || [])
          .filter(function(r) { return r && r.success === false; })
          .map(function(r) { return buildFailureLine(selectedSecrets[r.index], r.error); });

        const aggregateSuccess = priorSuccessCountAtStart + successCount;
        const aggregateFail = priorFailCountAtStart + failCount;
        const aggregateFailureLines = priorFailuresAtStart.concat(thisRunFailures);

        // 成功完成整批，清空續傳狀態
        if (ownsPendingState()) {
          window.pendingMigrationSecrets = null;
          window.pendingMigrationPriorSuccessCount = 0;
          window.pendingMigrationPriorFailCount = 0;
          window.pendingMigrationPriorFailures = [];
          window.pendingMigrationPriorQueuedCount = 0;
        }

        if (priorQueuedCountAtStart + importResult.queuedCount > 0) {
          // 未聯網的部分（含之前各輪）只在本機排隊，不能報成已匯入；同步進度見「未同步更改」
          showCenterToast('📥', t('coreQueued'));
        } else if (aggregateFail === 0) {
          showCenterToast('✅', t('transferImported', { count: aggregateSuccess }));
        }
        if (aggregateFail > 0) {
          showImportResultModal(aggregateSuccess, aggregateFail, aggregateFailureLines);
        }
      } catch (error) {
        console.error('Google 迁移批量导入出错:', error);
        if (error && error.authExpired) {
          return;
        }
        const partialSuccessCount = typeof error?.partialSuccessCount === 'number' ? error.partialSuccessCount : 0;
        const partialFailCount = typeof error?.partialFailCount === 'number' ? error.partialFailCount : 0;
        const processedItems = Math.min(
          typeof error?.processedItems === 'number' ? error.processedItems : partialSuccessCount + partialFailCount,
          selectedSecrets.length
        );
        const remainingSecrets = selectedSecrets.slice(processedItems);

        // 本輪已完成分片裡的失敗項（服務端返回的 per-item error）併入 prior 累計
        const thisRunFailures = Array.isArray(error?.results)
          ? error.results
              .filter(function(r) { return r && r.success === false; })
              .map(function(r) { return buildFailureLine(selectedSecrets[r.index], r.error); })
          : [];
        const aggregateSuccess = priorSuccessCountAtStart + partialSuccessCount;
        const aggregateFail = priorFailCountAtStart + partialFailCount;
        const aggregateFailureLines = priorFailuresAtStart.concat(thisRunFailures);

        await loadSecrets();

        if (remainingSecrets.length > 0) {
          // 續傳：把累計狀態持久化，下一輪 confirmGoogleMigration 會讀回來。
          // A newer preview keeps its own selection, so the rest of this
          // import is not kept and the message must not offer to continue it.
          const canContinue = ownsPendingState();
          if (canContinue) {
            window.pendingMigrationSecrets = remainingSecrets;
            window.pendingMigrationPriorSuccessCount = aggregateSuccess;
            window.pendingMigrationPriorFailCount = aggregateFail;
            window.pendingMigrationPriorFailures = aggregateFailureLines;
            window.pendingMigrationPriorQueuedCount = priorQueuedCountAtStart + (typeof error?.partialQueuedCount === 'number' ? error.partialQueuedCount : 0);
          }

          if (aggregateSuccess > 0) {
            showCenterToast('⚠️', canContinue
              ? t('transferMigrationPaused', { success: aggregateSuccess, remaining: remainingSecrets.length, error: error.message })
              : t('transferMigrationStopped', { success: aggregateSuccess, error: error.message }));
          } else {
            showCenterToast('❌', t('transferMigrationInterrupted', { remaining: remainingSecrets.length, error: error.message }));
          }
          if (canContinue && !error?.authExpired) showGoogleMigrationPreview(remainingSecrets);
        } else if (aggregateSuccess > 0 || aggregateFail > 0) {
          // 沒有剩餘可續傳、但本輪或之前已有實際處理結果：彙總展示，清空續傳狀態
          if (ownsPendingState()) {
            window.pendingMigrationSecrets = null;
            window.pendingMigrationPriorSuccessCount = 0;
            window.pendingMigrationPriorFailCount = 0;
            window.pendingMigrationPriorFailures = [];
            window.pendingMigrationPriorQueuedCount = 0;
          }

          if (aggregateFail === 0) {
            showCenterToast('⚠️', t('transferMigrationStopped', { success: aggregateSuccess, error: error.message }));
          } else {
            showImportResultModal(aggregateSuccess, aggregateFail, aggregateFailureLines);
          }
        } else {
          // 首輪未產生任何結果就失敗：重新開啟預覽，讓使用者整批重試
          // （showGoogleMigrationPreview 會把 selectedSecrets 寫回 window.pendingMigrationSecrets）
          showCenterToast('❌', t('transferImportFailed') + error.message);
          if (ownsPendingState() && !error?.authExpired) showGoogleMigrationPreview(selectedSecrets);
        }
      } finally {
        googleMigrationImportInProgress = false;
      }
    }
`;
}
