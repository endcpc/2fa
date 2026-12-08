/**
 * 快速 OTP 顯示頁面模組
 * 提供簡潔的 HTML 頁面用於顯示 OTP 驗證碼
 * 與原 2fa 專案介面完全一致
 */

/**
 * 建立簡單的 HTML 頁面用於顯示 OTP 驗證碼（原始風格）
 * @param {string} otp - 要顯示的 OTP 驗證碼
 * @param {Object} options - OTP 生成選項
 * @param {number} options.period - 時間週期（秒），預設：30
 * @param {number} options.remainingTime - 剩餘時間（秒）
 * @param {string} options.type - OTP 類型（TOTP/HOTP）
 * @returns {Response} HTML 回應
 */
export function createQuickOtpPage(otp, options = {}) {
	const { period = 30, remainingTime = 30, type: _type = 'TOTP' } = options;

	const htmlContent = `
<!DOCTYPE html>
<html>
  <head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>2FA OTP Generator</title>
    <style>
      :root {
        --quick-primary: #2196f3;
        --quick-success: #4caf50;
      }

      body {
        font-family: monospace;
        display: flex;
        justify-content: center;
        align-items: center;
        height: 100vh;
        margin: 0;
        background: #1a1a1a;
        color: #fff;
      }
      .container {
        text-align: center;
        padding: 20px;
        max-width: 400px;
      }
      .token {
        font-size: 48px;
        font-weight: bold;
        letter-spacing: 8px;
        margin: 20px 0;
        color: var(--quick-success);
        cursor: pointer;
        user-select: none;
        transition: color 0.1s ease, opacity 0.1s ease;
      }
      .token:hover {
        color: var(--quick-primary);
      }
      .token:active {
        opacity: 0.8;
      }
      .copied-message {
        font-size: 14px;
        color: var(--quick-success);
        opacity: 0;
        transition: opacity 0.3s;
        margin-top: 10px;
        height: 20px;
      }
      .copied-message.show {
        opacity: 1;
      }
      .progress-container {
        width: 100%;
        height: 6px;
        background: #333;
        border-radius: 3px;
        overflow: hidden;
        margin-top: 20px;
      }
      .progress-bar {
        height: 100%;
        background: linear-gradient(90deg, #4CAF50, #2196F3);
        border-radius: 3px;
        transition: width 1s linear;
      }
    </style>
  </head>
  <body>
    <div class="container">
      <div class="token" id="token" title="點選複製">${otp}</div>
      <div class="copied-message" id="copied">已複製!</div>
      <div class="progress-container">
        <div class="progress-bar" id="progress"></div>
      </div>
    </div>
    <script>
      const tokenEl = document.getElementById('token');
      const copiedEl = document.getElementById('copied');
      const totalTime = ${period};
      let remaining = ${remainingTime};
      const progressBar = document.getElementById('progress');

      // 點選複製功能
      tokenEl.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(tokenEl.textContent);
          copiedEl.classList.add('show');
          setTimeout(() => {
            copiedEl.classList.remove('show');
          }, 2000);
        } catch (err) {
          console.error('複製失敗:', err);
        }
      });

      // 設定初始進度
      progressBar.style.width = (remaining / totalTime * 100) + '%';

      const interval = setInterval(() => {
        remaining--;
        progressBar.style.width = (remaining / totalTime * 100) + '%';

        if (remaining <= 0) {
          clearInterval(interval);
          location.reload();
        }
      }, 1000);
    </script>
  </body>
</html>
  `;

	return new Response(htmlContent, {
		headers: {
			'Content-Type': 'text/html; charset=utf-8',
			'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
			Pragma: 'no-cache',
			Expires: '0',
			'Access-Control-Allow-Origin': '*', // 公開 API 允許跨域訪問
			'Access-Control-Allow-Methods': 'GET, OPTIONS',
		},
	});
}

/**
 * Calculate remaining time for current TOTP period
 * @param {number} period - Time period in seconds
 * @returns {number} Remaining seconds
 */
export function calculateRemainingTime(period = 30) {
	const epochTime = Math.floor(Date.now() / 1000);
	const currentCounter = Math.floor(epochTime / period);
	const expirationTime = (currentCounter + 1) * period;
	return expirationTime - epochTime;
}
