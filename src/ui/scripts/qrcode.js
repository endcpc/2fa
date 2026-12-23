/**
 * QR 碼模組
 * 包含所有QR 碼生成、掃描和處理功能
 */
import { getTransferMessageLocalizerCode } from './transferMessages.js';

/**
 * 取得QR 碼相關程式碼
 * @returns {string} QR 碼 JavaScript 程式碼
 */
export function getQRCodeCode() {
	return `${getTransferMessageLocalizerCode('localizeQRCodeMessage')}    // ========== 二维码功能模块 ==========

    // 連續掃描模式狀態
    let continuousScanMode = false;
    let continuousScanCount = 0;
    let currentScannerErrorRenderer = null;
    let currentModalQRErrorRenderer = null;
    let scanCameraSessionId = 0;

    // 切換連續掃描模式
    function toggleContinuousScan() {
      const toggle = document.getElementById('continuousScanToggle');
      continuousScanMode = toggle.checked;

      // 更新計數器顯示
      const counter = document.getElementById('scanCounter');
      if (continuousScanMode) {
        counter.style.display = 'block';
      } else {
        counter.style.display = 'none';
        continuousScanCount = 0;
        document.getElementById('scanCountNum').textContent = '0';
      }

      console.log('连续扫描模式:', continuousScanMode ? '开启' : '关闭');
    }

    // 更新掃描計數
    function updateScanCount() {
      continuousScanCount++;
      document.getElementById('scanCountNum').textContent = continuousScanCount;
    }

    function refreshQRCodeTranslations() {
      if (currentModalQRErrorRenderer) currentModalQRErrorRenderer();
      if (currentScannerErrorRenderer && document.getElementById('errorMessage')) {
        document.getElementById('errorMessage').textContent = currentScannerErrorRenderer();
      }
      document.querySelectorAll('[data-i18n-alt]').forEach(image => {
        image.alt = t(image.getAttribute('data-i18n-alt'));
      });
    }

    // 顯示QR 碼
    function showQRCode(secretId) {
      console.log('showQRCode called with secretId:', secretId);
      const secret = secrets.find(s => s.id === secretId);
      if (!secret) {
        console.log('Secret not found for id:', secretId);
        return;
      }
      console.log('Found secret:', secret.name);

      // The same label as the account card, also for older blank names.
      const displayName = typeof getSecretDisplayName === 'function'
        ? getSecretDisplayName(secret)
        : (String(secret.name || '').trim() ? secret.name : t('transferUnnamed'));
      const serviceName = displayName.trim();
      const accountName = secret.account ? secret.account.trim() : '';

      let label;
      if (accountName) {
        label = encodeURIComponent(serviceName) + ':' + encodeURIComponent(accountName);
      } else {
        label = encodeURIComponent(serviceName);
      }

      // 根據型別構建不同的引數
      const type = String(secret.type || 'TOTP').toUpperCase();
      let params;

      switch (type) {
        case 'HOTP':
          params = new URLSearchParams({
            secret: secret.secret.toUpperCase(),
            issuer: serviceName,
            algorithm: secret.algorithm || 'SHA1',
            digits: (secret.digits || 6).toString(),
            counter: (secret.counter || 0).toString()
          });
          break;
        case 'STEAM':
          params = new URLSearchParams({
            secret: secret.secret.toUpperCase(),
            issuer: serviceName,
            algorithm: 'SHA1',
            digits: '5',
            period: '30'
          });
          break;
        case 'TOTP':
        default:
          params = new URLSearchParams({
            secret: secret.secret.toUpperCase(),
            issuer: serviceName,
            algorithm: secret.algorithm || 'SHA1',
            digits: (secret.digits || 6).toString(),
            period: (secret.period || 30).toString()
          });
          break;
      }

      // 根據型別選擇正確的scheme
      const scheme = type === 'HOTP' ? 'hotp' : type === 'STEAM' ? 'steam' : 'totp';
      currentOTPAuthURL = 'otpauth://' + scheme + '/' + label + '?' + params.toString();

      setTranslatedText(document.getElementById('qrTitle'), 'transferQRTitle', { name: displayName });
      setTranslatedText(document.getElementById('qrSubtitle'), secret.account ? 'transferQRAccount' : 'transferQRImportHint', { account: secret.account });

      generateQRCodeForModal(currentOTPAuthURL);
      showModal('qrModal');
    }

    // 為模態框生成QR 碼
    async function generateQRCodeForModal(text) {
      currentModalQRErrorRenderer = null;
      const container = document.querySelector('.qr-code-container');
      container.innerHTML = '';

      // 顯示載入狀態
      const loadingDiv = document.createElement('div');
      loadingDiv.className = 'dialog-qr-state';
      loadingDiv.setAttribute('role', 'status');
      setTranslatedText(loadingDiv, 'transferGeneratingQR');
      container.appendChild(loadingDiv);

      try {
        let qrDataURL = null;
        let generationMethod = 'unknown';

        console.log('开始生成二维码（客户端）...');

        // 使用客戶端本地生成QR 碼（隱私安全）
        qrDataURL = await generateQRCodeDataURL(text, {
          width: 200,
          height: 200
        });
        generationMethod = 'client_local';

        // 建立圖片元素
        const img = document.createElement('img');
        img.src = qrDataURL;
        img.alt = t('transferQRAlt');
      img.setAttribute('data-i18n-alt', 'transferQRAlt');
        img.className = 'qr-code';
        img.style.cssText =
          'width: 200px;' +
          'height: 200px;' +
          'display: block;' +
          'margin: 0 auto;' +
          'border-radius: 8px;' +
          'background: white;';

        img.onload = function() {
          container.innerHTML = '';
          container.appendChild(img);
          console.log('二维码显示成功 - 生成方式:', generationMethod);
        };

        img.onerror = function() {
          console.error('二维码显示失败');
          container.innerHTML =
            '<div class="dialog-qr-state dialog-qr-error" role="status">' +
            dialogIcon('error') +
            '<strong data-i18n="transferQRDisplayFailed">' + escapeHTML(t('transferQRDisplayFailed')) + '</strong>' +
            '<span data-i18n="transferQRRetry">' + escapeHTML(t('transferQRRetry')) + '</span>' +
            '</div>';
        };

      } catch (error) {
        console.error('二维码生成过程发生错误:', error);
        currentModalQRErrorRenderer = () => {
        container.innerHTML =
          '<div class="dialog-qr-state dialog-qr-error" role="status">' +
          dialogIcon('error') +
          '<strong data-i18n="transferQRFailed">' + escapeHTML(t('transferQRFailed')) + '</strong>' +
          '<span>' + escapeHTML(localizeQRCodeMessage(error.message) || t('transferRetryLater')) + '</span>' +
          '</div>';
        };
        currentModalQRErrorRenderer();
      }
    }

    // 顯示QR 碼掃描器
    function showQRScanner() {
      // 後臺預載入 jsQR；使用者在 UI 上等待相機許可權/選圖過程時即可下載完成
      if (typeof ensureJsQR === 'function') {
        ensureJsQR().catch(() => {/* 失败时下游 typeof jsQR 检查会兜底提示 */});
      }
      showModal('qrScanModal');
      initScanModalDragPaste();

      // 重置連續掃描狀態
      continuousScanMode = false;
      continuousScanCount = 0;
      const toggle = document.getElementById('continuousScanToggle');
      if (toggle) toggle.checked = false;
      const counter = document.getElementById('scanCounter');
      if (counter) {
        counter.style.display = 'none';
        document.getElementById('scanCountNum').textContent = '0';
      }

      startQRScanner();
    }

    // 隱藏QR 碼掃描器
    function hideQRScanner() {
      const modal = document.getElementById('qrScanModal');
      if (!modal || modal.inert || modal.style.display !== 'flex') return;
      stopQRScanner();
      hideModal('qrScanModal');

      // 重置連續掃描狀態
      continuousScanMode = false;
      continuousScanCount = 0;
      const toggle = document.getElementById('continuousScanToggle');
      if (toggle) toggle.checked = false;
      const counter = document.getElementById('scanCounter');
      if (counter) {
        counter.style.display = 'none';
        document.getElementById('scanCountNum').textContent = '0';
      }

      // 重置檔案輸入框，確保下次可以選擇同一個檔案
      const fileInput = document.getElementById('qrImageInput');
      if (fileInput) {
        fileInput.value = '';
      }
    }

    // 啟動QR 碼掃描器
    async function startQRScanner() {
      const sessionId = ++scanCameraSessionId;
      const video = document.getElementById('scannerVideo');
      const status = document.getElementById('scannerStatus');
      const error = document.getElementById('scannerError');

      try {
        error.style.display = 'none';
        setTranslatedText(status, 'scannerStarting');
        status.style.display = 'block';

        // 檢查瀏覽器支援 - 增強iPad相容性
        if (!navigator.mediaDevices) {
          // 嘗試 polyfill for older browsers
          if (navigator.getUserMedia || navigator.webkitGetUserMedia || navigator.mozGetUserMedia) {
            // 為舊版瀏覽器建立 polyfill
            navigator.mediaDevices = {};
            navigator.mediaDevices.getUserMedia = function(constraints) {
              const getUserMedia = navigator.getUserMedia || navigator.webkitGetUserMedia || navigator.mozGetUserMedia;
              if (!getUserMedia) {
                return Promise.reject(new Error(t('transferCameraUnsupported')));
              }
              return new Promise((resolve, reject) => {
                getUserMedia.call(navigator, constraints, resolve, reject);
              });
            };
          } else {
            throw new Error(t('transferCameraUnsupported'));
          }
        }

        if (!navigator.mediaDevices.getUserMedia) {
          throw new Error(t('transferCameraUnsupported'));
        }

        // iPad 特殊處理：檢查裝置型別和許可權
        const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
        const isIPad = /iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

        console.log('设备检测:', {
          userAgent: navigator.userAgent,
          isIOS,
          isIPad,
          platform: navigator.platform,
          maxTouchPoints: navigator.maxTouchPoints
        });

        // 停止之前的流（如果存在）
        if (scanStream) {
          scanStream.getTracks().forEach(track => track.stop());
          scanStream = null;
        }

        // 嘗試不同的攝像頭配置 - iPad 最佳化
        let configs;

        if (isIPad || isIOS) {
          // iPad/iOS 特殊配置
          configs = [
            {
              video: {
                facingMode: 'environment',
                width: { ideal: 640, max: 1280 },  // 降低分辨率要求
                height: { ideal: 480, max: 720 }
              }
            },
            {
              video: {
                facingMode: 'user',
                width: { ideal: 480, max: 640 },
                height: { ideal: 360, max: 480 }
              }
            },
            {
              video: {
                width: { ideal: 640 },
                height: { ideal: 480 }
              }
            },
            {
              video: true  // 最简单的配置
            }
          ];
        } else {
          // 其他裝置的標準配置
          configs = [
            {
              video: {
                facingMode: 'environment', // 後置攝像頭
                width: { ideal: 1280, max: 1920 },
                height: { ideal: 720, max: 1080 }
              }
            },
            {
              video: {
                facingMode: 'user', // 前置攝像頭
                width: { ideal: 640 },
                height: { ideal: 480 }
              }
            },
            {
              video: true // 默认摄像头
            }
          ];
        }

        let stream = null;
        for (let i = 0; i < configs.length; i++) {
          try {
            console.log('尝试摄像头配置:', configs[i]);
            stream = await navigator.mediaDevices.getUserMedia(configs[i]);
            console.log('摄像头配置成功');
            break;
          } catch (e) {
            console.warn('摄像头配置 ' + (i + 1) + ' 失败:', e.message);
            if (i === configs.length - 1) {
              throw e; // 最後一個配置也失敗了，丟擲錯誤
            }
          }
        }

        if (!stream) {
          throw new Error(t('transferCameraAccess'));
        }

        if (sessionId !== scanCameraSessionId) {
          stream.getTracks().forEach(track => track.stop());
          return;
        }

        scanStream = stream;
        video.srcObject = scanStream;

        // 等待影片載入並播放
        await new Promise((resolve, reject) => {
          const timeout = setTimeout(() => {
            reject(new Error(t('transferCameraTimeout')));
          }, 10000);

          video.onloadedmetadata = () => {
            clearTimeout(timeout);
            video.play()
              .then(() => {
                console.log('摄像头启动成功，分辨率:', video.videoWidth + 'x' + video.videoHeight);
                resolve();
              })
              .catch(reject);
          };

          video.onerror = () => {
            clearTimeout(timeout);
            reject(new Error(t('transferCameraPlayback')));
          };
        });

        if (sessionId !== scanCameraSessionId) {
          stream.getTracks().forEach(track => track.stop());
          if (scanStream === stream) {
            scanStream = null;
          }
          return;
        }

        status.textContent = '';
        status.removeAttribute('data-i18n');
        status.style.display = 'none';
        isScanning = true;

        // 建立畫布用於分析影像
        if (!scannerCanvas) {
          scannerCanvas = document.createElement('canvas');
          scannerContext = scannerCanvas.getContext('2d');
          console.log('画布创建成功');
        }

        // 延遲開始掃描，確保影片穩定
        setTimeout(() => {
          if (isScanning && sessionId === scanCameraSessionId) {
            console.log('开始二维码扫描循环');
            scanForQRCode();
          }
        }, 500);

      } catch (err) {
        if (sessionId !== scanCameraSessionId) return;
        console.error('启动摄像头失败:', err);
        console.error('错误详情:', {
          name: err.name,
          message: localizeQRCodeMessage(err.message),
          userAgent: navigator.userAgent,
          isSecure: location.protocol === 'https:',
          mediaDevicesSupport: !!navigator.mediaDevices,
          getUserMediaSupport: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)
        });

        let errorMsg = () => t('transferCameraFailed') + localizeQRCodeMessage(err.message);

        // iPad 特殊錯誤處理
        const isIPad = /iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

        if (err.name === 'NotAllowedError') {
          if (isIPad) {
            errorMsg = () => t('transferCameraDeniedIPad');
          } else {
            errorMsg = () => t('transferCameraDenied');
          }
        } else if (err.name === 'NotFoundError') {
          if (isIPad) {
            errorMsg = () => t('transferCameraMissingIPad');
          } else {
            errorMsg = () => t('transferCameraMissing');
          }
        } else if (err.name === 'NotReadableError') {
          if (isIPad) {
            errorMsg = () => t('transferCameraBusyIPad');
          } else {
            errorMsg = () => t('transferCameraBusy');
          }
        } else if (err.name === 'OverconstrainedError') {
          if (isIPad) {
            errorMsg = () => t('transferCameraConfigIPad');
          } else {
            errorMsg = () => t('transferCameraConfig');
          }
        } else if (localizeQRCodeMessage(err.message).includes('getUserMedia is not implemented')) {
          errorMsg = () => t('transferBrowserOutdated');
        } else if (location.protocol !== 'https:') {
          errorMsg = () => t('transferCameraHTTPS');
        }

        showScannerError(errorMsg);
      }
    }

    // 停止QR 碼掃描器
    function stopQRScanner() {
      scanCameraSessionId += 1;
      isScanning = false;
      if (scanInterval) {
        clearInterval(scanInterval);
        scanInterval = null;
      }
      if (scanStream) {
        scanStream.getTracks().forEach(track => track.stop());
        scanStream = null;
      }
    }

    // 重試啟動攝像頭
    function retryCamera() {
      document.getElementById('scannerError').style.display = 'none';
      startQRScanner();
    }

    // 顯示掃描器錯誤
    function showScannerError(message) {
      const error = document.getElementById('scannerError');
      const errorMessage = document.getElementById('errorMessage');
      const status = document.getElementById('scannerStatus');

      status.style.display = 'none';
      currentScannerErrorRenderer = typeof message === 'function' ? message : () => message;
      errorMessage.textContent = currentScannerErrorRenderer();
      error.style.display = 'block';
    }

    // 掃描QR 碼
    function scanForQRCode() {
      if (!isScanning) return;

      const video = document.getElementById('scannerVideo');
      const status = document.getElementById('scannerStatus');

      if (video.readyState === video.HAVE_ENOUGH_DATA) {
        try {
          // 設定畫布尺寸
          const videoWidth = video.videoWidth;
          const videoHeight = video.videoHeight;

          if (videoWidth > 0 && videoHeight > 0) {
            scannerCanvas.width = videoWidth;
            scannerCanvas.height = videoHeight;

            // 繪製當前幀到畫布
            scannerContext.drawImage(video, 0, 0, videoWidth, videoHeight);

            // 取得影像資料
            const imageData = scannerContext.getImageData(0, 0, videoWidth, videoHeight);

            // 嘗試解析QR 碼
            const qrCode = decodeQRCode(imageData);

            if (qrCode) {
              console.log('二维码扫描成功!');
              processScannedQRCode(qrCode);
              return;
            }
          }
        } catch (error) {
          console.error('扫描过程出错:', error);
        }
      } else {
        // 影片還未準備好
        setTranslatedText(status, 'transferCameraLoading');
      }

      // 繼續掃描（提高頻率到60fps）
      requestAnimationFrame(scanForQRCode);
    }

    // 使用jsQR庫進行QR 碼解碼
    function decodeQRCode(imageData) {
      try {
        // 檢查jsQR庫是否已載入
        if (typeof jsQR === 'undefined') {
          console.warn('jsQR库未加载，无法解析二维码');
          return null;
        }

        // 使用jsQR庫進行解析
        const qrResult = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: "dontInvert", // 提高性能
        });

        if (qrResult && qrResult.data) {
          console.log('二维码解析成功:', qrResult.data);
          return qrResult.data;
        }

        return null;
      } catch (error) {
        console.error('二维码解析失败:', error);
        return null;
      }
    }

    // 處理掃描到的QR 碼
    function processScannedQRCode(qrCodeData) {
      try {
        console.log('扫描到二维码:', qrCodeData);

        // 檢查是否是 Google Authenticator 遷移格式
        if (qrCodeData.startsWith('otpauth-migration://')) {
          processGoogleMigration(qrCodeData);
          return;
        }

        // 檢查是否是有效的 OTP Auth URL
        const lowerQr = qrCodeData.toLowerCase();
        if (!lowerQr.startsWith('otpauth://totp/') && !lowerQr.startsWith('otpauth://hotp/') && !lowerQr.startsWith('otpauth://steam/')) {
          showScannerError(() => t('transferInvalidQR'));
          return;
        }

        // 解析 OTP Auth URL
        const url = new URL(qrCodeData);
        const params = new URLSearchParams(url.search);

        // 對URL編碼的部分進行解碼。A literal % in an already decoded value stays as is.
        const decodeLabel = value => {
          try { return decodeURIComponent(value); } catch { return value; }
        };
        const rawPath = url.pathname.substring(1);
        const pathParts = rawPath.includes(':')
          ? rawPath.split(':').map(decodeLabel)
          : decodeLabel(rawPath).split(':');
        // The server trims names and rejects blank ones, so a blank issuer
        // falls back to the label prefix and then to the account.
        const issuer = decodeLabel(params.get('issuer') || '').trim() ||
          (pathParts.length > 1 ? pathParts[0].trim() : '');
        const account = pathParts.length > 1 ? pathParts.slice(1).join(':') : pathParts[0];
        const secret = params.get('secret');

        // 解析型別和高階引數
        // 型別取自 otpauth:// 之後的部分（上面已校驗字首），url.protocol 只有 "otpauth:"
        const isSteamUri = lowerQr.startsWith('otpauth://steam/') ||
          (lowerQr.startsWith('otpauth://totp/') && String(params.get('encoder') || '').trim().toLowerCase() === 'steam');
        const type = lowerQr.startsWith('otpauth://hotp/') ? 'HOTP' : isSteamUri ? 'STEAM' : 'TOTP';

        const digits = type === 'STEAM' ? 5 : parseInt(params.get('digits')) || 6;
        const period = type === 'STEAM' ? 30 : parseInt(params.get('period')) || 30;
        const algorithm = type === 'STEAM' ? 'SHA1' : params.get('algorithm') || 'SHA1';
        const counter = parseInt(params.get('counter')) || 0;

        if (!secret) {
          showScannerError(() => t('transferQRMissingSecret'));
          return;
        }

        // 直接儲存金鑰（不顯示編輯介面）
        // 連續掃描模式下不關閉掃描器，在儲存成功後繼續掃描
        directSaveFromQR(issuer, account, secret, { type, digits, period, algorithm, counter });

      } catch (error) {
        console.error('解析二维码失败:', error);
        showScannerError(() => t('transferQRParseFailed') + localizeQRCodeMessage(error.message));
      }
    }

    // 直接儲存掃描到的金鑰（不顯示編輯介面）
    async function directSaveFromQR(issuer, account, secret, options = {}) {
      const cleanedSecret = String(secret || '').replace(/[\\s\\-+]/g, '').toUpperCase();
      const newSecret = {
        name: String(issuer || '').trim() || String(account || '').trim() || t('transferUnnamed'),
        account: account || '',
        secret: cleanedSecret,
        type: options.type || 'TOTP',
        digits: options.digits || (String(options.type || '').toUpperCase() === 'STEAM' ? 5 : 6),
        period: options.period || 30,
        algorithm: options.algorithm || 'SHA1',
        counter: options.counter || 0
      };

      const sessionGeneration = typeof secretSessionGeneration === 'number' ? secretSessionGeneration : null;
      if (sessionGeneration !== null && typeof isSecretSessionCurrent === 'function' && !isSecretSessionCurrent(sessionGeneration)) {
        return { status: 'session-invalidated' };
      }

      const runSave = async () => {
        if (sessionGeneration !== null && typeof isSecretSessionCurrent === 'function' && !isSecretSessionCurrent(sessionGeneration)) {
          return { status: 'session-invalidated' };
        }
        try {
          showCenterToast('⏳', t('saving'));

          const response = await authenticatedFetch('/api/secrets', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json'
            },
            body: JSON.stringify(newSecret)
          });

          if (sessionGeneration !== null && typeof isSecretSessionCurrent === 'function' && !isSecretSessionCurrent(sessionGeneration)) {
            return { status: 'session-invalidated' };
          }

          if (response.status === 401 || response.status === 403) {
            hideQRScanner();
            if (typeof handleUnauthorized === 'function') {
              if (sessionGeneration !== null) {
                handleUnauthorized(sessionGeneration);
              } else {
                handleUnauthorized();
              }
            }
            return { status: 'session-invalidated' };
          }

          if (response.ok) {
            const result = await response.json();
            if (sessionGeneration !== null && typeof isSecretSessionCurrent === 'function' && !isSecretSessionCurrent(sessionGeneration)) {
              return { status: 'session-invalidated' };
            }
            if (result && result.queued && result.offline) {
              // 離線時只進入本機佇列，聯網後才真正新增
              showCenterToast('📥', t('coreQueued'));
            } else {
              console.log('密钥保存成功:', result);
              showCenterToast('✅', t('transferKeyAdded') + newSecret.name);
            }
            // 重新整理金鑰列表
            loadSecrets();

            // 連續掃描模式處理
            if (continuousScanMode) {
              // 更新計數
              updateScanCount();
              // 繼續掃描（延遲一下讓使用者看到提示）
              setTimeout(() => {
                if (isScanning && continuousScanMode) {
                  console.log('连续扫描模式：继续扫描下一个二维码');
                  scanForQRCode();
                }
              }, 800);
            } else {
              // 非連續模式，關閉掃描器
              hideQRScanner();
            }
          } else {
            const errorText = await response.text();
            if (sessionGeneration !== null && typeof isSecretSessionCurrent === 'function' && !isSecretSessionCurrent(sessionGeneration)) {
              return { status: 'session-invalidated' };
            }
            console.error('保存密钥失败:', response.status, errorText);
            // 解析錯誤資訊，只顯示簡短提示
            let errorMsg = t('transferSaveFailed');
            try {
              const errorJson = JSON.parse(errorText);
              if (response.status === 409) {
                errorMsg = t('transferDuplicate', { name: newSecret.name });
              } else {
                errorMsg = errorJson.error || errorJson.message || errorText;
              }
            } catch (e) {
              errorMsg = errorText;
            }
            showCenterToast('❌', errorMsg);
            // 失敗時也繼續掃描（如果是連續模式）
            if (continuousScanMode && isScanning) {
              setTimeout(() => scanForQRCode(), 1000);
            }
          }
        } catch (error) {
          if (sessionGeneration !== null && typeof isSecretSessionCurrent === 'function' && !isSecretSessionCurrent(sessionGeneration)) {
            return { status: 'session-invalidated' };
          }
          console.error('保存密钥出错:', error);
          showCenterToast('❌', t('transferSaveError') + localizeQRCodeMessage(error.message));
          // 出錯時也繼續掃描（如果是連續模式）
          if (continuousScanMode && isScanning) {
            setTimeout(() => scanForQRCode(), 1000);
          }
        }
      };

      if (typeof queueSecretWrite === 'function' && sessionGeneration !== null) {
        const queued = queueSecretWrite('add', null, sessionGeneration, runSave).catch(error => {
          console.error('保存密钥队列执行出错:', error);
        });
        if (typeof saveQueue !== 'undefined') {
          saveQueue = queued;
        }
        return queued;
      }
      return runSave();
    }

    // ========== 通用：從 <img> 解碼QR 碼（雙通道解析度回退）==========
    // 先按接近原始的解析度嘗試（上限 2500px，避免相機大圖把記憶體吃滿），失敗再
    // 回退到 1000px 縮放後再嘗試。Google Authenticator 遷移碼這類高密度 QR 在
    // 單遍 1000px 縮放下單模組只剩 3-4 畫素，jsQR 解不出來；保留一次高解析度
    // 嘗試可以讓稠密碼先解出來，同時對手機截圖正常 QR 走第一遍即返回。
    async function tryDecodeQRFromImage(img) {
      if (typeof jsQR === 'undefined') {
        try { await ensureJsQR(); } catch (_) {}
      }
      if (typeof jsQR === 'undefined') return null;

      const parseOptions = [
        { inversionAttempts: "dontInvert" },
        { inversionAttempts: "onlyInvert" },
        { inversionAttempts: "attemptBoth" },
        { inversionAttempts: "attemptBoth", margin: 5 }
      ];

      // naturalWidth/Height 優先：避免被 DOM 顯示尺寸覆蓋；零尺寸/未解碼圖直接放棄
      const srcW = img.naturalWidth || img.width;
      const srcH = img.naturalHeight || img.height;
      const maxDim = Math.max(srcW, srcH);
      if (!maxDim) return null;
      const passes = [];

      if (maxDim > 2500) {
        const r = 2500 / maxDim;
        passes.push({ w: Math.floor(srcW * r), h: Math.floor(srcH * r), label: 'hi-res' });
      } else {
        passes.push({ w: srcW, h: srcH, label: 'original' });
      }

      if (maxDim > 1000) {
        const r = 1000 / maxDim;
        passes.push({ w: Math.floor(srcW * r), h: Math.floor(srcH * r), label: 'scaled-1000' });
      }

      for (const pass of passes) {
        try {
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');
          canvas.width = pass.w;
          canvas.height = pass.h;
          ctx.drawImage(img, 0, 0, pass.w, pass.h);
          const imageData = ctx.getImageData(0, 0, pass.w, pass.h);

          for (const opt of parseOptions) {
            try {
              const result = jsQR(imageData.data, imageData.width, imageData.height, opt);
              if (result && result.data) {
                console.log('二维码解析成功 (' + pass.label + ' ' + pass.w + 'x' + pass.h + '):', opt.inversionAttempts);
                return result.data;
              }
            } catch (e) {
              console.warn('jsQR 调用异常 (' + pass.label + '):', e);
            }
          }
        } catch (canvasError) {
          console.warn('画布渲染异常 (' + pass.label + '):', canvasError);
        }
      }

      console.log('二维码识别失败，已尝试通道:', passes.map(function(p) { return p.label; }).join(', '));
      return null;
    }

    // 上傳圖片掃描QR 碼
    function uploadImageForScan() {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.onchange = function(event) {
        const file = event.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = function(e) {
          const img = new Image();
          img.onload = async function() {
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');

            canvas.width = img.width;
            canvas.height = img.height;
            ctx.drawImage(img, 0, 0);

            const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);

            if (typeof jsQR === 'undefined') {
              try { await ensureJsQR(); } catch (_) {}
            }
            if (typeof jsQR !== 'undefined') {
              const code = jsQR(imageData.data, imageData.width, imageData.height);

              if (code) {
                hideQRScanner();
                processScannedQRCode(code.data);
              } else {
                showCenterToast('❌', t('transferNoQRImage'));
              }
            } else {
              showCenterToast('❌', t('transferQRLibraryMissing'));
            }
          };
          img.src = e.target.result;
        };
        reader.readAsDataURL(file);
      };
      input.click();
    }

    // 處理圖片上傳和解析
    function handleImageUpload(event) {
      const file = event.target.files[0];
      if (!file) {
        console.log('没有选择文件');
        return;
      }

      console.log('选择了文件:', file.name, file.type, file.size);

      // 檢查檔案型別
      if (!file.type.startsWith('image/')) {
        showScannerError(() => t('transferImageRequired'));
        return;
      }

      // 檢查檔案大小（限制為10MB）
      if (file.size > 10 * 1024 * 1024) {
        showScannerError(() => t('transferImageTooLarge'));
        return;
      }

      // 顯示載入狀態
      const status = document.getElementById('scannerStatus');
      const error = document.getElementById('scannerError');
      const originalText = status.textContent;

      setTranslatedText(status, 'transferAnalyzingImage');
      status.style.display = 'block';
      status.style.color = 'var(--dialog-brand)';
      error.style.display = 'none';

      console.log('开始处理图片文件...');

      // 建立 FileReader
      const reader = new FileReader();

      reader.onload = function(e) {
        console.log('FileReader加载完成');

        try {
          // 建立圖片元素
          const img = new Image();

          img.onload = async function() {
            console.log('图片加载成功，尺寸:', img.width + 'x' + img.height);

            try {
              // 按需載入 jsQR
              if (typeof jsQR === 'undefined') {
                try { await ensureJsQR(); } catch (_) {}
              }
              if (typeof jsQR === 'undefined') {
                throw new Error(t('transferQRLibraryRetry'));
              }

              // 建立 canvas 來處理圖片（實際渲染與多解析度回退在 helper 裡完成）
              setTranslatedText(status, 'transferParsingQR');
              const qrCode = await tryDecodeQRFromImage(img);

              if (qrCode) {
                setTranslatedText(status, 'transferQRParsed');
                status.style.color = 'var(--dialog-success)';

                console.log('成功解析到二维码:', qrCode);

                // 處理解析到的QR 碼
                setTimeout(() => {
                  processScannedQRCode(qrCode);
                }, 1000);
              } else {
                console.log('未找到二维码');
                showScannerError(() => t('transferNoValidQR') + '\\n\\n' + t('transferEnsure') + '\\n' + t('transferImageClear') + '\\n' + t('transferQRComplete') + '\\n' + t('transferQRValid'));
              }
            } catch (error) {
              console.error('图片处理失败:', error);
              showScannerError(() => t('transferImageProcessFailed') + localizeQRCodeMessage(error.message));
            }
          };

          img.onerror = function() {
            console.error('图片加载失败');
            showScannerError(() => t('transferImageLoadInvalid') + '\\n' + t('transferImageFormats'));
          };

          // 設定圖片源
          img.src = e.target.result;

        } catch (error) {
          console.error('图片读取失败:', error);
          showScannerError(() => t('transferImageReadFailed') + localizeQRCodeMessage(error.message));
        }
      };

      reader.onerror = function() {
        console.error('FileReader读取失败');
        showScannerError(() => t('transferFileReadRetry'));
      };

      reader.onprogress = function(e) {
        if (e.lengthComputable) {
          const percent = Math.round((e.loaded / e.total) * 100);
          setTranslatedText(status, 'transferImageProgress', { percent });
        }
      };

      // 讀取檔案為 data URL
      reader.readAsDataURL(file);

      // 清空檔案輸入，允許重複選擇同一檔案
      event.target.value = '';
    }

    // ========== 剪貼簿貼上識別QR 碼 ==========

    // 從剪貼簿讀取圖片並識別QR 碼
    async function pasteImageForScan() {
      try {
        const clipboardItems = await navigator.clipboard.read();
        let imageBlob = null;

        for (const item of clipboardItems) {
          const imageType = item.types.find(t => t.startsWith('image/'));
          if (imageType) {
            imageBlob = await item.getType(imageType);
            break;
          }
        }

        if (!imageBlob) {
          showCenterToast('❌', t('transferClipboardNoImage'));
          return;
        }

        processImageBlobForScan(imageBlob);
      } catch (error) {
        if (error.name === 'NotAllowedError') {
          showCenterToast('❌', t('transferClipboardPermission'));
        } else {
          showCenterToast('❌', t('transferClipboardFailed') + localizeQRCodeMessage(error.message));
        }
      }
    }

    // 處理圖片 Blob 並識別QR 碼（貼上/拖拽共用）
    function processImageBlobForScan(blob) {
      const reader = new FileReader();
      reader.onload = function(e) {
        const img = new Image();
        img.onload = async function() {
          if (typeof jsQR === 'undefined') {
            try { await ensureJsQR(); } catch (_) {}
          }
          if (typeof jsQR === 'undefined') {
            showCenterToast('❌', t('transferQRLibraryMissing'));
            return;
          }

          const qrCode = await tryDecodeQRFromImage(img);

          if (qrCode) {
            processScannedQRCode(qrCode);
          } else {
            showCenterToast('❌', t('transferNoQRImage'));
          }
        };
        img.onerror = function() {
          showCenterToast('❌', t('transferImageLoadFailed'));
        };
        img.src = e.target.result;
      };
      reader.readAsDataURL(blob);
    }

    // ========== 拖拽 + Ctrl+V 事件監聽 ==========

    // 初始化掃描模態框的拖拽和貼上事件
    function initScanModalDragPaste() {
      const modal = document.getElementById('qrScanModal');
      if (!modal || modal.dataset.dragPasteInit) return;
      modal.dataset.dragPasteInit = 'true';

      // 拖拽事件
      modal.addEventListener('dragover', function(e) {
        e.preventDefault();
        e.stopPropagation();
        modal.classList.add('drag-over');
      });

      modal.addEventListener('dragleave', function(e) {
        e.preventDefault();
        e.stopPropagation();
        if (!modal.contains(e.relatedTarget)) {
          modal.classList.remove('drag-over');
        }
      });

      modal.addEventListener('drop', function(e) {
        e.preventDefault();
        e.stopPropagation();
        modal.classList.remove('drag-over');

        const files = e.dataTransfer.files;
        if (files.length > 0 && files[0].type.startsWith('image/')) {
          processImageBlobForScan(files[0]);
        } else {
          showCenterToast('❌', t('transferDropImage'));
        }
      });
    }

    // Ctrl+V 貼上事件監聽（僅處理掃描模態框）
    document.addEventListener('paste', function(e) {
      const scanModal = document.getElementById('qrScanModal');
      if (!scanModal || !scanModal.classList.contains('show')) return;

      const items = e.clipboardData && e.clipboardData.items;
      if (!items) return;

      for (const item of items) {
        if (item.type.startsWith('image/')) {
          e.preventDefault();
          const blob = item.getAsFile();
          if (blob) processImageBlobForScan(blob);
          return;
        }
      }
    });
`;
}
