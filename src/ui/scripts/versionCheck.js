/**
 * 版本顯示與新版本檢測模組
 * 頁面底部顯示當前版本號，並定期檢查 GitHub 倉庫是否釋出了新版本（tag）
 */

import { APP_VERSION } from '../../utils/version.js';
import { SUPPORTED_LANGUAGES } from '../../shared/languages.js';

const GITHUB_REPO = 'wuzf/2fa';
// 檢查結果快取 24 小時，避免頻繁請求 GitHub API（匿名限額 60 次/小時/IP）
const CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;

// 本 fork 的說明文件：根目錄 README 是正體中文，其他語言（含 English）位於 docs/<語言>/README.md。
const DOCS_REPO = 'endcpc/2fa';

/** 正體中文開啟根目錄 README，其他語言使用 docs 下的譯本。 */
export const DOCUMENTATION_LINKS = Object.freeze(
	Object.fromEntries(
		SUPPORTED_LANGUAGES.map((language) => [
			language,
			`https://github.com/${DOCS_REPO}/blob/main/${language === 'zh-TW' ? '' : `docs/${language}/`}README.md`,
		]),
	),
);

/** 官方底部、設定「關於」頁和主題共用的連結；頁面預設是正體中文 */
export const APP_LINKS = Object.freeze({
	documentation: DOCUMENTATION_LINKS['zh-TW'],
	feedback: `https://github.com/${GITHUB_REPO}/issues`,
	source: `https://github.com/${GITHUB_REPO}`,
	releases: `https://github.com/${GITHUB_REPO}/releases/latest`,
	author: 'https://github.com/wuzf',
	themes: `https://github.com/${GITHUB_REPO}/blob/main/docs/THEMES.md`,
});

/**
 * 取得版本檢測程式碼
 * @returns {string} 版本檢測 JavaScript 程式碼
 */
