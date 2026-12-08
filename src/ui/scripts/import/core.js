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

    // 預覽匯入
    function previewImport() {
      const text = document.getElementById('importText').value.trim();
      if (!text) {
        showCenterToast('❌', '請先輸入或選擇要匯入的內容');
        return;
      }

      let lines = text.split('\\n').filter(line => line.trim());
      const previewList = document.getElementById('importPreviewList');
      const previewDiv = document.getElementById('importPreview');
      const executeBtn = document.getElementById('executeImportBtn');

      previewList.innerHTML = '';
      importPreviewData = [];
      resetImportRetryState();
      // 新一輪預覽必須把上一輪殘留的進度條/累計成功失敗計數也一起清掉，
      // 否則"部分匯入後不關對話框直接改文本重新預覽"的場景裡，舊資料會繼續顯示在新預覽旁邊誤導使用者
      resetImportProgress();

      let validCount = 0;
      let invalidCount = 0;
      let skippedCount = 0;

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
          let displayInfo = issuer || '未知服務';
          if (meta.type && meta.type !== 'TOTP') displayInfo += ' [' + meta.type + ']';
          if (meta.digits && meta.digits !== 6) displayInfo += ' [' + meta.digits + '位]';

          item.innerHTML =
            '<div class="service-name">🔒 ' + displayInfo + '</div>' +
            '<div class="account-name">' + (account || '(需要密碼解密)') + '</div>';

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
        statsDiv.style.cssText = 'margin: 15px 0; padding: 15px; background: var(--bg-secondary); border-radius: 6px; font-size: 14px; color: var(--text-primary);';
        statsDiv.innerHTML =
          '<strong>🔐 FreeOTP 加密備份</strong><br>' +
          '<span style="color: var(--text-secondary);">檢測到 ' + tokenCount + ' 個加密金鑰</span><br><br>' +
          '<div style="display: flex; gap: 10px; align-items: center;">' +
          '<input type="password" id="freeotpPassword" placeholder="輸入備份密碼" ' +
          'style="flex: 1; padding: 8px 12px; border: 1px solid var(--border-color); border-radius: 4px; background: var(--bg-primary); color: var(--text-primary);">' +
          '<button onclick="decryptAndPreviewFreeOTP()" class="btn btn-primary" style="padding: 8px 16px;">解密</button>' +
          '</div>';

        previewList.insertBefore(statsDiv, previewList.firstChild);
        updateImportStats(validCount, 0, 0);
        previewDiv.style.display = 'block';
        executeBtn.disabled = true;
        executeBtn.textContent = '🔒 需要先解密';
        return;
      }

      // 檢測 TOTP Authenticator 加密備份格式
      if (isTOTPAuthenticatorBackup(text)) {
        totpAuthBackupData = text;

        const statsDiv = document.createElement('div');
        statsDiv.className = 'import-stats-header';
        statsDiv.innerHTML =
          '<strong>🔐 TOTP Authenticator 加密備份</strong><br>' +
          '<span style="color: var(--text-secondary);">檢測到加密的 TOTP Authenticator 備份</span><br><br>' +
          '<div style="display: flex; gap: 10px; align-items: center;">' +
          '<input type="password" id="totpAuthPassword" placeholder="輸入備份密碼" ' +
          'style="flex: 1; padding: 8px 12px; border: 1px solid var(--border-color); border-radius: 4px; background: var(--bg-primary); color: var(--text-primary);">' +
          '<button onclick="decryptAndPreviewTOTPAuth()" class="btn btn-primary" style="padding: 8px 16px;">解密</button>' +
          '</div>';

        previewList.appendChild(statsDiv);
        previewDiv.style.display = 'block';
        executeBtn.disabled = true;
        executeBtn.textContent = '🔒 需要先解密';
        return;
      }

      // 檢測並解析HTML格式
      const trimmedText = text.trim().toLowerCase();
      const isHtmlFormat = trimmedText.startsWith('<!doctype html') ||
                          trimmedText.startsWith('<html') ||
                          text.includes('class="otp-entry"') ||
                          text.includes('Ente Auth');
      if (isHtmlFormat) {
        const htmlLines = parseHTMLImport(text);
        if (htmlLines.length === 0) {
          showCenterToast('❌', '未從HTML檔案中提取到有效金鑰');
          return;
        }
        lines = htmlLines;
      }
      // 檢測並解析JSON格式
      else if (text.trim().startsWith('{') || text.trim().startsWith('[')) {
        let jsonData;

        try {
          jsonData = JSON.parse(text);
        } catch (jsonError) {
          console.log('JSON解析失敗，按OTPAuth URL格式解析:', jsonError.message);
        }

        if (jsonData) {
          try {
          lines = parseJsonImport(jsonData);
          if (lines.length === 0) {
            showCenterToast('❌', '未找到有效的金鑰資料');
            return;
          }
          } catch (parseError) {
            console.error('JSON匯入解析失敗:', parseError);
            showCenterToast('❌', parseError.message || '未識別的 JSON 匯入格式');
            return;
          }
        }
      }
      // 檢測並解析CSV格式
      else if (text.includes('服務名稱,帳戶資訊,金鑰') || text.includes('服务名称,账户信息,密钥') ||
               (text.toLowerCase().includes('service') && text.toLowerCase().includes('secret') && text.includes(','))) {
        const csvLines = parseCSVImport(text);
        if (csvLines.length === 0) {
          showCenterToast('❌', '未從CSV檔案中提取到有效金鑰');
          return;
        }
        lines = csvLines;
      }

      lines.forEach((line, index) => {
        const trimmedLine = line.trim();
        if (!trimmedLine) return;

        const item = document.createElement('div');
        item.className = 'import-preview-item';

        try {
          if (trimmedLine.startsWith('otpauth://totp/') || trimmedLine.startsWith('otpauth://hotp/')) {
            const fixedLine = trimmedLine.replace(/&amp%3B/g, '&');
            const url = new URL(fixedLine);
            const type = url.protocol === 'otpauth:' ? url.hostname : 'totp';
            const secret = url.searchParams.get('secret');
            const issuer = url.searchParams.get('issuer') || '';
            const digits = parseInt(url.searchParams.get('digits')) || 6;
            const algorithm = (url.searchParams.get('algorithm') || 'SHA1').toUpperCase();
            const period = parseInt(url.searchParams.get('period')) || 30;
            const counter = parseInt(url.searchParams.get('counter')) || 0;

            // 檢查 Ente Auth 格式的已刪除標記
            const codeDisplayParam = url.searchParams.get('codeDisplay');
            let isDeleted = false;
            if (codeDisplayParam) {
              try {
                const codeDisplay = JSON.parse(decodeURIComponent(codeDisplayParam));
                isDeleted = codeDisplay.trashed === true;
              } catch (e) {
                console.warn('解析 codeDisplay 失敗:', e.message);
              }
            }

            if (isDeleted) {
              item.className += ' skipped';
              item.innerHTML =
                '<div class="service-name">⏭️ ' + (issuer || '未知服務') + '</div>' +
                '<div class="account-name">已刪除條目，跳過匯入</div>';
              previewList.appendChild(item);
              skippedCount++;
              return;
            }

            const pathParts = decodeURIComponent(url.pathname.substring(1)).split(':');
            let serviceName = issuer;
            let account = '';

            if (pathParts.length >= 2) {
              serviceName = pathParts[0] || issuer;
              account = pathParts.slice(1).join(':');
            } else if (pathParts.length === 1) {
              if (issuer) {
                serviceName = issuer;
                account = pathParts[0];
              } else {
                serviceName = pathParts[0];
              }
            }

            // 清理金鑰中的空格和分隔符
            const cleanedSecret = secret ? secret.replace(/[\\s\\-+]/g, '') : secret;

            if (cleanedSecret && serviceName) {
              if (validateBase32(cleanedSecret)) {
                item.className += ' valid';

                let displayInfo = serviceName;
                if (type === 'hotp') displayInfo += ' [HOTP]';
                if (digits !== 6) displayInfo += ' [' + digits + '位]';
                if (period !== 30 && type === 'totp') displayInfo += ' [' + period + 's]';
                if (algorithm !== 'SHA1') displayInfo += ' [' + algorithm + ']';

                item.innerHTML =
                  '<div class="service-name">✅ ' + displayInfo + '</div>' +
                  '<div class="account-name">' + (account || '(無帳戶)') + '</div>';

                importPreviewData.push({
                  serviceName: serviceName,
                  account: account,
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
                throw new Error('無效的Base32金鑰格式');
              }
            } else {
              throw new Error('缺少必要資訊（金鑰或服務名）');
            }
          } else {
            throw new Error('不是有效的otpauth://格式');
          }
        } catch (error) {
          item.className += ' invalid';
          item.innerHTML =
            '<div class="service-name">❌ 第' + (index + 1) + '行</div>' +
            '<div class="error-msg">' + error.message + '</div>';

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
      executeBtn.textContent = '📥 匯入';
      executeBtn.disabled = validCount === 0;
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
    // 由建置期從 LIMITS.BULK_IMPORT_CHUNK_SIZE 注入，與後端 batch.js/validation.js 保持一致
    const BULK_IMPORT_CHUNK_SIZE = ${LIMITS.BULK_IMPORT_CHUNK_SIZE};

    function buildBatchImportPayload(item) {
      return {
        name: item.serviceName,
        account: item.account || '',
        secret: item.secret,
        type: item.type || 'totp',
        digits: item.digits || 6,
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
        showCenterToast('❌', '沒有有效的金鑰可以匯入');
        return;
      }

      const executeBtn = document.getElementById('executeImportBtn');
      executeBtn.disabled = true;
      executeBtn.textContent = '⏳ 匯入中...';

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
        title: '批次匯入中',
        message: totalChunks > 1 ? ('準備匯入第 1 / ' + totalChunks + ' 批...') : '準備匯入...',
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
            const name = srcItem ? (srcItem.serviceName || '未知服務') : '未知服務';
            failures.push({ line: line, name: name, error: itemResult.error || '未知錯誤' });
          }
        });
        return failures;
      }

      // 本輪進入時從 prior 狀態繼承（續傳時非零）；完成/部分失敗時再寫回
      const priorSuccessCountAtStart = pendingImportPriorSuccessCount;
      const priorFailCountAtStart = pendingImportPriorFailCount;
      const priorFailuresAtStart = pendingImportPriorFailures.slice();

      let successCount = 0;
      let failCount = 0;
      let thisRunFailures = [];

      try {
        console.log('開始批次匯入', validItems.length, '個金鑰');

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

        importResult.results.forEach(function(itemResult) {
          const resultIndex = typeof itemResult.index === 'number' ? itemResult.index : 0;
          const fallbackItem = validItems[resultIndex];
          // 優先用原始文本里的行號（預覽階段寫入 item.line），續傳時仍指向正確的來源行；
          // 若缺失（如來自 Google 遷移 protobuf 的無行號項），退回到 validItems 下標 + 1
          const lineNumber = fallbackItem && typeof fallbackItem.line === 'number'
            ? fallbackItem.line
            : resultIndex + 1;

          if (itemResult.success) {
            const secretName = itemResult.secret && itemResult.secret.name ? itemResult.secret.name : (fallbackItem ? fallbackItem.serviceName : '未知服務');
            console.log('✅ 第' + lineNumber + ' 行匯入成功', secretName);
          } else {
            const name = fallbackItem ? (fallbackItem.serviceName || '未知服務') : '未知服務';
            thisRunFailures.push({ line: lineNumber, name: name, error: itemResult.error || '未知錯誤' });
            console.error('❌ 第' + lineNumber + ' 行匯入失敗', itemResult.error);
          }
        });
      } catch (error) {
        console.error('匯入過程出錯:', error);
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
          // 跨輪累計的"已處理"計數：下一輪讀它重建進度面板
          pendingImportPriorProcessedItems = priorProcessedItems + processedValidItems;

          const aggregateSuccess = pendingImportPriorSuccessCount;
          const aggregateFail = pendingImportPriorFailCount;
          const aggregateProcessed = pendingImportPriorProcessedItems;
          showCenterToast('⚠️', '本輪已處理 ' + processedValidItems + ' 條（累計成功 ' + aggregateSuccess + '，累計失敗 ' + aggregateFail + '），剩餘 ' + remainingRetryItems.length + ' 條待繼續：' + error.message);
          executeBtn.disabled = false;
          executeBtn.textContent = remainingRetryItems.length > 0 ? '📥 繼續匯入剩餘項' : '📥 匯入';
          updateImportProgress({
            title: '部分匯入成功',
            message: '已處理 ' + aggregateProcessed + ' / ' + originalTotalItems + '，剩餘 ' + remainingRetryItems.length + ' 條待繼續',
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
        showCenterToast('❌', '匯入失敗：' + error.message);
        executeBtn.disabled = false;
        executeBtn.textContent = isRetryingPendingItems ? '📥 繼續匯入剩餘項' : '📥 匯入';
        return;
      }

      // 本輪成功：與之前續傳累計狀態合併，得到整批匯總
      const aggregateSuccess = priorSuccessCountAtStart + successCount;
      const aggregateFailures = priorFailuresAtStart.concat(thisRunFailures);
      const aggregateFail = priorFailCountAtStart + failCount;
      const aggregateProcessed = priorProcessedItems + validItems.length;

      updateImportProgress({
        title: '批次匯入完成',
        message: aggregateFail === 0 ? '匯入完成' : '匯入完成，存在失敗項',
        totalItems: originalTotalItems,
        processedItems: aggregateProcessed,
        successCount: aggregateSuccess,
        failCount: aggregateFail,
        chunkIndex: totalChunks,
        chunkCount: totalChunks
      });

      if (aggregateFail === 0) {
        showCenterToast('✅', '成功匯入 ' + aggregateSuccess + ' 個金鑰');
      } else {
        showCenterToast('⚠️', '匯入完成: ' + aggregateSuccess + ' 成功, ' + aggregateFail + ' 失敗');
        // 把累計失敗明細打印出來，方便使用者在 devtools 裡核對（UI 層沒有專門的彙總對話框）
        aggregateFailures.forEach(function(f) {
          console.error('❌ 第' + f.line + ' 行匯入失敗（累計）', f.name, f.error);
        });
      }

      await loadSecrets();
      hideImportModal();
    }

    async function importSecretsInChunks(items, onProgress) {
      let successCount = 0;
      let failCount = 0;
      const results = [];
      let processedItems = 0;
      const chunks = splitBatchImportItems(items, BULK_IMPORT_CHUNK_SIZE);
      const chunkCount = chunks.length;

      for (let chunkIndex = 0; chunkIndex < chunks.length; chunkIndex++) {
        const chunk = chunks[chunkIndex];
        const startIndex = chunkIndex * BULK_IMPORT_CHUNK_SIZE;
        const currentChunkNumber = chunkIndex + 1;

        reportImportProgress(onProgress, {
          title: '批次匯入中',
          message: '正在處理第 ' + currentChunkNumber + ' / ' + chunkCount + ' 批...',
          totalItems: items.length,
          processedItems: processedItems,
          successCount: successCount,
          failCount: failCount,
          chunkIndex: currentChunkNumber,
          chunkCount: chunkCount
        });

        try {
          console.log('批次匯入分片', (chunkIndex + 1) + '/' + chunks.length, '本片', chunk.length, '個金鑰');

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

          if (response.ok) {
            const result = await response.json();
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
              title: '批次匯入中',
              message: '已完成第 ' + currentChunkNumber + ' / ' + chunkCount + ' 批',
              totalItems: items.length,
              processedItems: processedItems,
              successCount: successCount,
              failCount: failCount,
              chunkIndex: currentChunkNumber,
              chunkCount: chunkCount
            });

            continue;
          }

          // 所有非 2xx 回應和網路異常走同一處錯誤出口，
          // 由 catch 統一附加 partial 進度後設資料，避免在多處重複組裝同樣的 meta
          let errorMessage;
          if (response.status === 429) {
            errorMessage = '批次匯入被限流，已停止後續提交，請稍後重試。';
          } else if (response.status >= 500) {
            errorMessage = '第 ' + currentChunkNumber + ' / ' + chunkCount + ' 批匯入回應異常，當前批次結果可能未知，請重新整理後核對已匯入資料。';
          } else {
            errorMessage = '第 ' + currentChunkNumber + ' / ' + chunkCount + ' 批匯入失敗：' + (await readBatchImportErrorMessage(response)) + '，已停止後續提交。';
          }
          throw new Error(errorMessage);

        } catch (error) {
          throw createChunkImportError(
            (error && error.message) || ('第 ' + currentChunkNumber + ' / ' + chunkCount + ' 批請求失敗，當前批次結果可能未知，請重新整理後核對已匯入資料。'),
            {
              partialSuccessCount: successCount,
              partialFailCount: failCount,
              processedItems: processedItems,
              results: results.slice(),
              chunkIndex: currentChunkNumber,
              chunkCount: chunkCount,
              cause: error
            }
          );
        }
      }

      return { successCount, failCount, results };
    }
`;
}
