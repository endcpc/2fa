/**
 * 匯入核心邏輯模組
 * 包含 previewImport 和 executeImport 核心函式
 */

import { LIMITS } from '../../../utils/constants.js';

/**
 * 取得預覽匯入程式碼
 * @returns {string} JavaScript 程式碼
 */
export function getPreviewImportCode() {
	return `
    // ========== 預覽匯入 ==========

    let mpoPendingBytes = null;
    let mpoRequestGeneration = 0;
    let encryptedJsonPendingData = null;
    let encryptedJsonRequestGeneration = 0;
    let encryptedJsonDecryptingGeneration = 0;
    let decryptedExportDownloadPayload = null;

    function resetMpoPending() {
      mpoPendingBytes = null;
      mpoRequestGeneration += 1;
    }

    function resetEncryptedJsonPending() {
      encryptedJsonPendingData = null;
      encryptedJsonRequestGeneration += 1;
      encryptedJsonDecryptingGeneration = 0;
      decryptedExportDownloadPayload = null;
    }

    async function downloadDecryptedExportFile() {
      if (!decryptedExportDownloadPayload || typeof downloadFile !== 'function') return false;
      const { content, filename, mimeType } = decryptedExportDownloadPayload;
      const saved = await downloadFile(content, filename, mimeType);
      if (saved) {
        showCenterToast('✅', t('transferDecryptedFileDownloaded', { filename: filename }));
      }
      return saved;
    }

    function parsePlaintextImportText(rawText) {
      const text = String(rawText || '').replace(/^\\uFEFF/, '').trim();
      if (!text) {
        return { lines: [], errorMessage: t('transferNoValidData') };
      }

      const trimmedLower = text.toLowerCase();
      const isHtmlFormat = trimmedLower.startsWith('<!doctype html') ||
                          trimmedLower.startsWith('<html') ||
                          text.includes('class="otp-entry"') ||
                          text.includes('Ente Auth');
      if (isHtmlFormat) {
        const htmlLines = parseHTMLImport(text);
        if (htmlLines.length === 0) {
          return { lines: [], errorMessage: t('transferHTMLNoKeys') };
        }
        return { lines: htmlLines };
      }

      if (text.startsWith('{') || text.startsWith('[')) {
        let jsonData;
        try {
          jsonData = JSON.parse(text);
        } catch (jsonError) {
          console.log('JSON解析失败，按OTPAuth URL格式解析:', jsonError.message);
        }

        if (jsonData) {
          if (isEncryptedAegisJson(jsonData)) {
            return { lines: [], errorMessage: t('transferAegisEncryptedUnsupported') };
          }

          try {
            const jsonLines = parseJsonImport(jsonData);
            if (jsonLines.length === 0) {
              return { lines: [], errorMessage: t('transferNoValidData') };
            }
            return { lines: jsonLines };
          } catch (parseError) {
            console.error('JSON导入解析失败:', parseError);
            return { lines: [], errorMessage: parseError.message || t('transferJSONUnknown') };
          }
        }
      }

      const firstLine = text.split('\\n').find(l => l.trim()) || '';
      const trimmedFirst = firstLine.trim();
      const lowerFirst = trimmedFirst.toLowerCase();
      const isCsvFormat = Boolean(trimmedFirst) &&
        !lowerFirst.startsWith('otpauth://') &&
        (isKnownCSVHeader(trimmedFirst) ||
          (lowerFirst.includes('service') && lowerFirst.includes('secret') && trimmedFirst.includes(',')));
      if (isCsvFormat) {
        const csvLines = parseCSVImport(text);
        if (csvLines.length === 0) {
          return { lines: [], errorMessage: t('transferCSVNoKeys') };
        }
        return { lines: csvLines };
      }

      return { lines: text.split('\\n').filter(line => line.trim()) };
    }

    function renderParsedImportLines(lines, options = {}) {
      const previewList = document.getElementById('importPreviewList');
      const previewDiv = document.getElementById('importPreview');
      const executeBtn = document.getElementById('executeImportBtn');

      previewList.innerHTML = '';
      importPreviewRenderers = [];
      importPreviewData = [];

      if (options.decryptedFile) {
        const banner = document.createElement('div');
        banner.className = 'dialog-decrypted-banner';
        const fileInfo = options.decryptedFile;
        setImportPreviewRenderer(banner, () =>
          '<span>' + dialogIcon('check') + ' ' + escapeHTML(t('transferDecryptedFileReady', { filename: fileInfo.filename })) + '</span>' +
          '<button type="button" class="btn btn-secondary btn-sm" onclick="downloadDecryptedExportFile()">' +
          escapeHTML(t('transferDownloadDecryptedFile')) + '</button>');
        previewList.appendChild(banner);
      }

      let validCount = 0;
      let invalidCount = 0;
      let skippedCount = 0;

      lines.forEach((line, index) => {
        const structuredEntry = line !== null && typeof line === 'object';
        const trimmedLine = structuredEntry ? '' : String(line).trim();
        if (!structuredEntry && !trimmedLine) return;

        const item = document.createElement('div');
        item.className = 'import-preview-item';

        try {
          let { serviceName, account, secret, type, digits, period, algorithm, counter } = structuredEntry ? line : {};
          if (!structuredEntry) {
            const lowerTrimmedLine = trimmedLine.toLowerCase();
            if (!lowerTrimmedLine.startsWith('otpauth://totp/') && !lowerTrimmedLine.startsWith('otpauth://hotp/') && !lowerTrimmedLine.startsWith('otpauth://steam/')) {
              throw Object.assign(new Error(t('transferInvalidOTPAuth')), { i18nKey: 'transferInvalidOTPAuth' });
            }
            const fixedLine = trimmedLine.replace(/&amp%3B/g, '&');
            const url = new URL(fixedLine);
            type = url.protocol === 'otpauth:' ? url.hostname.toLowerCase() : 'totp';
            if (type === 'totp' && String(url.searchParams.get('encoder') || '').trim().toLowerCase() === 'steam') {
              type = 'steam';
            }
            secret = url.searchParams.get('secret');
            const issuer = url.searchParams.get('issuer') || '';
            digits = type === 'steam' ? 5 : parseInt(url.searchParams.get('digits')) || 6;
            algorithm = type === 'steam' ? 'SHA1' : (url.searchParams.get('algorithm') || 'SHA1').toUpperCase();
            period = type === 'steam' ? 30 : parseInt(url.searchParams.get('period')) || 30;
            counter = parseInt(url.searchParams.get('counter')) || 0;

            // 檢查 Ente Auth 格式的已刪除標記
            const codeDisplayParam = url.searchParams.get('codeDisplay');
            let isDeleted = false;
            if (codeDisplayParam) {
              try {
                const codeDisplay = JSON.parse(decodeURIComponent(codeDisplayParam));
                isDeleted = codeDisplay.trashed === true;
              } catch (e) {
                console.warn('解析 codeDisplay 失败:', e.message);
              }
            }

            if (isDeleted) {
              item.className += ' skipped';
              setImportPreviewRenderer(item, () =>
                '<div class="service-name">' + dialogIcon('info') + ' ' + escapeHTML(issuer || t('transferUnknownService')) + '</div>' +
                '<div class="account-name" data-i18n="transferDeletedSkip">' + escapeHTML(t('transferDeletedSkip')) + '</div>');
              previewList.appendChild(item);
              skippedCount++;
              return;
            }

            const decodeLabelPart = value => {
              try { return decodeURIComponent(value); } catch { return value; }
            };
            const rawPath = url.pathname.substring(1);
            serviceName = issuer;
            account = '';

            if (rawPath.includes(':')) {
              const rawPathParts = rawPath.split(':').map(decodeLabelPart);
              serviceName = rawPathParts[0] || issuer;
              account = rawPathParts.slice(1).join(':');
            } else {
              const decodedPath = decodeLabelPart(rawPath);
              if (issuer && decodedPath === issuer) {
                serviceName = issuer;
                account = '';
              } else {
                const rawPathParts = decodedPath.split(':');
                if (rawPathParts.length >= 2) {
                  serviceName = rawPathParts[0] || issuer;
                  account = rawPathParts.slice(1).join(':');
                } else if (rawPathParts.length === 1) {
                  if (issuer) {
                    serviceName = issuer;
                    account = rawPathParts[0];
                  } else {
                    serviceName = rawPathParts[0];
                  }
                }
              }
            }
          }

          serviceName = String(serviceName || '').trim();
          const cleanedSecret = secret ? String(secret).replace(/[\\s\\-+]/g, '') : secret;

          if (cleanedSecret && serviceName) {
            if (validateBase32(cleanedSecret)) {
              item.className += ' valid';

              const displayInfo = () => formatImportPreviewName(serviceName, type, digits, period, algorithm);

              setImportPreviewRenderer(item, () =>
                '<div class="service-name">' + dialogIcon('check') + ' ' + escapeHTML(displayInfo()) + '</div>' +
                '<div class="account-name">' + escapeHTML(account || t('transferNoAccount')) + '</div>');

              importPreviewData.push({
                serviceName: serviceName,
                account: account || '',
                secret: cleanedSecret.toUpperCase(),
                type: type,
                digits: digits,
                period: period,
                algorithm: algorithm,
                counter: counter,
                valid: true,
                line: index + 1
              });

              validCount++;
            } else {
              throw Object.assign(new Error(t('transferInvalidBase32')), { i18nKey: 'transferInvalidBase32' });
            }
          } else {
            throw Object.assign(new Error(t('transferMissingFields')), { i18nKey: 'transferMissingFields' });
          }
        } catch (error) {
          item.className += ' invalid';
          setImportPreviewRenderer(item, () =>
            '<div class="service-name">' + dialogIcon('error') + t('transferLinePrefix') + (index + 1) + escapeHTML(t('transferLineSuffix')) + '</div>' +
            '<div class="error-msg">' + escapeHTML(error.i18nKey ? t(error.i18nKey) : error.message) + '</div>');

          importPreviewData.push({
            line: index + 1,
            error: error.message,
            valid: false
          });

          invalidCount++;
        }

        previewList.appendChild(item);
      });

      updateImportStats(validCount, invalidCount, skippedCount);
      previewDiv.style.display = 'block';
      setTranslatedText(executeBtn, 'transferImport');
      executeBtn.disabled = validCount === 0;
      return validCount;
    }

    function showEncryptedJsonPasswordPrompt(envelope) {
      const previewList = document.getElementById('importPreviewList');
      const previewDiv = document.getElementById('importPreview');
      const executeBtn = document.getElementById('executeImportBtn');

      previewList.innerHTML = '';
      importPreviewRenderers = [];
      importPreviewData = [];

      const count = Number.isInteger(envelope && envelope.count) && envelope.count > 0 ? envelope.count : 0;
      const statsDiv = document.createElement('div');
      statsDiv.className = 'dialog-encrypted-import';
      statsDiv.innerHTML =
        '<strong data-i18n="transferEncryptedExportBackup">' + escapeHTML(t('transferEncryptedExportBackup')) + '</strong>' +
        '<p></p>' +
        '<div class="dialog-decrypt-controls">' +
        '<input type="password" id="encryptedJsonPassword" data-i18n-placeholder="transferBackupPasswordPlaceholder" placeholder="' + escapeHTML(t('transferBackupPasswordPlaceholder')) + '" data-i18n-aria-label="transferBackupPassword" aria-label="' + escapeHTML(t('transferBackupPassword')) + '">' +
        '<button type="button" onclick="decryptAndPreviewEncryptedJson()" class="btn btn-primary" data-i18n="transferDecrypt">' + escapeHTML(t('transferDecrypt')) + '</button>' +
        '</div>';

      const descEl = statsDiv.querySelector('p');
      const titleEl = statsDiv.querySelector('strong');
      const passwordInput = statsDiv.querySelector('#encryptedJsonPassword');
      const decryptBtn = statsDiv.querySelector('button');
      const refreshPromptText = () => {
        if (titleEl) titleEl.textContent = t('transferEncryptedExportBackup');
        if (descEl) {
          if (count > 0) {
            setTranslatedText(descEl, 'transferEncryptedCount', { count: count });
          } else {
            setTranslatedText(descEl, 'transferEncryptedExportDetected');
          }
        }
        if (passwordInput) {
          passwordInput.placeholder = t('transferBackupPasswordPlaceholder');
          passwordInput.setAttribute('aria-label', t('transferBackupPassword'));
        }
        if (decryptBtn) {
          const isBusy = encryptedJsonDecryptingGeneration !== 0 && encryptedJsonDecryptingGeneration === encryptedJsonRequestGeneration;
          setTranslatedText(decryptBtn, isBusy ? 'transferDecrypting' : 'transferDecrypt');
        }
      };
      importPreviewRenderers.push(refreshPromptText);
      refreshPromptText();

      if (passwordInput) {
        passwordInput.addEventListener('keydown', (event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            decryptAndPreviewEncryptedJson();
          }
        });
      }

      previewList.appendChild(statsDiv);
      previewDiv.style.display = 'block';
      executeBtn.disabled = true;
      setTranslatedText(executeBtn, 'transferDecryptFirst');
      updateImportStats(0, 0, 0);
    }

    async function decryptAndPreviewEncryptedJson() {
      if (!encryptedJsonPendingData) return;
      if (encryptedJsonDecryptingGeneration !== 0 && encryptedJsonDecryptingGeneration === encryptedJsonRequestGeneration) {
        return;
      }

      const input = document.getElementById('encryptedJsonPassword');
      const password = input ? input.value : '';
      if (!password) {
        showCenterToast('❌', t('transferDecryptPassword'));
        return;
      }

      const envelope = encryptedJsonPendingData;
      const generation = ++encryptedJsonRequestGeneration;
      encryptedJsonDecryptingGeneration = generation;
      const decryptButton = document.querySelector('#importPreviewList .dialog-decrypt-controls button');
      if (input) input.disabled = true;
      if (decryptButton) decryptButton.disabled = true;
      setTranslatedText(decryptButton, 'transferDecrypting');

      try {
        const decrypted = await decryptEncryptedAppExport(envelope, password);
        if (generation !== encryptedJsonRequestGeneration) return;

        let parsedLines;
        if (decrypted.jsonPayload) {
          parsedLines = parseAppJSON(decrypted.jsonPayload);
        } else {
          const parsed = parsePlaintextImportText(decrypted.text);
          if (parsed.errorMessage) {
            showCenterToast('❌', parsed.errorMessage);
            return;
          }
          parsedLines = parsed.lines;
        }

        if (!parsedLines || parsedLines.length === 0) {
          showCenterToast('⚠️', t('transferDecryptedNoKeys'));
          return;
        }

        encryptedJsonPendingData = null;
        if (input) input.value = '';
        decryptedExportDownloadPayload = {
          content: decrypted.text,
          filename: decrypted.payloadFilename,
          mimeType: decrypted.payloadMimeType,
          payloadFormat: decrypted.payloadFormat
        };

        const validCount = renderParsedImportLines(parsedLines, {
          decryptedFile: decryptedExportDownloadPayload
        });
        if (validCount > 0) {
          showCenterToast('✅', t('transferDecrypted', { count: validCount }));
        } else {
          showCenterToast('❌', t('transferDecryptedNoKeys'));
        }
      } catch (error) {
        if (generation !== encryptedJsonRequestGeneration) return;
        console.error('加密备份解密失败:', error);
        if (error && error.name === 'OperationError') {
          showCenterToast('❌', t('transferWrongPassword'));
        } else {
          const detail = error && error.message ? error.message : t('transferUnknownError');
          showCenterToast('❌', t('transferDecryptFailed') + detail);
        }
      } finally {
        if (generation === encryptedJsonRequestGeneration) {
          encryptedJsonDecryptingGeneration = 0;
          if (input && input.isConnected) input.disabled = false;
          if (decryptButton && decryptButton.isConnected) {
            decryptButton.disabled = false;
            setTranslatedText(decryptButton, 'transferDecrypt');
          }
        }
      }
    }

    /**
     * 渲染 Watt Toolkit .mpo 解密後的金鑰列表
     * @param {Array<Object>} entries - parseMpoBackup 返回的條目
     */
    function renderMpoEntries(entries) {
      const previewList = document.getElementById('importPreviewList');
      const previewDiv = document.getElementById('importPreview');
      const executeBtn = document.getElementById('executeImportBtn');

      previewList.innerHTML = '';
      importPreviewRenderers = [];
      importPreviewData = [];

      let validCount = 0;
      let invalidCount = 0;

      entries.forEach((entry, index) => {
        const cleanedSecret = entry.secret ? String(entry.secret).replace(/[\\s\\-+]/g, '').toUpperCase() : '';
        const item = document.createElement('div');

        if (cleanedSecret && validateBase32(cleanedSecret)) {
          item.className = 'import-preview-item valid';

          setImportPreviewRenderer(item, () =>
            '<div class="service-name">' + dialogIcon('check') + ' ' +
            escapeHTML(formatImportPreviewName(entry.serviceName, entry.type, entry.digits)) + '</div>' +
            '<div class="account-name">' + escapeHTML(entry.account || t('transferNoAccount')) + '</div>');

          importPreviewData.push({
            serviceName: entry.serviceName,
            account: entry.account || '',
            secret: cleanedSecret,
            type: entry.type || 'steam',
            digits: entry.digits || 5,
            period: entry.period || 30,
            algorithm: entry.algorithm || 'SHA1',
            counter: 0,
            valid: true,
            line: index + 1
          });
          validCount++;
        } else {
          item.className = 'import-preview-item invalid';
          setImportPreviewRenderer(item, () =>
            '<div class="service-name">' + dialogIcon('error') + t('transferLinePrefix') + (index + 1) + escapeHTML(t('transferLineSuffix')) + '</div>' +
            '<div class="error-msg">' + escapeHTML(t('transferInvalidBase32')) + '</div>');

          importPreviewData.push({
            line: index + 1,
            error: t('transferInvalidBase32'),
            valid: false
          });
          invalidCount++;
        }

        previewList.appendChild(item);
      });

      updateImportStats(validCount, invalidCount, 0);
      previewDiv.style.display = 'block';
      executeBtn.disabled = validCount === 0;
      setTranslatedText(executeBtn, 'transferImport');
      return validCount;
    }

    /**
     * 選中 .mpo 檔案後顯示密碼輸入框
     * @param {Uint8Array} bytes - 檔案二進位制內容
     */
    function showMpoPasswordPrompt() {
      const previewList = document.getElementById('importPreviewList');
      const previewDiv = document.getElementById('importPreview');
      const executeBtn = document.getElementById('executeImportBtn');

      previewList.innerHTML = '';
      importPreviewRenderers = [];

      const statsDiv = document.createElement('div');
      statsDiv.className = 'dialog-encrypted-import';
      statsDiv.innerHTML =
        '<strong>Watt Toolkit (.mpo)</strong>' +
        '<p>' + escapeHTML(t('transferMpoDetected')) + '</p>' +
        '<div class="dialog-decrypt-controls">' +
        '<input type="password" id="mpoPassword" data-i18n-placeholder="transferBackupPasswordPlaceholder" placeholder="' + escapeHTML(t('transferBackupPasswordPlaceholder')) + '" data-i18n-aria-label="transferBackupPassword" aria-label="' + escapeHTML(t('transferBackupPassword')) + '">' +
        '<button type="button" onclick="decryptAndPreviewMpo()" class="btn btn-primary" data-i18n="transferDecrypt">' + escapeHTML(t('transferDecrypt')) + '</button>' +
        '</div>';

      previewList.appendChild(statsDiv);
      previewDiv.style.display = 'block';
      executeBtn.disabled = true;
      setTranslatedText(executeBtn, 'transferDecryptFirst');
      updateImportStats(0, 0, 0);
    }

    function showMpoError(error) {
      console.error('解析 .mpo 备份失败:', error);
      if (error && (error.code === 'MPO_LOCAL_PROTECTED' || error.code === 'MPO_UNPROTECTED')) {
        showCenterToast('❌', t('transferDecryptFailed') + t('transferMpoLocalProtected'));
        return;
      }
      if (error && error.name === 'OperationError') {
        showCenterToast('❌', t('transferWrongPassword'));
        return;
      }
      const detail = error && error.message ? error.message : t('transferUnknownError');
      showCenterToast('❌', t('transferDecryptFailed') + detail);
    }

    /**
     * 選中 .mpo 檔案後直接嘗試解析；舊版無密碼匯出可直接預覽，加密匯出再詢問密碼
     * @param {Uint8Array} bytes - 檔案二進位制內容
     */
    async function previewMpoBackup(bytes) {
      const previewList = document.getElementById('importPreviewList');
      const previewDiv = document.getElementById('importPreview');
      const generation = ++mpoRequestGeneration;

      resetImportRetryState();
      resetImportProgress();
      resetEncryptedJsonPending();
      previewList.innerHTML = '';
      importPreviewRenderers = [];
      importPreviewData = [];
      mpoPendingBytes = bytes;
      document.getElementById('importText').value = '';

      try {
        const entries = await parseMpoBackup(bytes, '');
        if (generation !== mpoRequestGeneration) return;
        if (!entries.length) {
          previewDiv.style.display = 'block';
          showCenterToast('❌', t('transferDecryptedNoKeys'));
          return;
        }
        const validCount = renderMpoEntries(entries);
        if (validCount > 0) {
          showCenterToast('✅', t('transferDecrypted', { count: validCount }));
        } else {
          showCenterToast('❌', t('transferDecryptedNoKeys'));
        }
      } catch (error) {
        if (generation !== mpoRequestGeneration) return;
        if (error && error.code === 'MPO_PASSWORD_REQUIRED') {
          showMpoPasswordPrompt();
          return;
        }
        showMpoError(error);
      }
    }

    /**
     * 使用使用者輸入的密碼解密並預覽 .mpo 備份
     */
    async function decryptAndPreviewMpo() {
      if (!mpoPendingBytes) return;

      const input = document.getElementById('mpoPassword');
      const password = input ? input.value : '';
      if (!password) {
        showCenterToast('❌', t('transferDecryptPassword'));
        return;
      }

      const bytes = mpoPendingBytes;
      const generation = ++mpoRequestGeneration;
      const decryptButton = document.querySelector('#importPreviewList .dialog-decrypt-controls button');
      if (decryptButton) decryptButton.disabled = true;
      setTranslatedText(decryptButton, 'transferDecrypting');

      try {
        const entries = await parseMpoBackup(bytes, password);
        if (generation !== mpoRequestGeneration) return;
        if (!entries.length) {
          showCenterToast('❌', t('transferDecryptedNoKeys'));
          return;
        }
        const validCount = renderMpoEntries(entries);
        if (validCount > 0) {
          showCenterToast('✅', t('transferDecrypted', { count: validCount }));
        } else {
          showCenterToast('❌', t('transferDecryptedNoKeys'));
        }
      } catch (error) {
        if (generation !== mpoRequestGeneration) return;
        showMpoError(error);
      } finally {
        if (generation === mpoRequestGeneration && decryptButton && decryptButton.isConnected) {
          decryptButton.disabled = false;
          setTranslatedText(decryptButton, 'transferDecrypt');
        }
      }
    }

    // 預覽匯入
    function previewImport() {
      resetMpoPending();
      resetEncryptedJsonPending();
      const text = document.getElementById('importText').value.trim();
      if (!text) {
        showCenterToast('❌', t('transferImportRequired'));
        return;
      }

      const previewList = document.getElementById('importPreviewList');
      const previewDiv = document.getElementById('importPreview');
      const executeBtn = document.getElementById('executeImportBtn');

      previewList.innerHTML = '';
      importPreviewRenderers = [];
      importPreviewData = [];
      resetImportRetryState();
      // 新一輪預覽必須把上一輪殘留的進度條/累計成功失敗計數也一起清掉，
      // 否則"部分匯入後不關模態框直接改文本重新預覽"的場景裡，舊資料會繼續顯示在新預覽旁邊誤導使用者
      resetImportProgress();

      let validCount = 0;

      // 檢測 FreeOTP 加密備份格式
      const freeotpData = parseFreeOTPBackup(text);
      if (freeotpData) {
        freeotpBackupData = freeotpData;
        const tokenCount = Object.keys(freeotpData.tokenMeta).length;

        Object.entries(freeotpData.tokenMeta).forEach(([uuid, meta]) => {
          const item = document.createElement('div');
          item.className = 'import-preview-item valid';

          const issuer = meta.issuerExt || meta.issuerInt || '';
          const account = meta.label || '';
          const displayInfo = () => formatImportPreviewName(issuer, meta.type, meta.digits);

          setImportPreviewRenderer(item, () =>
            '<div class="service-name">' + dialogIcon('lock') + ' ' + escapeHTML(displayInfo()) + '</div>' +
            '<div class="account-name">' + escapeHTML(account || t('transferNeedsPassword')) + '</div>');

          previewList.appendChild(item);

          importPreviewData.push({
            serviceName: issuer,
            account: account,
            uuid: uuid,
            encrypted: true,
            valid: true
          });
          validCount++;
        });

        const statsDiv = document.createElement('div');
        statsDiv.className = 'dialog-encrypted-import';
        statsDiv.innerHTML =
          '<strong data-i18n="transferFreeOTPEncrypted">' + escapeHTML(t('transferFreeOTPEncrypted')) + '</strong>' +
          '<p>' + escapeHTML(t('transferDetectedPrefix')) + tokenCount + escapeHTML(t('transferEncryptedKeysSuffix')) + '</p>' +
          '<div class="dialog-decrypt-controls">' +
          '<input type="password" id="freeotpPassword" data-i18n-placeholder="transferBackupPasswordPlaceholder" placeholder="' + escapeHTML(t('transferBackupPasswordPlaceholder')) + '" data-i18n-aria-label="transferBackupPassword" aria-label="' + escapeHTML(t('transferBackupPassword')) + '">' +
          '<button type="button" onclick="decryptAndPreviewFreeOTP()" class="btn btn-primary" data-i18n="transferDecrypt">' + escapeHTML(t('transferDecrypt')) + '</button>' +
          '</div>';

        setTranslatedText(statsDiv.querySelector('p'), 'transferEncryptedCount', { count: tokenCount });
        previewList.insertBefore(statsDiv, previewList.firstChild);
        updateImportStats(validCount, 0, 0);
        previewDiv.style.display = 'block';
        executeBtn.disabled = true;
        setTranslatedText(executeBtn, 'transferDecryptFirst');
        return;
      }

      // 檢測 TOTP Authenticator 加密備份格式
      if (isTOTPAuthenticatorBackup(text)) {
        totpAuthBackupData = text;

        const statsDiv = document.createElement('div');
        statsDiv.className = 'dialog-encrypted-import';
        statsDiv.innerHTML =
          '<strong data-i18n="transferTOTPEncrypted">' + escapeHTML(t('transferTOTPEncrypted')) + '</strong>' +
          '<p data-i18n="transferTOTPDetected">' + escapeHTML(t('transferTOTPDetected')) + '</p>' +
          '<div class="dialog-decrypt-controls">' +
          '<input type="password" id="totpAuthPassword" data-i18n-placeholder="transferBackupPasswordPlaceholder" placeholder="' + escapeHTML(t('transferBackupPasswordPlaceholder')) + '" data-i18n-aria-label="transferBackupPassword" aria-label="' + escapeHTML(t('transferBackupPassword')) + '">' +
          '<button type="button" onclick="decryptAndPreviewTOTPAuth()" class="btn btn-primary" data-i18n="transferDecrypt">' + escapeHTML(t('transferDecrypt')) + '</button>' +
          '</div>';

        previewList.appendChild(statsDiv);
        previewDiv.style.display = 'block';
        executeBtn.disabled = true;
        setTranslatedText(executeBtn, 'transferDecryptFirst');
        return;
      }

      // 優先檢測 2FA 全格式加密匯出信封（先剝離 UTF-8 BOM，無論原副檔名是 .txt/.csv/.html/.json/.2fas/.authpro）
      const envelopeProbe = text.replace(/^\\uFEFF/, '').trim();
      if (envelopeProbe.startsWith('{')) {
        try {
          const maybeEnvelope = JSON.parse(envelopeProbe);
          if (isEncryptedAppExport(maybeEnvelope)) {
            try {
              validateEncryptedAppExportEnvelope(maybeEnvelope);
            } catch (envelopeError) {
              console.error('加密导出头部校验失败:', envelopeError);
              showCenterToast('❌', envelopeError.message || t('transferEncryptedExportInvalid'));
              return;
            }
            encryptedJsonPendingData = maybeEnvelope;
            showEncryptedJsonPasswordPrompt(maybeEnvelope);
            return;
          }
        } catch {
          // 非 JSON，繼續走後續格式識別
        }
      }

      const parsed = parsePlaintextImportText(text);
      if (parsed.errorMessage) {
        showCenterToast('❌', parsed.errorMessage);
        return;
      }

      renderParsedImportLines(parsed.lines);
    }
`;
}

