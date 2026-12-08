# 自定義主題與外觀

2FA 支援兩種主題格式，均可在獨立倉庫製作，無需修改主專案原始碼。認證、驗證碼、HOTP、離線佇列和帳戶操作繼續使用主程式的同一套業務核心。

| 格式          | 適用範圍                                         | 執行方式                                                                 |
| ------------- | ------------------------------------------------ | ------------------------------------------------------------------------ |
| v1 樣式和佈局 | 調整官方頁面的區域、卡片、導航和配色             | 宣告式佈局、CSS、圖片和字型；不執行主題 JavaScript，不接受任意 HTML 模板 |
| v2 完整前端   | 獨立組織整個帳戶介面、互動、畫素或手繪等視覺風格 | `kind: "app"` 的受信任 ESM，使用 SDK API 1 接入帳戶與主機功能            |

**v2 正式執行不是沙箱。** 主題 JavaScript 與 2FA 頁面同源，具有頁面許可權，可訪問帳戶資料和傳送網路請求；SDK 的資料投影不構成許可權隔離。只應用自己信任的作者和版本。隔離的合成預覽與正式執行的信任模型不同。

<!-- APP_THEME_ACTIVATION_STATUS -->

v2 已通過完整資源、恢復路徑和獨立稽核，可安裝、聯網預覽並應用。釋出成功後，每臺裝置仍需準備對應的完整執行資源；資源暫不可用時會保留官方介面或提供安全恢復入口。

v2 作者直接閱讀 [完整前端主題與 SDK API 1](THEME_APP_SDK.md)。本文後半部分的佈局、繫結和 CSS 示例專用於 v1。

## 製作自己的主題

先按想改的範圍選格式：

