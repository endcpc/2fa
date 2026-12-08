/**
 * OTP 計算模組
 * 包含 TOTP/HOTP 演算法實現和相關輔助函式
 */

/**
 * 取得 OTP 計算相關程式碼
 * @returns {string} OTP JavaScript 程式碼
 */
export function getOTPCode() {
	return `    // ========== OTP 計算模組 ==========

    // OTP計算核心類
    class OTPCalculator {
      constructor() {
        this.cache = new Map(); // 快取計算結果
        this.cacheTimeout = 1000; // 快取1秒
      }

      // 取得當前時間視窗
      getCurrentTimeWindow(period = 30) {
        const currentTime = Math.floor(Date.now() / 1000);
        return Math.floor(currentTime / period);
      }

      // 取得下一個時間視窗
      getNextTimeWindow(period = 30) {
        return this.getCurrentTimeWindow(period) + 1;
      }

      // 取得剩餘時間
      getRemainingTime(period = 30) {
        const currentTime = Math.floor(Date.now() / 1000);
        const currentWindow = this.getCurrentTimeWindow(period);
        const nextRefresh = (currentWindow + 1) * period;
        return Math.max(0, nextRefresh - currentTime);
      }

      // 生成快取鍵
      getCacheKey(secret, counter, options) {
        return secret + '_' + counter + '_' + options.digits + '_' + options.algorithm;
      }

      // 檢查快取
      getCachedResult(cacheKey) {
        const cached = this.cache.get(cacheKey);
        if (cached && Date.now() - cached.timestamp < this.cacheTimeout) {
          return cached.value;
        }
        return null;
      }

      // 設定快取
      setCachedResult(cacheKey, value) {
        this.cache.set(cacheKey, {
          value,
          timestamp: Date.now()
        });
      }

      // 計算當前OTP
      async calculateCurrentOTP(secret) {
        const timeWindow = this.getCurrentTimeWindow(secret.period || 30);
        const options = {
          digits: secret.digits || 6,
          algorithm: secret.algorithm || 'SHA1'
        };

        const cacheKey = this.getCacheKey(secret.secret, timeWindow, options);
        const cached = this.getCachedResult(cacheKey);
        if (cached) {
          return cached;
        }

        try {
          const token = await this.generateTOTP(secret.secret, timeWindow, options);
          this.setCachedResult(cacheKey, token);
          return token;
        } catch (error) {
          console.error('計算當前OTP失敗:', error);
          return '------';
        }
      }

      // 計算下一個OTP
      async calculateNextOTP(secret) {
        const timeWindow = this.getNextTimeWindow(secret.period || 30);
        const options = {
          digits: secret.digits || 6,
          algorithm: secret.algorithm || 'SHA1'
        };

        const cacheKey = this.getCacheKey(secret.secret, timeWindow, options);
        const cached = this.getCachedResult(cacheKey);
        if (cached) {
          return cached;
        }

        try {
          const token = await this.generateTOTP(secret.secret, timeWindow, options);
          this.setCachedResult(cacheKey, token);
          return token;
        } catch (error) {
          console.error('計算下一個OTP失敗:', error);
          return '------';
        }
      }

      // 生成TOTP（統一入口）
      async generateTOTP(secret, counter, options = {}) {
        try {
          // 檢查crypto.subtle支援
          if (!window.crypto || !window.crypto.subtle) {
            console.warn('crypto.subtle not supported, using fallback');
            return this.generateTOTPFallback(secret, counter, options);
          }

          // 對映演算法名稱
          const hashAlgMap = {
            'SHA1': 'SHA-1',
            'SHA-1': 'SHA-1',
            'SHA256': 'SHA-256',
            'SHA-256': 'SHA-256',
            'SHA512': 'SHA-512',
            'SHA-512': 'SHA-512'
          };

          const hashAlg = hashAlgMap[options.algorithm?.toUpperCase()] || 'SHA-1';
          const key = this.base32Decode(secret);
          const counterBytes = new ArrayBuffer(8);
          const counterView = new DataView(counterBytes);
          counterView.setUint32(4, counter, false);

          return crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: hashAlg }, false, ['sign'])
            .then(cryptoKey => crypto.subtle.sign('HMAC', cryptoKey, counterBytes))
            .then(signature => {
              const hmac = new Uint8Array(signature);
              const offset = hmac[hmac.length - 1] & 0x0f;
              const binary = ((hmac[offset] & 0x7f) << 24) |
                            ((hmac[offset + 1] & 0xff) << 16) |
                            ((hmac[offset + 2] & 0xff) << 8) |
                            (hmac[offset + 3] & 0xff);
              const modulus = Math.pow(10, options.digits || 6);
              const otp = binary % modulus;
              return otp.toString().padStart(options.digits || 6, '0');
            }).catch(error => {
              console.warn('crypto.subtle failed, using fallback:', error);
              return this.generateTOTPFallback(secret, counter, options);
            });
        } catch (error) {
          console.warn('TOTP generation error, using fallback:', error);
          return this.generateTOTPFallback(secret, counter, options);
        }
      }

      // 備用TOTP生成函式（純JavaScript實現）
      generateTOTPFallback(secret, counter, options = {}) {
        try {
          const digits = options.digits || 6;
          const algorithm = options.algorithm || 'SHA1';

          // 使用純JavaScript的HMAC實現
          const key = this.base32Decode(secret);
          const counterBytes = new ArrayBuffer(8);
          const counterView = new DataView(counterBytes);
          counterView.setUint32(4, counter, false);

          // 簡化的HMAC-SHA1實現
          const hmac = this.simpleHMAC(key, new Uint8Array(counterBytes), algorithm);
          const offset = hmac[hmac.length - 1] & 0x0f;
          const binary = ((hmac[offset] & 0x7f) << 24) |
                        ((hmac[offset + 1] & 0xff) << 16) |
                        ((hmac[offset + 2] & 0xff) << 8) |
                        (hmac[offset + 3] & 0xff);
          const modulus = Math.pow(10, digits);
          const otp = binary % modulus;
          return otp.toString().padStart(digits, '0');
        } catch (error) {
          console.error('Fallback TOTP generation error:', error);
          return '-'.repeat(options.digits || 6);
        }
      }

      // 簡化的HMAC實現
      simpleHMAC(key, message, algorithm) {
        // 這是一個簡化的實現，僅用於SHA1
        const blockSize = 64;
        const keyBytes = new Uint8Array(key);
        let keyArray = new Uint8Array(blockSize);

        if (keyBytes.length > blockSize) {
          // 簡化處理：直接截斷
          keyArray.set(keyBytes.slice(0, blockSize));
        } else {
          keyArray.set(keyBytes);
        }

        // 建立ipad和opad
        const ipad = new Uint8Array(blockSize);
        const opad = new Uint8Array(blockSize);

        for (let i = 0; i < blockSize; i++) {
          ipad[i] = keyArray[i] ^ 0x36;
          opad[i] = keyArray[i] ^ 0x5c;
        }

        // 建立訊息
        const innerMessage = new Uint8Array(blockSize + message.length);
        innerMessage.set(ipad);
        innerMessage.set(message, blockSize);

        // 使用簡化的SHA1實現
        const hash1 = this.simpleSHA1(innerMessage);
        const outerMessage = new Uint8Array(blockSize + 20);
        outerMessage.set(opad);
        outerMessage.set(hash1, blockSize);
        return this.simpleSHA1(outerMessage);
      }

      // 簡化的SHA1實現
      simpleSHA1(message) {
        const msg = new Uint8Array(message);
        const msgLength = msg.length;
        const bitLength = msgLength * 8;

        // 新增填充
        const paddedLength = Math.ceil((msgLength + 9) / 64) * 64;
        const padded = new Uint8Array(paddedLength);
        padded.set(msg);
        padded[msgLength] = 0x80;

        // 新增長度（64位）
        const lengthBytes = new ArrayBuffer(8);
        const lengthView = new DataView(lengthBytes);
        lengthView.setUint32(0, Math.floor(bitLength / 0x100000000), false);
        lengthView.setUint32(4, bitLength & 0xffffffff, false);
        padded.set(new Uint8Array(lengthBytes), paddedLength - 8);

        // 初始化雜湊值
        let h0 = 0x67452301;
        let h1 = 0xEFCDAB89;
        let h2 = 0x98BADCFE;
        let h3 = 0x10325476;
        let h4 = 0xC3D2E1F0;

        // 處理每個512位塊
        for (let i = 0; i < paddedLength; i += 64) {
          const chunk = padded.slice(i, i + 64);
          const words = new Array(80);

          // 將塊轉換為16個32位字
          for (let j = 0; j < 16; j++) {
            words[j] = (chunk[j * 4] << 24) |
                      (chunk[j * 4 + 1] << 16) |
                      (chunk[j * 4 + 2] << 8) |
                      chunk[j * 4 + 3];
          }

          // 擴充套件16個字到80個字
          for (let j = 16; j < 80; j++) {
            words[j] = this.rotateLeft(words[j - 3] ^ words[j - 8] ^ words[j - 14] ^ words[j - 16], 1);
          }

          // 初始化雜湊值
          let a = h0, b = h1, c = h2, d = h3, e = h4;

          // 主迴圈
          for (let j = 0; j < 80; j++) {
            let f, k;
            if (j < 20) {
              f = (b & c) | ((~b) & d);
              k = 0x5A827999;
            } else if (j < 40) {
              f = b ^ c ^ d;
              k = 0x6ED9EBA1;
            } else if (j < 60) {
              f = (b & c) | (b & d) | (c & d);
              k = 0x8F1BBCDC;
            } else {
              f = b ^ c ^ d;
              k = 0xCA62C1D6;
            }

            const temp = (this.rotateLeft(a, 5) + f + e + k + words[j]) >>> 0;
            e = d;
            d = c;
            c = this.rotateLeft(b, 30);
            b = a;
            a = temp;
          }

          // 新增到雜湊值
          h0 = (h0 + a) >>> 0;
          h1 = (h1 + b) >>> 0;
          h2 = (h2 + c) >>> 0;
          h3 = (h3 + d) >>> 0;
          h4 = (h4 + e) >>> 0;
        }

        // 返回雜湊值
        const result = new Uint8Array(20);
        const view = new DataView(result.buffer);
        view.setUint32(0, h0, false);
        view.setUint32(4, h1, false);
        view.setUint32(8, h2, false);
        view.setUint32(12, h3, false);
        view.setUint32(16, h4, false);
        return result;
      }

      // 左旋轉函式
      rotateLeft(value, amount) {
        return ((value << amount) | (value >>> (32 - amount))) >>> 0;
      }

      // Base32解碼函式
      base32Decode(encoded) {
        const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
        const cleanInput = encoded.toUpperCase().replace(/=+$/, '');

        let bits = '';
        for (let i = 0; i < cleanInput.length; i++) {
          const char = cleanInput[i];
          const index = alphabet.indexOf(char);
          if (index === -1) continue;
          bits += index.toString(2).padStart(5, '0');
        }

        // 移除填充位
        const padding = bits.length % 8;
        if (padding > 0) {
          bits = bits.slice(0, -padding);
        }

        const bytes = [];
        for (let i = 0; i < bits.length; i += 8) {
          const byte = bits.slice(i, i + 8);
          if (byte.length === 8) {
            bytes.push(parseInt(byte, 2));
          }
        }

        return new Uint8Array(bytes);
      }
    }

    // 建立全域性OTP計算器例項
    const otpCalculator = new OTPCalculator();

    // 更新OTP顯示
    async function updateOTP(secretId) {
      const secret = secrets.find(s => s.id === secretId);
      if (!secret) return;

      try {
        const currentTime = Math.floor(Date.now() / 1000);
        const timeStep = secret.period || 30;
        const currentWindow = otpCalculator.getCurrentTimeWindow(timeStep);
        const nextWindow = otpCalculator.getNextTimeWindow(timeStep);

        console.log('更新OTP:', secret.name, '當前時間視窗:', currentWindow, '下一個時間視窗:', nextWindow, '時間:', new Date(currentTime * 1000).toLocaleTimeString());

        // 平行計算當前和下一個OTP
        const [currentToken, nextToken] = await Promise.all([
          otpCalculator.calculateCurrentOTP(secret),
          otpCalculator.calculateNextOTP(secret)
        ]);

        // 更新當前OTP顯示
        const otpElement = document.getElementById('otp-' + secretId);
        if (otpElement) {
          otpElement.textContent = currentToken;
          console.log('當前OTP更新:', currentToken, '時間視窗:', currentWindow);
        }

        // 更新下一個OTP顯示
        const nextOtpElement = document.getElementById('next-otp-' + secretId);
        if (nextOtpElement) {
          nextOtpElement.textContent = nextToken;
          console.log('下一個OTP更新:', nextToken, '時間視窗:', nextWindow);
        }
      } catch (error) {
        console.error('更新OTP失敗:', error);
      }
    }

    // 計算下一個OTP（保持向後相容）
    async function calculateNextOTP(secretObj) {
      return await otpCalculator.calculateNextOTP(secretObj);
    }

    // 啟動OTP倒計時（僅對TOTP有效，HOTP不需要倒計時）
    function startOTPInterval(secretId) {
      const secret = secrets.find(s => s.id === secretId);
      if (!secret) return;

      // HOTP 不需要倒計時，直接返回
      if (secret.type && secret.type.toUpperCase() === 'HOTP') {
        return;
      }

      if (otpIntervals[secretId]) {
        clearInterval(otpIntervals[secretId]);
      }

      otpIntervals[secretId] = setInterval(() => {
        updateCountdown(secretId);
      }, 1000);

      updateCountdown(secretId);
    }

    // 更新倒計時（僅對TOTP有效）
    function updateCountdown(secretId) {
      const secret = secrets.find(s => s.id === secretId);
      if (!secret) return;

      // HOTP 不需要倒計時，直接返回
      if (secret.type && secret.type.toUpperCase() === 'HOTP') {
        return;
      }

      const timeStep = secret.period || 30;
      const remaining = otpCalculator.getRemainingTime(timeStep);

      const progressElement = document.getElementById('progress-' + secretId);
      if (progressElement) {
        const progress = (remaining / timeStep) * 100;
        progressElement.style.width = progress + '%';

        const ratio = remaining / timeStep;
        let color;
        if (ratio > 0.6) {
          color = '#4CAF50';
        } else if (ratio > 0.3) {
          color = '#FF9800';
        } else {
          color = '#F44336';
        }
        progressElement.style.backgroundColor = color;
      }

      // 🔄 防禦性檢查：如果驗證碼顯示為預設值，立即重新整理
      const otpElement = document.getElementById('otp-' + secretId);
      if (otpElement && otpElement.textContent === '------') {
        console.warn('⚠️  檢測到驗證碼未初始化，立即重新整理:', secret.name);
        updateOTP(secretId);
      }

      if (remaining === 0) {
        // 倒計時結束時，立即更新OTP
        updateOTP(secretId);
        // 重新啟動倒計時
        if (otpIntervals[secretId]) {
          updateCountdown(secretId);
        }
      } else if (remaining === 1) {
        // 倒計時即將結束時，提前準備重新整理
        setTimeout(() => {
          if (otpIntervals[secretId]) {
            updateOTP(secretId);
            updateCountdown(secretId);
          }
        }, 1000);
      }
    }
`;
}
