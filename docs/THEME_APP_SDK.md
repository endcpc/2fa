# 完整前端主題與 SDK API 1

本文面向獨立主題倉庫作者，對應當前實現的 `themeApiVersion: 2`、`kind: "app"`、`sdkApiVersion: 1`。使用者安裝、離線與安全模式說明見 [主題指南](THEMES.md)。v1 CSS/layout 主題仍使用原協議，不能把 JS 塞進 v1 包。

第一次製作建議從模板倉庫 [wuzf/2fa-theme-template](https://github.com/wuzf/2fa-theme-template) 開始：它已經按本文實現帳戶列表、管理選單、各種狀態和 15 種語言，並帶有開發預覽、測試、打包和主機校驗指令碼，README 按步驟說明。本文是介面與驗收的完整參考。

<!-- APP_THEME_ACTIVATION_STATUS -->

完整前端執行層已通過獨立稽核，社群目錄安裝、聯網隔離預覽和釋出入口已開放。釋出不會跳過裝置端的完整資源準備、SDK 許可及安全恢復檢查；不要修改 Service Worker 來繞過這些檢查。

完整主題正式運行於 2FA 同源頁面，**不是安全沙箱**。SDK 不直接提供種子、認證 fetch 或原始離線寫佇列，但這不意味著主題指令碼沒有同源頁面許可權。包掃描用於資源與構建相容校驗，不是對任意 JavaScript 的安全審計；清單的 `capabilities` 也是描述性字串，不是授權或隔離機制。

## 掛載介面

入口必須是瀏覽器 ESM，並匯出 `mount`：

```js
export function mount({ root, sdk, appearance, signal }) {
	// 只管理 root 内的主题界面。
	return {
		update(nextAppearance) {}, // 可选；接收新的完整配置
		unmount() {}, // 清理订阅、事件、计时器和自建节点
	};
}
```

`mount` 可以返回 Promise、清理函式，或含可選 `update/unmount` 的物件。主機在完整資源準備和當前頁面許可就緒後才匯入入口；正式 app 只在已確認的帳戶會話下啟動。不要在模組頂層啟動定時器、讀帳戶或改頁面；把所有有副作用的工作放入 `mount`。

| 引數         | 合同                                                                                    |
| ------------ | --------------------------------------------------------------------------------------- |
| `root`       | 本次掛載的獨立 DOM 根節點；不是整個 document，也不是官方帳戶 DOM                        |
| `sdk`        | 本次掛載的 API 1 實例，帳戶核心與官方介面共用                                           |
| `appearance` | 凍結的 `{kind, packageId, package, revision, settings, baseUrl, files}`；與帳戶快照分開 |
| `signal`     | 本次掛載的 AbortSignal；失效後停止新命令和介面反饋                                      |

`appearance.package` 為 `{id,name,version}`；`files` 每項為 `{path,url,mime,size,hash}`。使用 `appearance.settings`，不要試圖修改凍結物件。主機不再向主題提供品牌資訊，站點名稱固定為 2FA；需要構建包內檔案時可使用 `new URL('./assets/picture.png', import.meta.url)`。

完整導航用於不同包的切換與升級；同包配置變化可以在當前頁重新準備、解除安裝和掛載。**不能假設只會呼叫 `update`，也不能要求每次重新求值 ESM 頂層。** 預覽支援 `update`，未實現時使用同一預覽授權重新掛載。每次重新掛載都獲得新的 scope，不能複用上次的 SDK、複製票據、DOM 引用或非同步結果。

`unmount` 和 `signal.abort` 不會撤銷已經開始的原生剪貼簿或服務端事務，也不能收回任意同源 ESM 已求值的許可權。所有非同步回撥須再次檢查掛載、會話和有關帳戶的代次，再更新介面；業務事實交給主機記錄。

## 最小掛載示例

下面是可執行的帳戶顯示與設定入口示例，用於驗證包和生命週期；完整發布主題還需實現後文列出的帳戶、選單、恢復、鍵盤和空狀態入口。它讀取主機已提交的驗證碼，不自行計算 OTP。

```js
// entry.js
export function mount({ root, sdk, appearance, signal }) {
	if (signal.aborted) return;
	let active = true;
	let config = appearance;
	root.dataset.themeDemo = '';
	const title = document.createElement('h1');
	const settings = document.createElement('button');
	settings.type = 'button';
	const list = document.createElement('ul');
	root.append(title, settings, list);

	settings.onclick = () => {
		if (active && !signal.aborted) {
			sdk.host.open({ kind: 'settings', section: 'preferences' }, { returnFocus: settings });
		}
	};
	function render(snapshot) {
		if (!active || signal.aborted) return;
		title.textContent = config.package.name;
		settings.textContent = sdk.i18n.t('fabSettings');
		const byId = new Map(snapshot.library.accounts.map((account) => [account.ref.id, account]));
		list.replaceChildren(
			...snapshot.library.view.resultIds.map((id) => {
				const account = byId.get(id);
				const row = document.createElement('li');
				row.textContent = `${account.service.label} · ${account.accountLabel} · ${account.otp.current?.value || '…'}`;
				return row;
			}),
		);
	}
	const unsubscribe = sdk.subscribe(render); // 同步交付一次当前快照
	function unmount() {
		if (!active) return;
		active = false;
		unsubscribe();
		signal.removeEventListener('abort', unmount);
		settings.onclick = null;
		root.replaceChildren();
	}
	signal.addEventListener('abort', unmount, { once: true });
	return {
		update(nextAppearance) {
			config = nextAppearance;
			render(sdk.getSnapshot());
		},
		unmount,
	};
}
```

```css
/* theme.css：限定在自己的根节点，避免覆盖主机弹窗。 */
[data-theme-demo] {
	font-family: system-ui, sans-serif;
	padding: 1rem;
	color: #172025;
	background: #f7faf8;
}
[data-theme-demo] button:focus-visible {
	outline: 3px solid #18724d;
	outline-offset: 3px;
}
[data-theme='dark'] [data-theme-demo] {
	color: #edf4ef;
	background: #172025;
}
```

生產主題請使用穩定節點或框架的 keyed 更新，避免每次快照重建正在聚焦的按鈕或輸入框。自己的路由限於 `#/theme/<主题命名空间>/...`，例如 `#/theme/pixel/accounts`；SDK 沒有公開 router 方法。不要接管 `/otp`、OAuth、API、模組或安全模式路由，也不要自行註冊或接管 Service Worker。

## 包格式與構建

ZIP 根目錄直接放清單和構建產物，不包倉庫頂層目錄，不上傳 GitHub 自動生成的原始碼 ZIP：

```text
2fa-theme.zip
├── 2fa-theme.json
├── entry.js
├── theme.css
├── chunks/
│   └── detail.js
├── assets/
│   ├── background.webp
│   └── font.woff2
└── licenses/
    └── theme.txt
```

`2fa-theme.json` 的基礎部分如下；`files` 必須由實際輸出位元組生成，不能填寫佔位雜湊：

```json
{
	"themeApiVersion": 2,
	"kind": "app",
	"sdkApiVersion": 1,
	"id": "my-authenticator",
	"name": "My Authenticator",
	"version": "1.0.0",
	"author": "Theme author",
	"description": "A standalone 2FA frontend",
	"entry": "entry.js",
	"styles": ["theme.css"],
	"settings": [
		{ "key": "accent", "type": "color", "label": "Accent", "default": "#18724d" },
		{ "key": "compact", "type": "boolean", "label": "Compact", "default": false }
	],
	"files": []
}
```

上面空 `files` 僅用於展示待生成的清單結構，直接匯入會被拒絕。以下獨立倉庫指令碼可把只含構建產物的 `build/` 目錄打包；將上述基礎物件儲存在倉庫根的 `theme.config.json`，安裝 `fflate` 後執行 `node scripts/package.mjs`：

```js
import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { zipSync } from 'fflate';

const root = path.resolve('build');
const mime = {
	js: 'text/javascript',
	mjs: 'text/javascript',
	css: 'text/css',
	json: 'application/json',
	png: 'image/png',
	jpg: 'image/jpeg',
	jpeg: 'image/jpeg',
	webp: 'image/webp',
	gif: 'image/gif',
	woff2: 'font/woff2',
	txt: 'text/plain',
};
async function walk(directory, prefix = '') {
	const files = [];
	for (const item of await readdir(directory, { withFileTypes: true })) {
		const relative = prefix + item.name;
		if (item.isDirectory()) files.push(...(await walk(path.join(directory, item.name), relative + '/')));
		else if (item.isFile() && relative !== '2fa-theme.json') files.push(relative);
		else if (!item.isFile()) throw new Error('Unsupported entry: ' + relative);
	}
	return files.sort();
}
const names = await walk(root);
const entries = Object.create(null);
const files = [];
for (const name of names) {
	const bytes = new Uint8Array(await readFile(path.join(root, name)));
	const type = mime[name.split('.').pop()];
	if (!type) throw new Error('Unsupported file: ' + name);
	files.push({ path: name, mime: type, size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') });
	entries[name] = bytes;
}
const config = JSON.parse(await readFile('theme.config.json', 'utf8'));
entries['2fa-theme.json'] = new TextEncoder().encode(JSON.stringify({ ...config, files }));
await mkdir('release', { recursive: true });
await writeFile('release/2fa-theme.zip', zipSync(entries));
```

該指令碼生成清單，不替代主機校驗。完整 inventory 應包含所有入口、二級/三級 lazy chunk、CSS、JSON、圖片、字型和許可證，包含未訪問過的頁面所需資源。每項 `size` 是位元組數，`sha256` 是原始位元組的 64 位小寫十六進位制 SHA-256；不能在生成雜湊後再壓縮 JS、替換換行或修改素材。

路徑與引用規則：

- 檔案路徑為 1–240 字元的 ASCII 相對路徑，僅允許字母、數字、`.`、`_`、`-`、`/`；無空段、`.`/`..` 段、反斜槓、查詢串、fragment、百分號或大小寫等價衝突。
- `2fa-theme.json` 不放進 `files`；包內不能出現清單之外的檔案。
- JS 只接受 `.js/.mjs` ESM。靜態 import/export 與動態 `import()` 必須引用包內相對路徑；動態目標必須是字串字面量或無插值模板。可用 `import('./chunks/detail.js')`，不可用包名裸 import、CDN import 或 `import(variable)`。將框架及依賴打包進產物。
- `../` 只可用於引用並必須留在包內。`new URL('./assets/picture.png', import.meta.url)` 的靜態目標也會核對 inventory。任意執行時程式碼的行為不由這些靜態檢查保證安全。
- CSS 通過 `styles` 陣列宣告，最多 32 項；不要把 `import './theme.css'` 留在瀏覽器 ESM 中。CSS `@import`、`url()` 與 image-set 素材必須是包內相對資源；不依賴遠端字型或 CSS。規則支援的本檔案 `#fragment` 不產生新的檔案。
- 檔案型別僅有 JS/MJS、CSS、JSON、PNG、JPEG、WebP、GIF、WOFF2，以及 `licenses/` 下的 TXT。沒有 HTML 入口、SVG、WASM、source map 或任意可執行附件。字型和圖片必須通過檔案魔數/型別校驗。
- 正式樣式要限定在主題自己的根節點。自定義字型族和 keyframes 也應有主題字首；保留主機彈層、焦點和螢幕閱讀器語義。

| 專案                                           | v2 上限                                             |
| ---------------------------------------------- | --------------------------------------------------- |
| ZIP 上傳                                       | 12 MiB                                              |
| 完整便攜表示（含清單、個人配置、素材、許可證） | 10 MiB / 256 檔案                                   |
| manifest `files`                               | 1–255 項，給清單留出名額；備份另需配置/個人素材名額 |
| 單份 JS / CSS                                  | 4 MiB / 1 MiB                                       |
| 清單                                           | 128 KiB                                             |
| 非內建主題 / 全實例去重素材                    | 與 v1 共用 20 個主題 / 50 MiB；同主題更新不另佔名額 |

`id` 使用 1–64 位字母、數字、下劃線或短橫線，不能使用 `builtin-` 字首。`version` 為 SemVer；同系列沿用 id，內容變化得到新不可變 packageId。可選 `minHostVersion` 是最低主機 SemVer，主機在預覽和應用時檢查；僅設定 `sdkApiVersion:1` 不會跳過主機版本或完整資源檢查。

可選 `preview` 是包內一張 PNG、JPEG 或 WebP 截圖的路徑（必須在 `files` 中），顯示在外觀編輯器的主題卡片上，按 16:10 從左上角裁切，建議 640×400。截圖請用示例資料，不要包含真實帳戶。沒有 `preview` 或圖片載入失敗時，卡片顯示主題 `public-appearance.json` 的配色。

### PR 上架到社群目錄

主題公共倉庫為 **[wuzf/2fa-theme-mytheme](https://github.com/wuzf/2fa-theme-mytheme)**。作者在自己的倉庫開發和構建，向公共倉庫提交 PR，收錄完整產物：

```text
themes/<manifest.id>/
├── 2fa-theme.zip   完整构建包，内含全部运行资源和必要许可
├── theme.json     贡献指南要求的来源与许可信息
└── LICENSE        分发许可
```

遵循公共倉庫的 CONTRIBUTING 文件生成並提交 `catalog.json`。索引中的主題身份、名稱、版本、包身份、大小和 SHA-256 來自實際 ZIP；校驗通過並經維護者合併後，使用者可在 2FA 的 **外觀與主題 → 社群主題** 直接選擇安裝。CI 只靜態驗證投稿產物，不執行主題 JavaScript 或作者的構建指令碼。

公共倉庫必須實際儲存 ZIP 與全部資源，不能只登記作者的 Release 下載地址、子模組或外鏈。作者倉庫僅用於開發和來源說明，刪除、改名或轉為私有不會影響已合併的主題。主題檔案不能依賴作者站點的字型、圖片、JS 或 CSS。

同一主題只有一個當前條目。更新時沿用 id、更新 SemVer、重新構建並通過 PR 覆蓋 `themes/<id>/2fa-theme.zip`，同步後設資料與索引，不建立多個版本目錄。應用安裝同格式同 id 的新包會替換已安裝條目；內部內容雜湊、當前執行資源與應急恢復引用仍保持一致，不能原地修改某個已經執行的 chunk。

### 使用未上架的主題

上架不是使用主題的前提。實例所有者可以：

- 在 **外觀與主題 → 匯入主題** 上傳構建好的 `2fa-theme.zip`（最大 12 MB）；
- 在 **主題目錄** 中新增自己的公開 GitHub 倉庫（`所有者/仓库名`，最多 5 個）。倉庫結構與官方目錄相同：`main` 分支根目錄的 `catalog.json` 加 `themes/<id>/2fa-theme.zip`，可複製官方倉庫的 `npm run catalog` 生成索引。實例只讀取這兩類檔案並核對 SHA-256、大小和 packageId。

不支援從任意 HTTPS 地址或作者 Release 安裝。2FA 不在伺服器執行 npm install/build。這兩種方式同樣遵循單主題覆蓋規則，安裝後需預覽並應用。

## 主題設定

v2 設定只包含純資料，沒有 v1 `binding`、layout、content、tokens、customCss，也不支援伺服器遷移 JavaScript。清單最多 64 個欄位：

| 型別                | 欄位規則                                         |
| ------------------- | ------------------------------------------------ |
| `boolean`           | 布林預設值                                       |
| `color`             | `#RGB/#RGBA/#RRGGBB/#RRGGBBAA`                   |
| `number`            | 有限數字，可帶 min/max 和正數 step               |
| `select`            | 1–64 個 `{value,label}` 字串選項，預設值必須匹配 |
| `text` / `textarea` | 最大 2048 / 16384 字符，不含 NUL                 |

每項允許 `key/type/label/description/default/min/max/step/options`，不接受未知欄位。v2 欄位標籤和說明目前是字串，**不接受 v1 的 `translations` 欄位**；主題自有介面翻譯由作者提供，主機入口標籤使用 `sdk.i18n.t`。

編輯器按“格式 + id”儲存配置，升級時保留相同型別的合法值，失效值回退預設並提示。`appearance.settings` 是主機外觀配置，`sdk.preferences` 則是使用者語言、明暗與顯示偏好，兩者不是同一份狀態。

## SDK 快照與方法

所有快照、票據和公開配置均只讀。`sdk.subscribe(listener)` 同步傳送一次當前快照，之後按變更推送，返回取消訂閱函式；不要按秒重新取得帳戶或手工計算驗證碼。未確認會話與已退出會話需要顯示對應入口，不能用示例帳戶偽裝真實空狀態。

| 快照字段                                     | 用途                                                                                                             |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `snapshotId/revision/epochs`                 | 本 scope 快照版本與 session/data/clock 代次；不是外觀 revision                                                   |
| `session.state/accessVerified`               | `authenticated/unconfirmed/logged-out` 與會話確認狀態                                                            |
| `library.state/source/refreshState/errorKey` | 初始載入、來源、重新整理與失敗提示；重新整理不等於已有資料必須清空                                               |
| `library.accounts`                           | 所有公開帳戶：ref、service、accountLabel、type、digits、algorithm、period 或 counter、OTP 展示、availableActions |
| `library.view`                               | 統一篩選/排序結果：resultIds、services、groups、found/queryFound/total 及當前選擇                                |
| `library.hidden`                             | 隱藏異常帳戶數量與允許展示的診斷；操作走 host 入口                                                               |
| `connectivity/clock/queue`                   | 連線提示、主機時鐘與離線佇列摘要；queue.operations 不含寫入 body                                                 |
| `preferences/host`                           | 語言/主題偏好；彈窗、未儲存、寫入與 HOTP 操作摘要等                                                              |

帳戶 `ref` 是 `{id,generation}`。`service` 含 label/groupId 和可選 iconURL。`otp` 含 `state/displayRevision/current/next/operation`；HOTP 沒有 next。已提交 code 含 `value/snapshotId/copyAvailability`，TOTP 另有 `validFrom/validUntil` 毫秒時間。展示篩選結果應按 `library.view.resultIds` 找帳戶；不要把 `library.accounts` 全部當作當前可見項。

| 公開方法                              | 引數與返回要點                                                          |
| ------------------------------------- | ----------------------------------------------------------------------- |
| `sdk.getSnapshot()`                   | 當前凍結快照                                                            |
| `sdk.subscribe(listener)`             | 返回 unsubscribe                                                        |
| `sdk.clock.now()`                     | 主機校正後的毫秒時間；掛載失效時 null。適合進度顯示，不參與自行生成 OTP |
| `sdk.view.setQuery(text)`             | 統一搜索，自動 trim/小寫；與服務篩選取交集                              |
| `sdk.view.setServiceFilter(groupId)`  | 使用快照的 groupId，null 清除                                           |
| `sdk.view.setMode(mode)`              | `grouped` 或 `flat`                                                     |
| `sdk.view.setSort(patch)`             | groupSort/flatSort/groupedItemSort 的有效組合，見下文                   |
| `sdk.otp.readCopyTarget(id, slot)`    | 同步返回 `{status:'ready',target}` 或 not-ready；slot 是 current/next   |
| `sdk.otp.copy(target)`                | 傳回原始票據，返回 Promise 操作結果                                     |
| `sdk.otp.reconcile(operationId)`      | 對已有 HOTP 操作只讀對帳；成功為 committed，不再次複製/預留             |
| `sdk.accounts.refresh()`              | 主機帳戶重新整理，Promise 結果，成功狀態為 loaded                       |
| `sdk.accounts.copyURI(ref)`           | 真實帳號 ref；Promise 複製結果                                          |
| `sdk.accounts.copyShareLink(ref)`     | 真實帳號 ref；Promise 複製結果                                          |
| `sdk.host.listActions()`              | 入口後設資料：actionId/labelKey/request/requires/enabled/reason         |
| `sdk.host.open(request, options?)`    | 返回帶 closed Promise 的 flow；options 可帶 returnFocus DOM 節點        |
| `sdk.host.setAppearance(tokens)`      | 可選同步宿主視覺介面；只有已就緒 app scope 生效，詳見下節               |
| `sdk.preferences.set(patch)`          | 僅允許 language/theme/defaultViewMode/otpAnimation，Promise 結果        |
| `sdk.i18n.t(key, params?)`            | 主機文案；自定義主題詞條需自建詞典                                      |
| `sdk.lifecycle.requestReload(reason)` | theme-change/update/recovery，Promise 結果；受未儲存/事務保護           |

`identity` 是隻讀屬性，含 `hostBuild/sdkApiVersion/packageId/appearanceRevision/mode`，正式 SDK 的 mode 為 `live`、預覽為 `preview`。它屬於本次掛載，不會隨著外觀釋出自動變成新執行身份。

排序合法值：groupSort 為 `name-asc/name-desc`；flatSort 為 `oldest-first/newest-first/name-asc/name-desc/account-asc/account-desc`；groupedItemSort 為 `oldest-first/newest-first/account-asc/account-desc`。同步 view 命令通常返回 committed/unchanged/rejected，committed 可另帶 persistence；以返回結果和後續快照為準。

偏好合法值：language 為 `auto` 或主機支援的 15 個語言程式碼；theme 為 `auto/light/dark`；defaultViewMode 為 `remember/grouped/flat`；otpAnimation 為 `none/flow/flip/spotlight`。resolvedLanguage/resolvedTheme/reducedMotion 是讀取狀態，不是可寫欄位。其他設定通過主機設定對話方塊修改。

## 可選宿主視覺介面

`sdk.host.setAppearance(tokens)` 是 API 1 的可選增量，不增加 manifest 欄位。舊主題不呼叫時，主機保持原有外觀；新主題須先檢查方法是否存在，舊主機可以繼續顯示主題帳戶頁與官方預設彈窗。

```js
if (typeof sdk.host.setAppearance === 'function') {
	sdk.host.setAppearance({
		surface: '#fffdf7',
		text: '#1b1b1f',
		stroke: '#1b1b1f',
		accent: '#a8d49b',
		accentHover: '#94c486',
		accentText: '#1b1b1f',
		radius: 0,
		controlRadius: 0,
		borderWidth: 2,
		fontFamily: ['Pixel2FA Text', 'Microsoft YaHei', 'sans-serif'],
		shadow: { x: 4, y: 4, blur: 0, spread: 0, color: '#1b1b1f' },
		controlShadow: null,
	});
}
```

返回值同步為 `{status:'completed'}`，或 `{status:'rejected',reason}`；reason 為 `invalid-appearance`、`mount-invalidated` 或 `unavailable`。completed 只表示視覺引數已接受，不是儲存業務設定或釋出成功。在 mount 階段引數僅暫存，主機確認 startup ready 後才啟用。

合法物件**替換整份**視覺配置，不累積 patch；缺失欄位保持官方預設。整個引數 `null` 恢復當前 scope 的預設外觀；`shadow:null` 或 `controlShadow:null` 僅關閉相應陰影。非法或未知欄位整份拒絕並保留上一份有效配置。

| 欄位                                                            | 允許值                                                                                                         |
| --------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `surface/subtle/hover/text/muted/line/stroke`                   | `#RGB/#RGBA/#RRGGBB/#RRGGBBAA`                                                                                 |
| `accent/accentHover/accentText/selected`                        | 同上；主按鈕填充、懸停、文字及選中背景                                                                         |
| `danger/dangerBackground/dangerFill/dangerFillHover/dangerText` | 同上；危險提示與危險按鈕分別設定                                                                               |
| `warning/warningBackground/success/successBackground`           | 同上；提示與狀態顏色                                                                                           |
| `radius/controlRadius/borderWidth`                              | 有限 number，分別為 0–24、0–16、1–3，單位 px；不接受數字字串                                                   |
| `shadow/controlShadow`                                          | `null` 或完整 `{x,y,blur,spread,color}`；x/y 為 −8–8，blur 為 0–64，spread 為 0–8，均為有限 number，color 同上 |
| `fontFamily`                                                    | 1–8 個非空字型族名稱字串，每項最多 80 字元；不接受控制符和 CSS 結構字元                                        |

字型族由主機安全序列化，`sans-serif`、`system-ui` 等通用族保持 CSS 關鍵字含義。只引用主題已有字型或系統 fallback，主機不會下載新字型。不接受 `var()`、URL、任意 CSS、選擇器或控制佈局、字號、定位、遮罩、z-index、display、pointer-events 的引數。

作用範圍為官方彈窗及其控制元件、內部選單和官方 toast，明確排除 `#appThemeRoot` 及其子樹。主題仍自行繪製帳戶頁面與帳戶選單；方法不改變業務表單 DOM、校驗、焦點、關閉、儲存和離線行為。

每次掛載有獨立 owner。解除安裝、失敗、登出、許可失效、頁面離開及官方回退會由主機同步清理，不依賴主題非同步 unmount；舊 owner 不能修改或清理新 owner 的樣式。safeMode 不啟用此介面，視覺引數不寫伺服器或 localStorage。主題在 resolvedTheme、強調色、字型設定變化時傳送新的完整物件即可，應按值去重；主機也會去重且不會因此釋出帳戶快照。

隔離預覽的 mock SDK 使用同一校驗規則，只在 iframe 內儲存和清理這些視覺引數，不通過 RPC 修改父頁面彈窗。現有預覽 `host.open` 仍為模擬命令，不提供真實業務表單；彈窗的實際外觀和操作須在正式宿主的隔離測試實例驗證。

## 複製票據與 HOTP

複製時在真實使用者點選的同步呼叫棧中取得票據並呼叫 `copy`。不要先 await 動態 import、網路請求或動畫；不要從 DOM 文本複製，不要快取、克隆、序列化或拼裝 target。target 與當前 SDK 實例繫結；跨視窗、跨帳戶代次和掛載失效時，主機重新核驗並拒絕舊票據。

```js
// 将返回函数直接绑定到本次挂载的按钮 onclick。
function copyHandler(sdk, signal, accountId, slot, showOutcome) {
	return () => {
		if (signal.aborted) return;
		const before = sdk.getSnapshot();
		const account = before.library.accounts.find((item) => item.ref.id === accountId);
		if (!account) return;
		const read = sdk.otp.readCopyTarget(accountId, slot);
		if (read.status !== 'ready') return;
		// 动效可在此同步结束；票据始终保持原对象。
		sdk.otp.copy(read.target).then((outcome) => {
			if (signal.aborted) return;
			const current = sdk.getSnapshot();
			const latest = current.library.accounts.find((item) => item.ref.id === accountId);
			if (current.epochs.session !== before.epochs.session || latest?.ref.generation !== account.ref.generation) return;
			showOutcome(outcome); // 同时结合 host.operations 展示在途/未知事实。
		});
	};
}
```

HOTP 複製包含獨立事實：`clipboard`、`reservation`、`localCommit`、`reconciliation`、`counterAdvanced` 與 `recovery`。`status:'settled'` 不表示全部成功，剪貼簿成功也不代表計數器預留已確認；5xx/網路未知不能顯示為明確拒絕。訂閱 `snapshot.host.operations` 以及帳戶的 `otp.operation`，即使帳戶被篩選隱藏，也保留在途狀態與恢復入口。

在途或結果未知時**不能自動重試複製、再次預留或回退本地 counter**。由使用者呼叫 `sdk.otp.reconcile(operationId)` 取得權威狀態，必要時再請求 `sdk.lifecycle.requestReload('recovery')`；主機會判斷資格並確認。HOTP 離線不可預留，按鈕應反映 copyAvailability/連線/操作狀態。對帳成功只說明讀取了伺服器現狀，不證明某次未知請求是否恰好推進計數器。舊掛載晚返回的結果不應重新開啟 toast、彈窗或改變新頁面。

## 有型別的主機入口

帳戶表單、密碼、備份、同步服務等使用現有主機流程；主題不重複實現帳戶 API。`host.open()` 開始返回 opening 並帶 closed Promise，立即拒絕也帶已決議的 closed。`closed` 只是彈窗已關閉，不等於儲存成功；可能結果還包括 cancelled/committed/queued-offline/completed/rejected/unknown/session-invalidated。根據快照和明確業務結果更新介面。

| `request.kind`                                                | 引數                                                                              |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| login、logout、account-add                                    | 無                                                                                |
| account-edit、account-delete、account-qr                      | `account: account.ref`，必須是最新代次                                            |
| scan-import、import、export、backup、tools                    | 無                                                                                |
| tool                                                          | `tool: 'qr-decode'/'qr-generate'/'base32'/'timestamp'/'key-check'/'key-generate'` |
| settings                                                      | 可選 `section: 'security'/'preferences'/'sync'/'custom-code'`，預設 security      |
| sync-provider                                                 | `provider: 'webdav'/'s3'/'onedrive'/'gdrive'`                                     |
| appearance、recovery、hidden-accounts、offline-queue          | 無                                                                                |
| offline-queue-edit、offline-queue-retry、offline-queue-cancel | `operationId` 來自佇列摘要                                                        |
| offline-queue-status-retry、extension、pwa-install、quick-otp | 無                                                                                |

`listActions()` 的帳戶/佇列入口提供 requires 標記，不能把缺少 account/operationId 的模板直接提交。填寫最新 ref 或真實佇列 operationId，不把庫內 HOTP operationId 當作離線佇列 ID。僅使用表內欄位，額外未知引數會被拒絕，最終許可仍由 open 檢查。

`listActions()` 是能力清單，主題應根據功能用途與當前快照組織導航。`requires:null` 只表示無需額外引數，`enabled:true` 也不表示當前需要展示該操作。新增、匯入、備份、設定等使用者功能暫不可用時，可以保留可發現的入口及原因；隱藏帳戶、離線佇列和佇列狀態重試則由有對應記錄或異常的狀態區域承接，無需無條件複製到管理選單。狀態消失時應處理焦點返回，宿主彈窗持有焦點時不要搶焦點；可能消失的狀態按鈕開啟 host flow 時，應傳入穩定可見的 `returnFocus`。

會話需區分 `authenticated/unconfirmed/logged-out`：未確認會話仍可能有本地資料，不能移除其退出/鎖定路徑。安裝入口結合 `host.installAvailable` 與 descriptor 可用性展示；更新操作僅在 `host.updateAvailable/versionMismatch` 時提示。恢復預設介面和獨立驗證碼生成器是使用者功能，其操作名稱可使用 `appearanceUseDefault` 和 `quickOtpTitle`，不要把安全模式狀態句或應用標題用作按鈕名稱。主題自定佈局時仍需保留這些能力的合適入口，不改變 SDK 鑑權與命令契約。

```js
const account = sdk.getSnapshot().library.accounts.find((item) => item.ref.id === selectedId);
if (account) {
	const flow = sdk.host.open({ kind: 'account-edit', account: account.ref }, { returnFocus: editButton });
	const result = await flow.closed;
	if (!signal.aborted && result.status === 'committed') {
		// 只处理明确提交结果；通常以 subscribe 中的新账户快照刷新列表。
	}
}
```

## 隔離預覽、離線與驗收

### 可選公共靜態外觀

包可在根目錄提供 `public-appearance.json`，並將其作為 `application/json` 普通檔案加入既有 `manifest.files` 的 size/SHA256 清單。不要新增 manifest 頂層欄位；themeApiVersion 2 / sdkApiVersion 1 保持不變。舊主機只把它當普通檔案，新主機在安裝、預覽和釋出時嚴格驗證。沒有此檔案時維持官方預設，存在但非法時拒絕整個操作，不能以“忽略外觀”繼續安裝。

```json
{
	"formatVersion": 1,
	"light": { "surface": "#fffdf7", "text": "#222222", "fontFamily": ["My Font", "sans-serif"] },
	"dark": { "surface": "#222222", "text": "#eeeeee", "fontFamily": ["My Font", "sans-serif"] },
	"fonts": [{ "family": "My Font", "path": "assets/font.woff2", "weight": [400, 700], "unicodeRange": "U+0000-00FF" }],
	"variants": [
		{
			"setting": "handwriting",
			"values": { "false": { "light": { "fontFamily": ["sans-serif"] }, "dark": { "fontFamily": ["sans-serif"] } } }
		}
	]
}
```

`light` / `dark` 及每項變體 patch 採用 `sdk.host.setAppearance()` 相同的有限 token 規則，允許部分欄位，遺漏欄位使用官方 fallback。不會執行 JavaScript、表示式、條件、字串插值或任意 CSS。未知欄位、外部 URL、CSS 值、非法字型宣告均拒絕。

- `variants` 可省略，最多 4 個不重複 setting，每個 values 最多 16 項。只可引用 manifest 中已有 boolean/select；boolean 的 JSON 鍵是 `"true"` / `"false"`，select 鍵必須是合法 option.value。可省略無需覆蓋的值；按 variants 宣告順序淺覆蓋 light/dark token，fontFamily 和 shadow 整體替換。patch 至少含 light/dark 之一，省略的模式保持前值。只使用服務端驗證後的 settings。
- `fonts` 可省略，最多 4 個 family、64 個 face。family 為受限非 generic 名稱，path 必須與同包已驗證 `font/woff2` 清單精確匹配；字型魔數、長度和 SHA 沿用完整包校驗。weight 預設 400，可為 100–900 的整數或有序 `[min,max]`；style 僅 normal/italic，預設 normal；font-display 固定 swap。
- unicodeRange 可省略；單項不超過 32 KiB / 4096 段，僅接受 `U+码点`、`U+起点-终点`、尾部 `?` wildcard。解析後檢查 0–0x10FFFF、排序合併相鄰/重疊區間，再生成規範 CSS；不直接拼接輸入。主機只輸出解析後 light/dark 引用的家族及其分片，使用 packageId 派生內部 family 防止跨包衝突。主題執行態仍使用自己的原 family。
- 描述原檔案最大 128 KiB；描述和字型均計入原包檔案數與總大小預算，沒有額外上傳/公共資源豁免。

服務端從包位元組與設定派生 `snapshot.publicAppearance`，內容只有有限 light/dark、當前同包字型 URL/hash/size 及包身份，沒有完整 variants/settings、帳戶或認證資料。此欄位由主機擁有，PUT/預覽請求不能自行覆蓋。釋出仍須完成全部檔案最終驗證與 CAS 原子事務，GC 和離線 inventory 沿用完整包引用。

公開描述用於首頁登入 baseline、快速/獨立 OTP、首次設定及站內 OAuth 返回頁；不執行 app entry 或包 CSS。OAuth 返回頁不啟用 v1 主題 CSS。safeMode 或 disableCustomCode 時各入口都跳過外觀讀取/字型/描述；離線恢復兜底、自包含 HTML 匯出與 JSON 錯誤維持獨立預設。獨立分享 OTP 不增加秘密快取或離線能力。

首頁公共 baseline 與執行態視覺各自擁有 style/scope：主題成功 running 後執行態優先；登出/失效只撤銷執行態而保留已釋出 baseline。只有確認 current tuple 的同包設定更新才能更新 DOM baseline，失敗候選/遲到 owner 不更新；跨包沿用重新整理邊界。舊主機發布的快照缺少派生欄位時只讀不遷移，重新應用後才啟用。預覽投影字型使用現有 capability URL，不提前公開包檔案，也不改變父頁面 baseline。

預覽使用真實包，但僅注入合成 SDK。首次開啟、增加新資源或到期後重新開啟需要聯網；授權固定五分鐘，不隨設定更新延長。預覽資源使用只覆蓋該包及個人素材的匿名授權 URL；指令碼不能依賴 `/api/secrets`、真實剪貼簿、登入憑據或任意聯網請求。動態圖片可設定 `img.crossOrigin = 'anonymous'` 後再設定 src，以相容 opaque origin。預覽內的模擬成功不等於瀏覽器實際許可權或服務端寫入驗收。

正式執行前主機會準備當前完整構建、所有包檔案和恢復殼，因此不要在主題中自行選擇 worker、執行 skipWaiting、清理應用快取或把新版檔案補入舊版組合。服務端已釋出、主題執行成功和本裝置離線就緒分別判斷；需要重新整理時使用 lifecycle 入口，不直接 location.reload。安全恢復 URL 為 `/?safeMode=1`，舊 `?disableCustomCode=1` 繼續有效。

釋出前至少完成：320/390/768/1440 寬度、淺/深色、長文字、全部支援語言；分組/平鋪與各排序；當前碼/下一碼、HOTP pending/未知/對帳；選單實際命中、鍵盤和焦點恢復；主機編輯儲存、同步、佇列；配置遷移、包升級、v1↔v2；首次無 controller、離線資源缺失、安全模式、BFCache 和舊非同步結果。遵循 `prefers-reduced-motion`，並提供載入、空、無結果、離線和登入狀態，不用示例資料掩蓋失敗。

參考實現是模板倉庫 [wuzf/2fa-theme-template](https://github.com/wuzf/2fa-theme-template)。它使用主機 SDK、獨立構建與合成開發殼；開發殼測試不替代正式安裝和實機驗收。模板的 `npm run test:host` 用主專案的匯入器校驗產物，需要把主專案克隆到旁邊並設定 `HOST_ROOT`，具體步驟見模板 README。

本合同的原始碼依據：[appSchema](../src/themes/appSchema.js)、[資源校驗](../src/themes/appResources.js)、[SDK](../src/ui/runtime/themeSdk.js)、[檢視狀態](../src/ui/runtime/accountViewState.js)、[主機入口](../src/ui/runtime/hostFlows.js)、[宿主生命週期](../src/ui/scripts/appThemeHost.js)。以這些公開邊界為準，不把內部 controller 方法當作主題 API。
