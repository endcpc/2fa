/**
 * QR 碼模組
 * 包含所有QR 碼生成、掃描和處理功能
 */

/**
 * 取得QR 碼相關程式碼
 * @returns {string} QR 碼 JavaScript 程式碼
 */
export function getQRCodeCode() {
	return `    // ========== QR 碼功能模組 ==========

    // 連續掃描模式狀態
    let continuousScanMode = false;
    let continuousScanCount = 0;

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

      console.log('連續掃描模式:', continuousScanMode ? '開啟' : '關閉');
    }

    // 更新掃描計數
    function updateScanCount() {
      continuousScanCount++;
      document.getElementById('scanCountNum').textContent = continuousScanCount;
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

      const serviceName = secret.name.trim();
      const accountName = secret.account ? secret.account.trim() : '';

      let label;
      if (accountName) {
        label = encodeURIComponent(serviceName) + ':' + encodeURIComponent(accountName);
      } else {
        label = encodeURIComponent(serviceName);
      }

      // 根據類型建置不同的引數
      const type = secret.type || 'TOTP';
      let params;

      switch (type.toUpperCase()) {
        case 'HOTP':
          params = new URLSearchParams({
            secret: secret.secret.toUpperCase(),
            issuer: serviceName,
            algorithm: secret.algorithm || 'SHA1',
            digits: (secret.digits || 6).toString(),
            counter: (secret.counter || 0).toString()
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

      // 根據類型選擇正確的scheme
      const scheme = type.toUpperCase() === 'HOTP' ? 'hotp' : 'totp';
      currentOTPAuthURL = 'otpauth://' + scheme + '/' + label + '?' + params.toString();

      document.getElementById('qrTitle').textContent = secret.name + ' QR 碼';
      document.getElementById('qrSubtitle').textContent = secret.account ?
        '帳戶: ' + secret.account : '掃描此QR 碼匯入到其他2FA應用';

      generateQRCodeForModal(currentOTPAuthURL);
      const modal = document.getElementById('qrModal');
      modal.style.display = 'flex';
      setTimeout(() => modal.classList.add('show'), 10);
      disableBodyScroll();
    }

    // 為對話框生成QR 碼
    async function generateQRCodeForModal(text) {
      const container = document.querySelector('.qr-code-container');
      container.innerHTML = '';

      // 顯示載入狀態
      const loadingDiv = document.createElement('div');
      loadingDiv.textContent = '🔄 生成中...';
      loadingDiv.style.cssText =
        'text-align: center;' +
        'padding: 80px 20px;' +
        'color: #7f8c8d;' +
        'font-size: 14px;';
      container.appendChild(loadingDiv);

      try {
        let qrDataURL = null;
        let generationMethod = 'unknown';

        console.log('開始生成QR 碼（客戶端）...');

        // 使用客戶端本地生成QR 碼（隱私安全）
        qrDataURL = await generateQRCodeDataURL(text, {
          width: 200,
          height: 200
        });
        generationMethod = 'client_local';

        // 建立圖片元素
        const img = document.createElement('img');
        img.src = qrDataURL;
        img.alt = '2FAQR 碼';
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
          console.log('QR 碼顯示成功 - 生成方式:', generationMethod);
        };

        img.onerror = function() {
          console.error('QR 碼顯示失敗');
          container.innerHTML =
            '<div style="width: 200px; height: 200px; display: flex; flex-direction: column; align-items: center; justify-content: center; background: #f8f9fa; border: 2px dashed #dee2e6; border-radius: 8px; text-align: center; font-size: 12px; color: #6c757d; line-height: 1.4;">' +
            '<div style="font-size: 24px; margin-bottom: 10px;">❌</div>' +
            '<div style="margin-bottom: 8px; font-weight: bold;">QR 碼生成失敗</div>' +
            '<div style="margin-bottom: 8px;">請檢查網路連線</div>' +
            '<div>或稍後重試</div>' +
            '</div>';
        };

      } catch (error) {
        console.error('QR 碼生成過程發生錯誤:', error);
        container.innerHTML =
          '<div style="width: 200px; height: 200px; display: flex; flex-direction: column; align-items: center; justify-content: center; background: #f8f9fa; border: 2px dashed #dee2e6; border-radius: 8px; text-align: center; font-size: 12px; color: #6c757d; line-height: 1.4;">' +
          '<div style="font-size: 24px; margin-bottom: 10px;">⚠️</div>' +
          '<div style="margin-bottom: 8px; font-weight: bold;">生成失敗</div>' +
          '<div style="margin-bottom: 8px;">發生未知錯誤</div>' +
          '<div>' + error.message + '</div>' +
          '</div>';
      }
    }

    // 顯示QR 碼掃描器
    function showQRScanner() {
      const modal = document.getElementById('qrScanModal');
      modal.style.display = 'flex';
      setTimeout(() => modal.classList.add('show'), 10);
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
      disableBodyScroll();
    }

    // 隱藏QR 碼掃描器
    function hideQRScanner() {
      const modal = document.getElementById('qrScanModal');
      if (!modal || !modal.classList.contains('show')) return;
      modal.classList.remove('show');
      setTimeout(() => modal.style.display = 'none', 300);
      stopQRScanner();
      enableBodyScroll();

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
      const video = document.getElementById('scannerVideo');
      const status = document.getElementById('scannerStatus');
      const error = document.getElementById('scannerError');

      try {
        error.style.display = 'none';
        status.textContent = '正在啟動攝像頭...';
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
                return Promise.reject(new Error('getUserMedia is not implemented in this browser'));
              }
              return new Promise((resolve, reject) => {
                getUserMedia.call(navigator, constraints, resolve, reject);
              });
            };
          } else {
            throw new Error('您的瀏覽器不支援攝像頭功能，請使用現代瀏覽器');
          }
        }

        if (!navigator.mediaDevices.getUserMedia) {
          throw new Error('您的瀏覽器不支援攝像頭功能，請使用現代瀏覽器');
        }

        // iPad 特殊處理：檢查裝置類型和許可權
        const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
        const isIPad = /iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

        console.log('裝置檢測:', {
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

        // 嘗試不同的攝像頭設定 - iPad 最佳化
        let configs;

        if (isIPad || isIOS) {
          // iPad/iOS 特殊設定
          configs = [
            {
              video: {
                facingMode: 'environment',
                width: { ideal: 640, max: 1280 },  // 降低解析度要求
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
              video: true  // 最簡單的設定
            }
          ];
        } else {
          // 其他裝置的標準設定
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
              video: true // 預設攝像頭
            }
          ];
        }

        let stream = null;
        for (let i = 0; i < configs.length; i++) {
          try {
            console.log('嘗試攝像頭設定:', configs[i]);
            stream = await navigator.mediaDevices.getUserMedia(configs[i]);
            console.log('攝像頭設定成功');
            break;
          } catch (e) {
            console.warn('攝像頭設定 ' + (i + 1) + ' 失敗:', e.message);
            if (i === configs.length - 1) {
              throw e; // 最後一個設定也失敗了，丟擲錯誤
            }
          }
        }

        if (!stream) {
          throw new Error('無法取得攝像頭訪問許可權');
        }

        scanStream = stream;
        video.srcObject = scanStream;

        // 等待影片載入並播放
        await new Promise((resolve, reject) => {
          const timeout = setTimeout(() => {
            reject(new Error('攝像頭載入超時'));
          }, 10000);

          video.onloadedmetadata = () => {
            clearTimeout(timeout);
            video.play()
              .then(() => {
                console.log('攝像頭啟動成功，解析度:', video.videoWidth + 'x' + video.videoHeight);
                resolve();
              })
              .catch(reject);
          };

          video.onerror = () => {
            clearTimeout(timeout);
            reject(new Error('攝像頭播放失敗'));
          };
        });

        status.textContent = '';
        status.style.display = 'none';
        isScanning = true;

        // 建立畫布用於分析影像
        if (!scannerCanvas) {
          scannerCanvas = document.createElement('canvas');
          scannerContext = scannerCanvas.getContext('2d');
          console.log('畫布建立成功');
        }

        // 延遲開始掃描，確保影片穩定
        setTimeout(() => {
          if (isScanning) {
            console.log('開始QR 碼掃描迴圈');
            scanForQRCode();
          }
        }, 500);

      } catch (err) {
        console.error('啟動攝像頭失敗:', err);
        console.error('錯誤詳情:', {
          name: err.name,
          message: err.message,
          userAgent: navigator.userAgent,
          isSecure: location.protocol === 'https:',
          mediaDevicesSupport: !!navigator.mediaDevices,
          getUserMediaSupport: !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)
        });

        let errorMsg = '攝像頭啟動失敗: ' + err.message;

        // iPad 特殊錯誤處理
        const isIPad = /iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

        if (err.name === 'NotAllowedError') {
          if (isIPad) {
            errorMsg = 'iPad 攝像頭許可權被拒絕。請在 Safari 設定中允許攝像頭訪問，或嘗試在位址列點選"aA"圖示允許攝像頭許可權';
          } else {
            errorMsg = '攝像頭許可權被拒絕，請在瀏覽器設定中允許攝像頭訪問';
          }
        } else if (err.name === 'NotFoundError') {
          if (isIPad) {
            errorMsg = 'iPad 未找到攝像頭裝置，請確保在系統設定中允許瀏覽器訪問攝像頭';
          } else {
            errorMsg = '未找到攝像頭裝置，請確保裝置連線正常';
          }
        } else if (err.name === 'NotReadableError') {
          if (isIPad) {
            errorMsg = 'iPad 攝像頭被其他應用佔用，請關閉其他攝像頭應用後重試';
          } else {
            errorMsg = '攝像頭被其他應用佔用，請關閉其他攝像頭應用';
          }
        } else if (err.name === 'OverconstrainedError') {
          if (isIPad) {
            errorMsg = 'iPad 攝像頭不支援請求的設定，正在嘗試相容模式...';
          } else {
            errorMsg = '攝像頭不支援請求的設定，請嘗試其他裝置';
          }
        } else if (err.message.includes('getUserMedia is not implemented')) {
          errorMsg = '您的瀏覽器版本過舊，請更新到最新版本的 Safari 或 Chrome';
        } else if (location.protocol !== 'https:') {
          errorMsg = '攝像頭功能需要HTTPS協議，請使用 https:// 訪問';
        }

        showScannerError(errorMsg);
      }
    }

    // 停止QR 碼掃描器
    function stopQRScanner() {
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
      errorMessage.textContent = message;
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
              console.log('QR 碼掃描成功!');
              processScannedQRCode(qrCode);
              return;
            }
          }
        } catch (error) {
          console.error('掃描過程出錯:', error);
        }
      } else {
        // 影片還未準備好
        status.textContent = '正在載入攝像頭...';
      }

      // 繼續掃描（提高頻率到60fps）
      requestAnimationFrame(scanForQRCode);
    }

    // 使用jsQR庫進行QR 碼解碼
    function decodeQRCode(imageData) {
      try {
        // 檢查jsQR庫是否已載入
        if (typeof jsQR === 'undefined') {
          console.warn('jsQR庫未載入，無法解析QR 碼');
          return null;
        }

        // 使用jsQR庫進行解析
        const qrResult = jsQR(imageData.data, imageData.width, imageData.height, {
          inversionAttempts: "dontInvert", // 提高效能
        });

        if (qrResult && qrResult.data) {
          console.log('QR 碼解析成功:', qrResult.data);
          return qrResult.data;
        }

        return null;
      } catch (error) {
        console.error('QR 碼解析失敗:', error);
        return null;
      }
    }

    // 處理掃描到的QR 碼
    function processScannedQRCode(qrCodeData) {
      try {
        console.log('掃描到QR 碼:', qrCodeData);

        // 檢查是否是 Google Authenticator 遷移格式
        if (qrCodeData.startsWith('otpauth-migration://')) {
          processGoogleMigration(qrCodeData);
          return;
        }

        // 檢查是否是有效的 OTP Auth URL
        if (!qrCodeData.startsWith('otpauth://totp/') && !qrCodeData.startsWith('otpauth://hotp/')) {
          showScannerError('這不是有效的2FAQR 碼');
          return;
        }

        // 解析 OTP Auth URL
        const url = new URL(qrCodeData);
        const pathParts = url.pathname.substring(1).split(':');
        const params = new URLSearchParams(url.search);

        // 對URL編碼的部分進行解碼
        const issuer = decodeURIComponent(params.get('issuer') || (pathParts.length > 1 ? pathParts[0] : ''));
        const account = decodeURIComponent(pathParts.length > 1 ? pathParts[1] : pathParts[0]);
        const secret = params.get('secret');

        // 解析類型和高階引數
        const urlType = url.protocol.replace(':', '').split('//')[1]; // 提取協議後的類型
        let type = 'TOTP';
        if (urlType === 'hotp') {
          type = 'HOTP';
        }

        const digits = parseInt(params.get('digits')) || 6;
        const period = parseInt(params.get('period')) || 30;
        const algorithm = params.get('algorithm') || 'SHA1';
        const counter = parseInt(params.get('counter')) || 0;

        if (!secret) {
          showScannerError('QR 碼中缺少金鑰資訊');
          return;
        }

        // 直接儲存金鑰（不顯示編輯介面）
        // 連續掃描模式下不關閉掃描器，在儲存成功後繼續掃描
        directSaveFromQR(issuer, account, secret, { type, digits, period, algorithm, counter });

      } catch (error) {
        console.error('解析QR 碼失敗:', error);
        showScannerError('解析QR 碼失敗: ' + error.message);
      }
    }

    // 直接儲存掃描到的金鑰（不顯示編輯介面）
    async function directSaveFromQR(issuer, account, secret, options = {}) {
      const newSecret = {
        name: issuer || account || '未命名',
        account: account || '',
        secret: secret.toUpperCase(),
        type: options.type || 'TOTP',
        digits: options.digits || 6,
        period: options.period || 30,
        algorithm: options.algorithm || 'SHA1',
        counter: options.counter || 0
      };

      try {
        showCenterToast('⏳', '正在儲存...');

        const response = await authenticatedFetch('/api/secrets', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(newSecret)
        });

        if (response.ok) {
          const result = await response.json();
          console.log('金鑰儲存成功:', result);
          showCenterToast('✅', '金鑰新增成功：' + newSecret.name);
          // 重新整理金鑰列表
          loadSecrets();

          // 連續掃描模式處理
          if (continuousScanMode) {
            // 更新計數
            updateScanCount();
            // 繼續掃描（延遲一下讓使用者看到提示）
            setTimeout(() => {
              if (isScanning && continuousScanMode) {
                console.log('連續掃描模式：繼續掃描下一個QR 碼');
                scanForQRCode();
              }
            }, 800);
          } else {
            // 非連續模式，關閉掃描器
            hideQRScanner();
          }
        } else {
          const errorText = await response.text();
          console.error('儲存金鑰失敗:', response.status, errorText);
          // 解析錯誤資訊，只顯示簡短提示
          let errorMsg = '儲存失敗';
          try {
            const errorJson = JSON.parse(errorText);
            if (response.status === 409) {
              errorMsg = '"' + newSecret.name + '"已存在';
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
        console.error('儲存金鑰出錯:', error);
        showCenterToast('❌', '儲存出錯：' + error.message);
        // 出錯時也繼續掃描（如果是連續模式）
        if (continuousScanMode && isScanning) {
          setTimeout(() => scanForQRCode(), 1000);
        }
      }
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
          img.onload = function() {
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');

            canvas.width = img.width;
            canvas.height = img.height;
            ctx.drawImage(img, 0, 0);

            const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);

            if (typeof jsQR !== 'undefined') {
              const code = jsQR(imageData.data, imageData.width, imageData.height);

              if (code) {
                hideQRScanner();
                processScannedQRCode(code.data);
              } else {
                showCenterToast('❌', '未在圖片中找到QR 碼，請嘗試其他圖片');
              }
            } else {
              showCenterToast('❌', 'QR 碼解析庫未載入');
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
        console.log('沒有選擇檔案');
        return;
      }

      console.log('選擇了檔案:', file.name, file.type, file.size);

      // 檢查檔案類型
      if (!file.type.startsWith('image/')) {
        showScannerError('請選擇圖片檔案（支援 JPG、PNG、GIF、WebP 等格式）');
        return;
      }

      // 檢查檔案大小（限制為10MB）
      if (file.size > 10 * 1024 * 1024) {
        showScannerError('圖片檔案過大，請選擇小於10MB的圖片');
        return;
      }

      // 顯示載入狀態
      const status = document.getElementById('scannerStatus');
      const error = document.getElementById('scannerError');
      const originalText = status.textContent;

      status.textContent = '正在分析圖片...';
      status.style.display = 'block';
      status.style.color = '#17a2b8';
      error.style.display = 'none';

      console.log('開始處理圖片檔案...');

      // 建立 FileReader
      const reader = new FileReader();

      reader.onload = function(e) {
        console.log('FileReader載入完成');

        try {
          // 建立圖片元素
          const img = new Image();

          img.onload = function() {
            console.log('圖片載入成功，尺寸:', img.width + 'x' + img.height);

            try {
              // 檢查jsQR庫是否可用
              if (typeof jsQR === 'undefined') {
                throw new Error('QR 碼解析庫未載入，請重新整理頁面重試');
              }

              // 建立 canvas 來處理圖片
              const canvas = document.createElement('canvas');
              const ctx = canvas.getContext('2d');

              // 限制最大尺寸以提高效能
              let { width, height } = img;
              const maxSize = 1000;

              if (width > maxSize || height > maxSize) {
                const ratio = Math.min(maxSize / width, maxSize / height);
                width = Math.floor(width * ratio);
                height = Math.floor(height * ratio);
                console.log('縮放圖片到:', width + 'x' + height);
              }

              // 設定 canvas 尺寸
              canvas.width = width;
              canvas.height = height;

              // 將圖片繪製到 canvas
              ctx.drawImage(img, 0, 0, width, height);

              // 取得影像資料
              const imageData = ctx.getImageData(0, 0, width, height);
              console.log('取得影像資料成功，畫素數:', imageData.data.length / 4);

              // 嘗試解析QR 碼（多種設定）
              status.textContent = '正在解析QR 碼...';

              let qrCode = null;

              // 嘗試不同的解析選項
              const parseOptions = [
                { inversionAttempts: "dontInvert" },
                { inversionAttempts: "onlyInvert" },
                { inversionAttempts: "attemptBoth" },
                { inversionAttempts: "attemptBoth", margin: 5 }
              ];

              for (let i = 0; i < parseOptions.length && !qrCode; i++) {
                try {
                  console.log('嘗試解析選項 ' + (i + 1) + ':', parseOptions[i]);
                  const result = jsQR(imageData.data, imageData.width, imageData.height, parseOptions[i]);
                  if (result && result.data) {
                    qrCode = result.data;
                    console.log('QR 碼解析成功（選項 ' + (i + 1) + '）:', qrCode);
                    break;
                  }
                } catch (parseError) {
                  console.warn('解析選項 ' + (i + 1) + ' 失敗:', parseError);
                }
              }

              if (qrCode) {
                status.textContent = 'QR 碼解析成功！';
                status.style.color = '#4CAF50';

                console.log('成功解析到QR 碼:', qrCode);

                // 處理解析到的QR 碼
                setTimeout(() => {
                  processScannedQRCode(qrCode);
                }, 1000);
              } else {
                console.log('未找到QR 碼');
                showScannerError('未在圖片中找到有效的QR 碼' + '\\n\\n' + '請確保：' + '\\n' + '• 圖片清晰度足夠' + '\\n' + '• QR 碼完整可見' + '\\n' + '• 包含有效的2FAQR 碼');
              }
            } catch (error) {
              console.error('圖片處理失敗:', error);
              showScannerError('圖片處理失敗: ' + error.message);
            }
          };

          img.onerror = function() {
            console.error('圖片載入失敗');
            showScannerError('圖片載入失敗，請選擇有效的圖片檔案' + '\\n' + '支援格式：JPG、PNG、GIF、WebP');
          };

          // 設定圖片源
          img.src = e.target.result;

        } catch (error) {
          console.error('圖片讀取失敗:', error);
          showScannerError('圖片讀取失敗: ' + error.message);
        }
      };

      reader.onerror = function() {
        console.error('FileReader讀取失敗');
        showScannerError('檔案讀取失敗，請重試');
      };

      reader.onprogress = function(e) {
        if (e.lengthComputable) {
          const percent = Math.round((e.loaded / e.total) * 100);
          status.textContent = '正在載入圖片... ' + percent + '%';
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
          showCenterToast('❌', '剪貼簿中沒有圖片，請先截圖或複製圖片');
          return;
        }

        processImageBlobForScan(imageBlob);
      } catch (error) {
        if (error.name === 'NotAllowedError') {
          showCenterToast('❌', '請允許瀏覽器訪問剪貼簿');
        } else {
          showCenterToast('❌', '讀取剪貼簿失敗: ' + error.message);
        }
      }
    }

    // 處理圖片 Blob 並識別QR 碼（貼上/拖拽共用）
    function processImageBlobForScan(blob) {
      const reader = new FileReader();
      reader.onload = function(e) {
        const img = new Image();
        img.onload = function() {
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');

          let { width, height } = img;
          const maxSize = 1000;
          if (width > maxSize || height > maxSize) {
            const ratio = Math.min(maxSize / width, maxSize / height);
            width = Math.floor(width * ratio);
            height = Math.floor(height * ratio);
          }

          canvas.width = width;
          canvas.height = height;
          ctx.drawImage(img, 0, 0, width, height);

          const imageData = ctx.getImageData(0, 0, width, height);

          if (typeof jsQR === 'undefined') {
            showCenterToast('❌', 'QR 碼解析庫未載入');
            return;
          }

          // 嘗試多種解析選項
          const parseOptions = [
            { inversionAttempts: "dontInvert" },
            { inversionAttempts: "onlyInvert" },
            { inversionAttempts: "attemptBoth" }
          ];

          let qrCode = null;
          for (const opt of parseOptions) {
            const result = jsQR(imageData.data, imageData.width, imageData.height, opt);
            if (result && result.data) {
              qrCode = result.data;
              break;
            }
          }

          if (qrCode) {
            processScannedQRCode(qrCode);
          } else {
            showCenterToast('❌', '未在圖片中找到QR 碼，請嘗試其他圖片');
          }
        };
        img.onerror = function() {
          showCenterToast('❌', '圖片載入失敗');
        };
        img.src = e.target.result;
      };
      reader.readAsDataURL(blob);
    }

    // ========== 拖拽 + Ctrl+V 事件監聽 ==========

    // 初始化掃描對話框的拖拽和貼上事件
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
          showCenterToast('❌', '請拖入圖片檔案');
        }
      });
    }

    // Ctrl+V 貼上事件監聽（僅處理掃描對話框）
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
