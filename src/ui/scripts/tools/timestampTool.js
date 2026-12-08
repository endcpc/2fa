/**
 * 時間戳工具模組
 */

/**
 * 取得時間戳工具程式碼
 * @returns {string} 時間戳工具 JavaScript 程式碼
 */
export function getTimestampToolCode() {
	return `
    // ==================== 時間戳工具 ====================

    let currentPeriod = 30;
    let timestampInterval = null;

    function showTimestampModal() {
      showModal('timestampModal', () => {
        // 設定預設週期
        setPeriod(30);

        // 開始更新
        updateTimestamp();
        timestampInterval = setInterval(updateTimestamp, 1000);
      });
    }

    function hideTimestampModal() {
      hideModal('timestampModal', () => {
        if (timestampInterval) {
          clearInterval(timestampInterval);
          timestampInterval = null;
        }
      });
    }

    function setPeriod(period) {
      currentPeriod = period;

      // 更新按鈕狀態 - 使用CSS類而不是內聯樣式
      const buttons = ['period30Btn', 'period60Btn', 'period120Btn'];
      const periods = [30, 60, 120];

      buttons.forEach((btnId, index) => {
        const btn = document.getElementById(btnId);
        if (period === periods[index]) {
          btn.classList.add('active');
        } else {
          btn.classList.remove('active');
        }
      });

      updateTimestamp();
    }

    function updateTimestamp() {
      const now = Math.floor(Date.now() / 1000);
      const counter = Math.floor(now / currentPeriod);
      const remaining = currentPeriod - (now % currentPeriod);
      const progress = (remaining / currentPeriod) * 100;

      document.getElementById('currentTimestamp').textContent = now;
      document.getElementById('totpPeriod').textContent = currentPeriod + ' 秒';
      document.getElementById('totpCounter').textContent = counter;
      document.getElementById('remainingTime').textContent = remaining + ' 秒';

      const progressBar = document.getElementById('progressBar');
      progressBar.style.width = progress + '%';

      // 使用與主介面卡片一致的漸變配色（綠色到藍色）
      // 使用 CSS 變數確保主題一致性
      const style = getComputedStyle(document.documentElement);
      const progressFill = style.getPropertyValue('--progress-fill').trim() || 'linear-gradient(90deg, #4CAF50, #2196F3)';
      progressBar.style.background = progressFill;
    }

`;
}