export function getVersionCheckCode() {
	return `// ==================== 版本显示与新版本检测 ====================

    window.APP_VERSION = '${APP_VERSION}';
    let availableVersion = null;
    let latestVersionKnown = false;
    const APP_LINKS = ${JSON.stringify(APP_LINKS)};
    const DOCUMENTATION_LINKS = ${JSON.stringify(DOCUMENTATION_LINKS)};
    const RELEASE_NOTICE_KEY = '2fa-release-notice-dismissed';

    function getDocumentationLink() {
      return DOCUMENTATION_LINKS[typeof getLanguage === 'function' ? getLanguage() : 'en'] || DOCUMENTATION_LINKS.en;
    }

    // applyTranslations 在啟動和切換語言時呼叫
    function refreshDocumentationLinks() {
      document.querySelectorAll('a[data-documentation-link]').forEach(link => link.setAttribute('href', getDocumentationLink()));
    }

    // 主題通過 SDK 的 host.about 讀取；版本號不帶 v 字首
    function getAppAboutState() {
      return {
        version: window.APP_VERSION,
        latestVersion: availableVersion ? availableVersion.replace(/^v/i, '') : null,
        upToDate: latestVersionKnown && !availableVersion,
        author: 'wuzf',
        license: 'MIT',
        links: { ...APP_LINKS, documentation: getDocumentationLink() }
      };
    }

    function refreshVersionLanguage() {
      const badge = document.getElementById('footerUpdateBadge');
      if (badge && availableVersion) {
        badge.textContent = t('versionUpdateAvailable', { version: availableVersion });
        badge.style.display = '';
      }
      renderAboutPanel();
      renderReleaseNotice();
    }

    // 版本號和許可文字隨 data-i18n 翻譯；這裡只處理檢測結果
    function renderAboutPanel() {
      const status = document.getElementById('settingsAboutStatus');
      if (status) {
        status.textContent = availableVersion ? t('versionUpdateAvailable', { version: availableVersion }) : latestVersionKnown ? t('aboutUpToDate') : '';
        status.hidden = !status.textContent;
      }
      const update = document.getElementById('settingsAboutUpdate');
      if (update) update.hidden = !availableVersion;
    }

    // 應用主題會移除官方底部；這時由主程式自己提示新版本，每個版本關閉一次後不再出現
    function renderReleaseNotice() {
      const notice = document.getElementById('appReleaseNotice');
      if (!notice) return;
      let dismissed = null;
      try { dismissed = localStorage.getItem(RELEASE_NOTICE_KEY); } catch (e) { /* 读不到就照常提示 */ }
      if (!availableVersion || document.getElementById('footerUpdateBadge') || dismissed === availableVersion) {
        notice.hidden = true;
        notice.replaceChildren();
        return;
      }
      const message = document.createElement('span');
      message.className = 'app-release-notice-message';
      message.textContent = t('versionUpdateAvailable', { version: availableVersion });
      const view = document.createElement('a');
      view.className = 'app-release-notice-link';
      view.href = APP_LINKS.releases;
      view.target = '_blank';
      view.rel = 'noopener noreferrer';
      view.textContent = t('aboutViewUpdate');
      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'app-release-notice-close';
      close.setAttribute('aria-label', t('close'));
      close.textContent = '×';
      close.onclick = () => {
        try { localStorage.setItem(RELEASE_NOTICE_KEY, availableVersion); } catch (e) { /* 只在本次隐藏 */ }
        notice.hidden = true;
        notice.replaceChildren();
      };
      notice.replaceChildren(message, view, close);
      notice.hidden = false;
    }

    function publishAppAbout() {
      refreshVersionLanguage();
      if (typeof notifyThemeRuntimeEnvironment === 'function') notifyThemeRuntimeEnvironment('host');
    }

    // 與 src/utils/version.js 的 compareVersions 邏輯一致。
    // 不能用 compareVersions.toString() 內聯：esbuild 打包會往函式體注入 __name() 輔助呼叫，瀏覽器端沒有該函式
    function compareVersions(a, b) {
      const parse = (v) =>
        String(v)
          .trim()
          .replace(/^v/i, '')
          .split('.')
          .map((n) => parseInt(n, 10) || 0);
      const pa = parse(a);
      const pb = parse(b);
      const len = Math.max(pa.length, pb.length);
      for (let i = 0; i < len; i++) {
        const x = pa[i] || 0;
        const y = pb[i] || 0;
        if (x > y) {
          return 1;
        }
        if (x < y) {
          return -1;
        }
      }
      return 0;
    }

    /**
     * 檢查 GitHub 倉庫是否有新版本 tag，有則在 footer 顯示提示
     */
    async function checkForNewVersion() {
      const CACHE_KEY = '2fa-version-check';
      const now = Date.now();

      let latest = null;
      try {
        const cached = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
        if (cached && typeof cached.latest === 'string' && now - cached.checkedAt < ${CHECK_INTERVAL_MS}) {
          latest = cached.latest;
        }
      } catch (e) {
        // 快取損壞，忽略
      }

      if (!latest) {
        try {
          const response = await fetch('https://api.github.com/repos/${GITHUB_REPO}/tags?per_page=10', {
            headers: { Accept: 'application/vnd.github+json' },
          });
          if (!response.ok) return;
          const tags = await response.json();
          if (!Array.isArray(tags) || tags.length === 0) return;
          // 取語義化版本最大的 tag（API 返回順序不保證按版本排列）
          latest = tags
            .map((t) => t.name)
            .filter((name) => /^v?\\d+(\\.\\d+)*$/.test(name))
            .sort(compareVersions)
            .pop();
          if (!latest) return;
          try {
            localStorage.setItem(CACHE_KEY, JSON.stringify({ latest, checkedAt: now }));
          } catch (e) {
            // 儲存失敗不影響本次提示
          }
        } catch (e) {
          // 網路失敗（離線、被牆、限額）靜默降級
          return;
        }
      }

      latestVersionKnown = true;
      if (compareVersions(latest, window.APP_VERSION) > 0) {
        availableVersion = latest.startsWith('v') ? latest : 'v' + latest;
      }
      publishAppAbout();
    }

    // 延遲執行，避免與首屏載入競爭
    window.addEventListener('load', () => {
      setTimeout(checkForNewVersion, 3000);
    });
`;
}