- **只換配色、卡片和佈局**：用 v1，不需要寫 JavaScript。按本文「v1 作者：最小可用主題」一節準備 `2fa-theme.json` 和 CSS，打包成 ZIP 即可。
- **自己設計整個介面**：用 v2。從模板倉庫 [wuzf/2fa-theme-template](https://github.com/wuzf/2fa-theme-template) 開始，在 GitHub 上點 **Use this template** 建立自己的倉庫。模板帶有開發預覽、測試、打包和校驗指令碼，README 按步驟說明從建立、本地預覽、校驗到匯入和釋出的全過程；介面、清單和驗收要求見 [完整前端主題與 SDK API 1](THEME_APP_SDK.md)。

做好的主題按下文「安裝自己的主題」匯入自己的實例試用，再決定釋出到自己的主題目錄或投稿官方目錄。

## 使用主題

從設定開啟 **外觀與主題**。彈窗左側依次是：

- **主題**：官方預設主題和本實例已安裝的主題。點選卡片即在右側預覽；已安裝主題的卡片右上角可以刪除。**匯入主題** 選擇本機的主題 ZIP（最大 12 MB）安裝，安裝後同樣只預覽，點選 **應用外觀** 才生效。
- **社群主題**：官方目錄 [wuzf/2fa-theme-mytheme](https://github.com/wuzf/2fa-theme-mytheme) 和你新增的主題目錄中、本實例尚未安裝的主題。來自自己目錄的主題會註明「來自 所有者/倉庫名」。點選後安裝並開啟預覽；某個目錄暫時無法載入時只顯示一行提示和 **重試**，不影響其他目錄。
- **主題目錄**（社群主題下方）：填寫公開 GitHub 倉庫 `所有者/仓库名` 後點擊 **新增目錄**，最多 5 個；點 × 移除。移除目錄不會刪除已經從它安裝的主題。
- **主題設定**：當前主題作者宣告的選項，例如強調色、圓角、密度和字型；**重置主題設定**恢復作者預設值。

右側預覽使用示例帳戶，可切換桌面、平板、手機和淺色、深色，並選擇帳戶工作區、登入頁、空狀態或離線狀態。修改只在點選 **應用外觀** 後釋出到實例；點選 **取消** 或關閉時會確認是否放棄未應用的修改。另一裝置修改外觀造成衝突時，請重新載入已儲存外觀後再應用。

安裝與應用是兩個步驟；安裝不會自動執行正式主題。v2 應用前有同源指令碼的受信確認。每個“格式 + 主題 id”只保留一個已安裝版本，從社群更新會替換該主題的已安裝條目。新包校驗或儲存失敗時保留原條目；安裝成功後先預覽配置遷移結果，再應用。配置按“格式 + 主題 id”隔離；系統保留同名、同類型且仍有效的欄位，新增欄位使用預設值，失效或移除的設定會提示調整。

社群主題下方的 **自動更新官方主題** 預設開啟，關閉後不再自動更新。開啟時，每天北京時間 0 點的定時任務檢查一次官方目錄：從官方目錄安裝的主題有新版本時自動安裝；當前正在使用的主題直接換成新版，設定按上面的規則保留。以下情況不自動更新，仍在社群主題中顯示 **更新主題**，由你手動處理：

- 匯入的 ZIP 和自己新增的主題目錄中的主題（這些主題沒有經過官方目錄的稽核）；
- 新版要求更高版本的 2FA；
- 新版申請了舊版沒有的許可權（`capabilities`）；
- 正在使用的主題有設定在新版中失效、改了型別或被移除。

最近的自動更新和需要手動處理的更新會顯示在開關下方。手動匯入舊版 ZIP 可以退回舊版本；匯入的主題之後不再自動更新，從官方目錄重新安裝後才會恢復。

### 安裝自己的主題

主題會在本站以你的身份執行指令碼，只安裝你信任來源的主題。有三種方式：

1. **匯入主題**：在 **外觀與主題** 中選擇構建好的 `2fa-theme.zip`。適合自己開發或只在本實例使用的主題。
2. **自己的主題目錄**：建一個公開 GitHub 倉庫，結構與官方目錄相同：根目錄的 `catalog.json` 加上 `themes/<主题 id>/2fa-theme.zip`，`catalog.json` 中的 `sha256`、`size` 和 `packageId` 與包一致（可複製官方倉庫的 `npm run catalog` 生成）。實例只讀取該倉庫 `main` 分支的這兩類檔案，不跟隨作者連結或其他地址；私有倉庫無法讀取。在主題目錄中新增 `所有者/仓库名` 後，其中的主題出現在社群主題裡，更新時推送新的包和 `catalog.json` 即可。
3. **上架官方目錄**：向公共倉庫 **`wuzf/2fa-theme-mytheme`** 提交 PR。按公共倉庫的貢獻指南，將完整包、主題資訊和許可提交到 `themes/<主题 id>/`，生成目錄索引，經維護者稽核合併後即可在所有實例的社群主題中選擇。

不提供從任意網址安裝。

公共倉庫儲存主題程式碼、樣式、圖片、字型及許可的完整副本。作者倉庫連結只作來源說明，安裝不依賴該倉庫或其 Release；作者倉庫改名、轉為私有或刪除，不影響已經合併的主題。更新時提交 PR 覆蓋同一目錄中的 `2fa-theme.zip` 和資訊，不新增版本目錄。

### 完整前端預覽與本裝置執行

v2 預覽需要聯網，執行包內真實構建產物，但帳戶、驗證碼及操作結果都是合成數據。預覽視窗僅允許指令碼執行，不向主題提供登入憑據或真實帳戶 SDK；預覽按鈕不會真實修改帳戶或複製金鑰。每次預覽授權固定有效 **5 分鐘**，普通配色、文字、模式和尺寸變化不會延長有效期；到期後點擊 **更新預覽**。每個登入所有者最多同時保有 2 個預覽，每分鐘最多建立 6 個；關閉視窗和會話失效會撤銷本地預覽，遠端撤銷失敗時仍受固定到期時間約束。

**已釋出、本頁已執行、本裝置離線就緒是三個狀態。** 服務端儲存成功不表示每個瀏覽器已經完成啟動。v2 啟動前，本裝置需要準備對應主機構建、主題所有檔案及獨立恢復頁，並取得當前 Service Worker 的執行許可。未受控制、空間不足、資源缺失或不相容時保留官方介面或給出恢復入口；不要手動清快取來跳過準備。從 1.13.1 或更早的版本升級後，瀏覽器裡還是不能執行 v2 主題的舊版 Service Worker：只開著一個 2FA 頁面時，應用或開啟 v2 主題會先下載主題，再換成新版 Service Worker 並自動重新整理一次；同時開著其他 2FA 頁面（包括已安裝的應用）時會提示先關閉它們，關閉後點「重試」即可。

不同 app 包之間的切換和升級需要完整重新整理。相同 app 包只修改設定時，主機可在當前頁面重新準備並掛載；主題應清理舊掛載。舊標籤頁不會混用新舊構建模組，尚未儲存的編輯、在途寫入和 HOTP 操作會阻止不安全的重新整理。

首次從未快取的裝置離線訪問不保證可用。即使已經離線就緒，瀏覽器主動清理站點儲存仍可能使資源不可用；明確的登入拒絕也不會被離線快取掩蓋。HOTP 離線時不能執行需要服務端預留計數器的複製。

## 恢復

帳戶自動備份不包含主題。

如果主題或程式碼導致頁面無法操作，訪問：

```text
https://你的域名/?safeMode=1
```

該入口臨時停用主題和已有自定義程式碼，使用獨立基礎介面。舊的 `disableCustomCode=1` 恢復連結繼續有效。儲存修改不會自動離開安全模式，使用明確的退出按鈕才會重新載入已儲存配置。

## v1 作者：最小可用主題

ZIP 根目錄放置以下檔案，不要額外包一層目錄：

```text
2fa-theme.zip
├── 2fa-theme.json
├── theme.css
├── preview.webp       可选
└── assets/
    ├── background.webp
    └── font.woff2
```

一個沒有附件的有效 `2fa-theme.json`：

```json
{
	"themeApiVersion": 1,
	"id": "my-space",
	"name": "我的空间",
	"version": "1.0.0",
	"author": "主题作者",
	"description": "带侧栏导航的个人 2FA",
	"styles": "theme.css",
	"layout": {
		"header": ["brand", { "id": "actions", "type": "actions", "mode": "toolbar" }],
		"leading": ["service-nav"],
		"main": ["search", "view-controls", "system-status", "accounts"],
		"trailing": [{ "id": "welcome", "type": "text" }],
		"footer": ["footer"]
	},
	"tokens": {
		"light": { "--2fa-accent": "#006c67", "--2fa-radius": "12px" },
		"dark": { "--2fa-accent": "#72d9cf", "--2fa-radius": "12px" }
	},
	"content": {
		"welcome": { "title": "欢迎", "text": "这是我的验证器。" }
	},
	"settings": [
		{
			"key": "radius",
			"type": "select",
			"label": "圆角",
			"default": "12px",
			"options": [
				{ "value": "0px", "label": "方角" },
				{ "value": "12px", "label": "圆角" }
			],
			"binding": { "type": "variable", "name": "--2fa-radius" }
		},
		{
			"key": "welcomeText",
			"type": "textarea",
			"label": "欢迎文字",
			"default": "这是我的验证器。",
			"binding": { "type": "content", "component": "welcome", "field": "text" }
		}
	]
}
```

配套 `theme.css`：

```css
[data-part='account'] {
	background: var(--2fa-surface);
	border: 1px solid var(--2fa-border);
	border-radius: var(--2fa-radius);
	padding: var(--2fa-card-padding);
}

[data-part='region-leading'],
[data-part='region-trailing'] {
	padding: 20px;
	background: var(--2fa-surface);
	border-radius: var(--2fa-radius);
}

[data-part='service-nav'] {
	display: flex;
	flex-direction: column;
	gap: 6px;
}

@media (prefers-reduced-motion: reduce) {
	:root {
		--2fa-motion: 0ms;
	}
}
```

需要圖片時，使用相對路徑，如 `url("assets/background.webp")`。支援 PNG、JPEG、WebP、GIF、WOFF2；HTML、JavaScript、SVG 和可執行附件不能放入主題包。系統解析 CSS 和素材引用，儲存到實例後重新生成引用，不在執行時依賴主題作者的站點。

### 協議與版本

`themeApiVersion` 固定為 `1`，它與應用版本、主題自身版本獨立。`id` 為 1–64 位字母、數字、下劃線或短橫線，不能使用保留的 `builtin-` 字首；`name` 必填，`version` 使用語義化版本，例如 `1.2.0`。

同一 `id` 表示同一個主題系列。同格式、同 id 的新包替換已安裝條目，僅保留一個可選擇版本。系統內部仍根據規範化內容計算不可變 `packageId`，正在執行的頁面和隔離預覽所引用的資源不會在更新途中被覆蓋；這些資源不屬於可瀏覽的歷史版本，無引用後按回收規則清理。未識別的清單欄位會被拒絕，請通過已支援的配置欄位擴充功能主題。

### 佈局與內容

佈局有五個區域：`header`、`leading`、`main`、`trailing`、`footer`。每個區域是有序陣列。字串 `"search"` 等價於 `{ "id": "search", "type": "search" }`。

| 元件型別                 | 能力                           |
| ------------------------ | ------------------------------ |
| `brand`                  | Logo、站點名稱和簡介           |
| `service-nav`            | 服務分組篩選，與文字搜尋取交集 |
| `search`                 | 搜尋與清除                     |
| `view-controls`          | 聚合／平鋪與排序               |
| `system-status`          | 離線、錯誤及隱藏帳戶狀態       |
| `accounts`               | 帳戶、驗證碼、進度及空狀態     |
| `actions`                | 全部帳戶操作入口               |
| `footer`                 | 頁尾                           |
| `text`、`image`、`links` | 可重複的個性內容               |

`search/view-controls/system-status/accounts/actions` 必須各有且僅有一個，不能隱藏；`accounts` 必須在 `main`。其他內建元件最多一個，內容元件可以重複，但每個 `id` 必須唯一。

可選元件可以宣告 `hidden: true`。`actions` 支援 `mode: "floating"` 或 `mode: "toolbar"`；使用正式模式切換，不用 CSS 模擬懸浮入口的拖拽狀態。

`content` 的鍵對應內容元件的 `id`：

```json
{
	"welcome": { "title": "欢迎", "text": "个人说明" },
	"picture": { "src": "assets/background.webp", "alt": "背景风景", "title": "我的照片" },
	"bookmarks": {
		"title": "常用链接",
		"items": [{ "label": "项目主页", "href": "https://example.com" }]
	}
}
```

分別用於 `text/image/links`。連結允許 HTTPS 或 `mailto:`；內容作為文本顯示，不支援 HTML。主題的自由度來自區域組合和 CSS，不支援任意巢狀模板。

官方佈局在小於 768px 時使用單欄，768–1199px 最多兩欄，1200px 起可使用三欄。主題作者仍需驗證自定義 CSS 在窄屏下不會遮擋搜尋、帳戶或操作入口。

### 配置字段

`settings` 最多 64 項，每項具有唯一 `key`、`type`、`label`、`default` 和 `binding`。支援：

| 型別               | 額外欄位／值                                                          |
| ------------------ | --------------------------------------------------------------------- |
| `boolean`          | 預設值為布林值                                                        |
| `color`            | 十六進位制顏色，如 `#008080`                                          |
| `number`           | 可選 `min/max/step`                                                   |
| `select`           | `options: [{ "value": "...", "label": "..." }]`，預設值必須是一個選項 |
| `text`、`textarea` | 文字                                                                  |

繫結有三種形式：

```json
{ "type": "variable", "name": "--theme-my-color" }
{ "type": "attribute", "name": "data-theme-option-density" }
{ "type": "content", "component": "welcome", "field": "text" }
```

變數繫結接受 `--2fa-*` 或 `--theme-*`。屬性繫結必須使用 `data-theme-option-*` 且欄位為 `boolean/select`。內容繫結只能指向已經宣告的內容元件，欄位為 `text/title/src/alt`。不支援模板表示式和自定義配置指令碼。

數值欄位的變數繫結可以增加 `unit`，接受 `px/rem/em/%/ms/s/vw/vh`，例如 `{ "type": "variable", "name": "--2fa-font-size", "unit": "px" }`。預設值和使用者配置仍儲存數字，應用樣式時才附加單位。

欄位可提供 `description`，以及 `translations` 中的語言標籤：

```json
{
	"translations": {
		"en": { "label": "Welcome message", "description": "Text in the side panel" },
		"zh-CN": { "label": "欢迎文字", "description": "显示在侧栏的文字" }
	}
}
```

### 穩定樣式介面

優先使用 `data-part` 和公開變數，避免依賴內部 DOM 層級。頁面區域使用 `region-header/region-leading/region-main/region-trailing/region-footer`；帳戶公開 `account/account-header/identity/code/next-code/progress` 等部件。保持內容可讀、焦點可見，並尊重 `prefers-reduced-motion`。

基礎工作區使用 `:where()` 降低上下文選擇器的權重。主題中的單個 `[data-part="account"]` 可以覆蓋預設佈局、間距和字型，無需依賴 `.fluent-app` 或疊加 `!important`。懸停、焦點等狀態仍遵循正常 CSS 優先順序；需要改變這些狀態時，使用對應的 `:hover`、`:focus-visible` 等選擇器。帳戶標題和名稱應保留 `min-width: 0` 及省略規則，避免長帳戶名撐開窄屏佈局。

| 用途 | 主要變數                                                           |
| ---- | ------------------------------------------------------------------ |
| 配色 | `--2fa-background/surface/text/muted/accent/border/success/danger` |
| 字型 | `--2fa-font`、`--2fa-code-font`、`--2fa-font-size`                 |
| 布局 | `--2fa-page-width/sidebar-width/gap/card-padding/icon-size`        |
| 效果 | `--2fa-radius/shadow/background-image/opacity/blur/motion`         |

斜槓表示同字首的多個獨立變數，例如 `--2fa-background` 和 `--2fa-surface`。淺深色仍由根節點的 `data-theme="light|dark"` 表示。樣式順序為基礎結構、主題預設樣式、使用者配置；已有全域性自定義程式碼後置載入，實際覆蓋遵循 CSS 級聯規則。

## v1 資源與容量

| 專案               | 上限                                    |
| ------------------ | --------------------------------------- |
| 主題 ZIP           | 12MiB                                   |
| 規範化主題         | 10MiB、64 檔案                          |
| 單份 CSS／主題描述 | 256KiB／64KiB                           |
| 非內建已安裝主題   | 20 個（同格式、同 id 的更新不另佔名額） |
| 實例素材庫         | 按內容去重後 50MiB，暫存素材也計入      |

已釋出外觀中的圖片、字型和樣式在登入前可以訪問。未釋出素材需要登入，不能作為公開圖床使用。

v2 使用獨立檔案型別和容量校驗，允許完整構建最多 256 個檔案；詳細限制見 [v2 包格式](THEME_APP_SDK.md#包格式与构建)。兩種格式共用非內建主題名額和實例素材庫額度。已釋出 v2 包中的 JavaScript 等檔案也屬於公開資源，主題包中不得放置私有金鑰或登入憑據。

## 部署與開發約定

主題權威資料儲存在現有 `SECRETS_STORE` 名稱空間的獨立 `appearance:v1` 物件中，不與金鑰操作共用實例。KV 只是主題資源映象，不能替代主題庫和外觀配置備份。不需要增加 R2、獨立 Worker 或新的儲存繫結。

缺少 DO 繫結時只能預覽內建主題，不能向伺服器安裝或應用主題。刪除 DO 類或遷移至新的 Worker 後需要重新安裝主題。參見 [部署指南](DEPLOYMENT.md)。

開發和部署使用 `npm run dev`、`npm run deploy`、`npm run build`，以生成一致的構建身份。頁面、懶載入模組和離線快照按構建身份隔離。舊標籤頁缺少匹配版本的模組時會要求先儲存編輯，再重新整理；不會執行另一構建的模組。詳細約定見 [開發文件](DEVELOPMENT.md)。