/**
 * 取得執行匯入程式碼
 * @returns {string} JavaScript 程式碼
 */
export function getExecuteImportCode() {
	return `
    // ========== 執行匯入 ==========

    // 執行匯入
    // 由構建期從 LIMITS.BULK_IMPORT_CHUNK_SIZE 注入，與後端 batch.js/validation.js 保持一致
    const BULK_IMPORT_CHUNK_SIZE = ${LIMITS.BULK_IMPORT_CHUNK_SIZE};

    function buildBatchImportPayload(item) {
      const normalizedType = String(item.type || 'totp').toLowerCase();
      return {
        name: item.serviceName,
        account: item.account || '',
        secret: item.secret,
        type: item.type || 'totp',
        digits: item.digits || (normalizedType === 'steam' ? 5 : 6),
        period: item.period || 30,
        algorithm: item.algorithm || 'SHA1',
        counter: item.counter || 0
      };
    }

    function splitBatchImportItems(items, chunkSize) {
      const chunks = [];
      for (let i = 0; i < items.length; i += chunkSize) {
        chunks.push(items.slice(i, i + chunkSize));
      }
      return chunks;
    }

    async function readBatchImportErrorMessage(response) {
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

    function reportImportProgress(onProgress, state) {
      if (typeof onProgress === 'function') {
        onProgress(state);
      }
    }

    function createChunkImportError(message, meta) {
      const error = new Error(message);
      Object.assign(error, meta);
      return error;
    }

    async function executeImport() {
      const isRetryingPendingItems = Array.isArray(pendingImportRetryItems) && pendingImportRetryItems.length > 0;
      const validItems = isRetryingPendingItems
        ? pendingImportRetryItems
        : importPreviewData.filter(item => item.valid);

      if (validItems.length === 0) {
        showCenterToast('❌', t('transferNoValidImport'));
        return;
      }

      const executeBtn = document.getElementById('executeImportBtn');
      executeBtn.disabled = true;
      setTranslatedText(executeBtn, 'transferImportingButton');

      // 跨輪累計的進度座標系：
      //   - 首輪把當前 validItems.length 記為整批原始總數
      //   - 續傳時沿用首輪總數，priorProcessed 代表之前各輪累計已處理的條數
      // 面板上 totalItems/processedItems/successCount/failCount 都在這個累計座標系下顯示
      const originalTotalItems = isRetryingPendingItems && pendingImportOriginalTotalItems > 0
        ? pendingImportOriginalTotalItems
        : validItems.length;
      const priorProcessedItems = isRetryingPendingItems ? pendingImportPriorProcessedItems : 0;
      if (!isRetryingPendingItems) {
        pendingImportOriginalTotalItems = originalTotalItems;
        pendingImportPriorProcessedItems = 0;
      }

      const totalChunks = Math.max(1, Math.ceil(validItems.length / BULK_IMPORT_CHUNK_SIZE));
      showImportProgress({
        titleKey: 'transferBulkImporting',
        messageKey: totalChunks > 1 ? 'transferPreparingBatch' : 'transferPreparingImport',
        messageParams: { count: totalChunks },
        totalItems: originalTotalItems,
        processedItems: priorProcessedItems,
        successCount: pendingImportPriorSuccessCount,
        failCount: pendingImportPriorFailCount,
        chunkIndex: 0,
        chunkCount: totalChunks
      });

      // 把分片返回的結果陣列轉成失敗明細（{line, name, error}），其中 line 取自原始文本；
      // validItemsForResults 是該輪呼叫時傳給分片函式的 items，索引需要相對該陣列解析
      function collectFailureDetails(results, validItemsForResults) {
        const failures = [];
        if (!Array.isArray(results)) return failures;
        results.forEach(function(itemResult) {
          if (itemResult && itemResult.success === false) {
            const resultIndex = typeof itemResult.index === 'number' ? itemResult.index : 0;
            const srcItem = validItemsForResults[resultIndex];
            const line = srcItem && typeof srcItem.line === 'number' ? srcItem.line : resultIndex + 1;
            const name = srcItem ? (srcItem.serviceName || t('transferUnknownService')) : t('transferUnknownService');
            failures.push({ line: line, name: name, error: itemResult.error || t('transferUnknownError') });
          }
        });
        return failures;
      }

      // 本輪進入時從 prior 狀態繼承（續傳時非零）；完成/部分失敗時再寫回
      const priorSuccessCountAtStart = pendingImportPriorSuccessCount;
      const priorFailCountAtStart = pendingImportPriorFailCount;
      const priorFailuresAtStart = pendingImportPriorFailures.slice();
      const priorQueuedCountAtStart = pendingImportPriorQueuedCount;

      let successCount = 0;
      let failCount = 0;
      let queuedCount = 0;
      let thisRunFailures = [];

      try {
        console.log('开始批量导入', validItems.length, '个密钥');

        // importSecretsInChunks 的 progressState 以"本輪"為座標，這裡把它重對映到"整批累計"座標系，
        // 讓進度面板的 totalItems/processedItems 與 successCount/failCount 保持同一口徑
        const importResult = await importSecretsInChunks(validItems, function(progressState) {
          updateImportProgress(Object.assign({}, progressState, {
            totalItems: originalTotalItems,
            processedItems: priorProcessedItems + (Number(progressState && progressState.processedItems) || 0),
            successCount: priorSuccessCountAtStart + (Number(progressState && progressState.successCount) || 0),
            failCount: priorFailCountAtStart + (Number(progressState && progressState.failCount) || 0),
          }));
        });
        successCount = importResult.successCount;
        failCount = importResult.failCount;
        queuedCount = importResult.queuedCount;

        importResult.results.forEach(function(itemResult) {
          const resultIndex = typeof itemResult.index === 'number' ? itemResult.index : 0;
          const fallbackItem = validItems[resultIndex];
          // 優先用原始文本里的行號（預覽階段寫入 item.line），續傳時仍指向正確的來源行；
          // 若缺失（如來自 Google 遷移 protobuf 的無行號項），退回到 validItems 下標 + 1
          const lineNumber = fallbackItem && typeof fallbackItem.line === 'number'
            ? fallbackItem.line
            : resultIndex + 1;

          if (itemResult.success) {
            const secretName = itemResult.secret && itemResult.secret.name ? itemResult.secret.name : (fallbackItem ? fallbackItem.serviceName : t('transferUnknownService'));
            console.log('✅ 第' + lineNumber + ' 行导入成功', secretName);
          } else {
            const name = fallbackItem ? (fallbackItem.serviceName || t('transferUnknownService')) : t('transferUnknownService');
            thisRunFailures.push({ line: lineNumber, name: name, error: itemResult.error || t('transferUnknownError') });
            console.error('❌ 第' + lineNumber + ' 行导入失败', itemResult.error);
          }
        });
      } catch (error) {
        console.error('导入过程出错:', error);
        if (error && error.authExpired) {
          executeBtn.disabled = false;
          setTranslatedText(executeBtn, isRetryingPendingItems ? 'transferContinueImport' : 'transferImport');
          hideImportModal();
          return;
        }
        await loadSecrets();
        const partialSuccessCount = typeof error?.partialSuccessCount === 'number' ? error.partialSuccessCount : 0;
        const partialFailCount = typeof error?.partialFailCount === 'number' ? error.partialFailCount : 0;
        const processedValidItems = Math.min(
          typeof error?.processedItems === 'number' ? error.processedItems : partialSuccessCount + partialFailCount,
          validItems.length
        );
        if (processedValidItems > 0) {
          const remainingRetryItems = validItems.slice(processedValidItems);
          pendingImportRetryItems = remainingRetryItems.length > 0 ? remainingRetryItems : null;
          // 把本輪已完成分片中的失敗項併入累積狀態，續傳成功後再一次性彙總給使用者
          const newFailures = collectFailureDetails(error.results, validItems);
          pendingImportPriorSuccessCount = priorSuccessCountAtStart + partialSuccessCount;
          pendingImportPriorFailCount = priorFailCountAtStart + partialFailCount;
          pendingImportPriorFailures = priorFailuresAtStart.concat(newFailures);
          pendingImportPriorQueuedCount = priorQueuedCountAtStart + (typeof error?.partialQueuedCount === 'number' ? error.partialQueuedCount : 0);
          // 跨輪累計的"已處理"計數：下一輪讀它重建進度面板
          pendingImportPriorProcessedItems = priorProcessedItems + processedValidItems;

          const aggregateSuccess = pendingImportPriorSuccessCount;
          const aggregateFail = pendingImportPriorFailCount;
          const aggregateProcessed = pendingImportPriorProcessedItems;
          showCenterToast('⚠️', t('transferImportPaused', { processed: processedValidItems, success: aggregateSuccess, failed: aggregateFail, remaining: remainingRetryItems.length, error: error.message }));
          executeBtn.disabled = false;
          setTranslatedText(executeBtn, remainingRetryItems.length > 0 ? 'transferContinueImport' : 'transferImport');
          updateImportProgress({
            titleKey: 'transferPartialImport',
            messageKey: 'transferImportRemaining',
            messageParams: { processed: aggregateProcessed, total: originalTotalItems, remaining: remainingRetryItems.length },
            totalItems: originalTotalItems,
            processedItems: aggregateProcessed,
            successCount: aggregateSuccess,
            failCount: aggregateFail,
            chunkIndex: typeof error?.chunkIndex === 'number' ? error.chunkIndex : 0,
            chunkCount: typeof error?.chunkCount === 'number' ? error.chunkCount : totalChunks
          });
          return;
        }

        // 完全失敗時：若本次本來就是續傳（validItems 來自 pendingImportRetryItems），
        // 保留剩餘列表和累計明細，便於使用者再次點選"繼續匯入剩餘項"重試；否則全清
        if (!isRetryingPendingItems) {
          resetImportRetryState();
        }
        showCenterToast('❌', t('transferImportFailedColon') + error.message);
        executeBtn.disabled = false;
        setTranslatedText(executeBtn, isRetryingPendingItems ? 'transferContinueImport' : 'transferImport');
        return;
      }

      // 本輪成功：與之前續傳累計狀態合併，得到整批匯總
      const aggregateSuccess = priorSuccessCountAtStart + successCount;
      const aggregateFailures = priorFailuresAtStart.concat(thisRunFailures);
      const aggregateFail = priorFailCountAtStart + failCount;
      const aggregateProcessed = priorProcessedItems + validItems.length;

      updateImportProgress({
        titleKey: 'transferBulkComplete',
        messageKey: aggregateFail === 0 ? 'transferImportComplete' : 'transferImportWithFailures',
        totalItems: originalTotalItems,
        processedItems: aggregateProcessed,
        successCount: aggregateSuccess,
        failCount: aggregateFail,
        chunkIndex: totalChunks,
        chunkCount: totalChunks
      });

      if (priorQueuedCountAtStart + queuedCount > 0) {
        // 未聯網的部分（含之前各輪）只在本機排隊，不能報成已匯入；同步進度見「未同步更改」
        showCenterToast('📥', t('coreQueued'));
      } else if (aggregateFail === 0) {
        showCenterToast('✅', t('transferImported', { count: aggregateSuccess }));
      } else {
        showCenterToast('⚠️', t('transferImportSummary', { success: aggregateSuccess, failed: aggregateFail }));
      }
      aggregateFailures.forEach(function(f) {
        console.error('❌ 第' + f.line + ' 行导入失败（累计）', f.name, f.error);
      });

      await loadSecrets();
      hideImportModal();

      // 逐條列出失敗原因（重複、引數不受支援等），不必開啟控制台檢視
      if (aggregateFailures.length > 0) {
        showImportResultModal(aggregateSuccess, aggregateFail, aggregateFailures.map(function(f) {
          return { name: f.name, error: f.error };
        }));
      }
    }

    async function importSecretsInChunks(items, onProgress) {
      let successCount = 0;
      let failCount = 0;
      let queuedCount = 0;
      const results = [];
      let processedItems = 0;
      const chunks = splitBatchImportItems(items, BULK_IMPORT_CHUNK_SIZE);
      const chunkCount = chunks.length;
      const sessionGeneration = typeof secretSessionGeneration === 'number' ? secretSessionGeneration : null;
      const isSessionStale = function() {
        return sessionGeneration !== null && typeof isSecretSessionCurrent === 'function' && !isSecretSessionCurrent(sessionGeneration);
      };

      for (let chunkIndex = 0; chunkIndex < chunks.length; chunkIndex++) {
        const chunk = chunks[chunkIndex];
        const startIndex = chunkIndex * BULK_IMPORT_CHUNK_SIZE;
        const currentChunkNumber = chunkIndex + 1;

        if (isSessionStale()) {
          throw createChunkImportError(t('loginExpired'), {
            partialSuccessCount: successCount,
            partialFailCount: failCount,
            partialQueuedCount: queuedCount,
            processedItems: processedItems,
            results: results.slice(),
            chunkIndex: currentChunkNumber,
            chunkCount: chunkCount,
            authExpired: true
          });
        }

        reportImportProgress(onProgress, {
          titleKey: 'transferBulkImporting',
          messageKey: 'transferProcessingBatch',
            messageParams: { index: currentChunkNumber, count: chunkCount },
          totalItems: items.length,
          processedItems: processedItems,
          successCount: successCount,
          failCount: failCount,
          chunkIndex: currentChunkNumber,
          chunkCount: chunkCount
        });

        try {
          console.log('批量导入分片', (chunkIndex + 1) + '/' + chunks.length, '本片', chunk.length, '个密钥');

          const response = await authenticatedFetch('/api/secrets/batch', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              secrets: chunk.map(buildBatchImportPayload),
              immediateBackup: currentChunkNumber === chunkCount,
              chunkIndex: currentChunkNumber,
              chunkCount: chunkCount
            })
          });

          if (isSessionStale()) {
            throw createChunkImportError(t('loginExpired'), {
              partialSuccessCount: successCount,
              partialFailCount: failCount,
              partialQueuedCount: queuedCount,
              processedItems: processedItems,
              results: results.slice(),
              chunkIndex: currentChunkNumber,
              chunkCount: chunkCount,
              authExpired: true
            });
          }

          if (response.ok) {
            const result = await response.json();

            if (isSessionStale()) {
              throw createChunkImportError(t('loginExpired'), {
                partialSuccessCount: successCount,
                partialFailCount: failCount,
                partialQueuedCount: queuedCount,
                processedItems: processedItems,
                results: results.slice(),
                chunkIndex: currentChunkNumber,
                chunkCount: chunkCount,
                authExpired: true
              });
            }

            // 離線時 Service Worker 只把這一片放進本機佇列（202），聯網後才真正匯入
            if (result && result.queued && result.offline) {
              queuedCount += chunk.length;
              processedItems += chunk.length;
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

            processedItems += chunk.length;
            reportImportProgress(onProgress, {
              titleKey: 'transferBulkImporting',
              messageKey: 'transferCompletedBatch',
            messageParams: { index: currentChunkNumber, count: chunkCount },
              totalItems: items.length,
              processedItems: processedItems,
              successCount: successCount,
              failCount: failCount,
              chunkIndex: currentChunkNumber,
              chunkCount: chunkCount
            });

            continue;
          }

          // 所有非 2xx 響應和網路異常走同一處錯誤出口，
          // 由 catch 統一附加 partial 進度後設資料，避免在多處重複組裝同樣的 meta
          if (response.status === 401 || response.status === 403) {
            if (typeof handleUnauthorized === 'function') {
              if (sessionGeneration !== null) {
                handleUnauthorized(sessionGeneration);
              } else {
                handleUnauthorized();
              }
            }
            throw createChunkImportError(
              t('transferBatchFailed', { index: currentChunkNumber, count: chunkCount, error: await readBatchImportErrorMessage(response) }),
              {
                partialSuccessCount: successCount,
                partialFailCount: failCount,
                partialQueuedCount: queuedCount,
                processedItems: processedItems,
                results: results.slice(),
                chunkIndex: currentChunkNumber,
                chunkCount: chunkCount,
                authExpired: true
              }
            );
          }
          let errorMessage;
          if (response.status === 429) {
            errorMessage = t('transferRateLimited');
          } else if (response.status >= 500) {
            errorMessage = t('transferBatchResponseError', { index: currentChunkNumber, count: chunkCount });
          } else {
            errorMessage = t('transferBatchFailed', { index: currentChunkNumber, count: chunkCount, error: await readBatchImportErrorMessage(response) });
          }
          throw new Error(errorMessage);

        } catch (error) {
          if (error && error.authExpired) {
            throw error;
          }
          throw createChunkImportError(
            (error && error.message) || (t('transferBatchRequestError', { index: currentChunkNumber, count: chunkCount })),
            {
              partialSuccessCount: successCount,
              partialFailCount: failCount,
              partialQueuedCount: queuedCount,
              processedItems: processedItems,
              results: results.slice(),
              chunkIndex: currentChunkNumber,
              chunkCount: chunkCount,
              cause: error
            }
          );
        }
      }

      return { successCount, failCount, queuedCount, results };
    }
`;
}
