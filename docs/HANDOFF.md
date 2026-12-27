# srt-studio 專案交接

## 狀態總覽
- **當前狀態**：**已完成本機交付與驗收（`v001 · Beta`），待 GH 發布員統一建倉發布。**
- **專案路徑**：`C:\projects\webApp\srt-studio`（獨立 Git 儲存庫，`main` 分支，尚無遠端 `origin`）。
- **產品分類**：通用型純本機工具（無硬地區限定，免設 `data-region`）。
- **目標正式網址（待建倉）**：`https://peterkuo.github.io/srt-studio/`
- **GitHub 儲存庫規格（待建倉）**：`peterkuo/srt-studio`（公開 Repo，`main` 分支根目錄 GitHub Pages）。

## 施工前查核與適用規範
- 查核日期：2026-12-26（已唯讀查閱 `webApp/AGENTS.md`、`webapp-kit/AGENTS.md`、`publishing.md`、`docs/TASTE.md`、`design.md`、`languages.md`、`legal.md`）。
- 裝置優先：全裝置響應式（桌機雙欄工作台 ≥ 900px、手機單欄直向 ≥ 44px 觸控熱區，支援直橫向與 RTL `ar`）。
- **R053 分享歸類**：純個人本機處理工具（字幕含私人檔案內容不帶入網址），分享按鈕收於「？」說明頁頂端，維持主頁 80/20 極簡。
- **R042 與許願箱**：頂部低調純文字 `v001 · Beta by TaiOne`（`dir="ltr"`，不可點擊）；「？」底部保留 `feedback/?app=srt-studio&v=v001&lang=...` 與公開清單 `webApps/` 兩條原生連結，離線單檔保留並由 `verify.mjs` 精確白名單放行。
- **R098 / R099 / R100**：Top Layer `#toast popover="manual"`（含可點擊 Undo 復原鈕）；破壞性「重設設定／清除檔案」附 4.2 秒 Undo 復原；頂列隱藏文字型語系選單改收進「？」頂端。

## 已實作核心功能（v001 · Beta）
1. **讀檔與編碼偵測**：支援 `.srt` / `.vtt` 拖曳、選檔、貼上與一鍵載入範例；UTF-8 / UTF-16 BOM 偵測，失敗時安全嘗試 `big5` / `gbk` / `shift_jis` / `windows-1252` 解碼。
2. **時間軸整體平移與兩點線性拉伸**：±ms/s 輸入與快捷微調鈕（`±0.1s` / `±0.5s` / `±1s`）、6 組常用 FPS 比例換算、兩點基準線性拉伸，負時間自動截零並標記提示。
3. **雙語字幕自動合併**：支援第二軌上傳／貼上／範例配對，依時間戳重疊或容許誤差自動對齊，可切換上下行順序與保留未對齊列。
4. **文字清理與正規化**：一鍵移除 HTML/VTT/ASS 標籤、聽障音效提示（`[music]`、`(sighs)`、`♪`）、講者前綴、刪除空列；全形↔半形轉換；純離線繁簡中文轉換（`zh-conv.js`，含台灣影音常用詞優先規則與原子配對字表）。
5. **格式互轉與即時預覽**：支援 `SRT` ↔ `VTT` ↔ `TXT`（可選保留時間戳）；`全部` / `僅已變更` / `純文字輸出` 預覽模式（超長字幕預設顯示 180 列並可展開全部）；一鍵複製與下載（UTF-8 無 BOM）。
6. **離線與穩健性**：`sw.js` 隔離瀏覽器自動更新與主畫面手動更新快取；`offline.html` 完整單檔離線可用；`localStorage` 包裝 `try/catch` 並具 `schemaVersion: 1`；全域錯誤逃生橫幅。

## 預覽編號與公開目錄
- **版號**：`version.js` 固定為 `const RELEASE = 'v001';`，頁首顯示 `v001 · Beta by TaiOne`。
- **`tools/directory-names.json`**：已填齊全部 18 語系簡短在地名稱（英文 `SRT Studio`、繁中 `字幕校準器`、簡中 `字幕校准器` 等），通過 `validateDirectoryNames`。
- **Local 測試清單**：收尾時以 `catalog.mjs --add srt-studio` 登記；公開 `webApps` 目錄待 GH 發布員統一建倉發布與投遞 `directory-queue`。

## 驗收狀態
- **已完成（2026-12-26，全數 PASS）**：
  - `node tools/prepare-preview.mjs` → `Preview v001`
  - `node --test tools/verify.mjs` → **23/23 PASS**（0 fail, 0 skipped）
  - `node C:\projects\webApp\webapp-kit\tools\stability-lint.mjs srt-studio` → **0 error(s), 0 warn(s)**
  - `node C:\projects\webApp\webapp-kit\tools\stability-smoke.mjs srt-studio`（含 `concurrency-gate`）→ **5/5 gates PASS**
  - 深度無頭瀏覽器檢查（`zh-TW` / `de` / `ar` RTL × `1280×800` / `390×844` 零溢位、按鈕 ≥ 44px、`elementFromPoint` 零遮擋、`zh-TW` E2E 流程與 Undo Toast、`file://` 直開 `offline.html`）→ **8/8 PASS，0 page errors**
- **待辦／待實機**：
  - 待 **GH 發布員** 統一建倉 `peterkuo/srt-studio`、推送 `main`、啟用 Pages、線上驗收與投遞 `directory-queue`。
  - 待後續實機驗收：iPhone/iPad Safari 加入主畫面與獨立快取手動更新、Android Chrome 安裝與大檔（3,000+ 列）捲動體感、實機下載與斷網開啟 `offline.html`。
  - 轉正（移除 `Beta`）前須補齊其餘 16 語系工作台字串並通過 5 角色黑盒假人驗貨（Persona QA）。

## 已知限制
- 離線繁簡字典為高頻字表＋台灣常用詞（約 736 簡→繁／773 繁→簡＋160+ 詞彙），生僻字維持原字不亂改。
- 字幕僅存在記憶體中，重新整理分頁不會自動保留已上傳的字幕檔（設計上用以避免隱私資料與大檔塞爆 `localStorage`）。
- Beta 版工作台操作字串為繁中＋英文，其他語系安全回退英文（說明、分享、安裝與許願箱仍為全 18 語）。

## 指令速查
```sh
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

## GitHub 發布紀錄（GH 發布員）
- **發布時間**：2026-12-26T18:14:23.679Z
- **GitHub 儲存庫**：https://github.com/peterkuo/srt-studio（Public，分支 `main`）
- **Pages 來源**：`main` 根目錄（`/`）
- **正式網址**：https://peterkuo.github.io/srt-studio/
- **發布版號**：v001
- **公關佇列**：已透過 `publish-app.mjs srt-studio --sync --queue` 投遞至 `webApps` 待合批收錄。

## Wave 2 修繕紀錄（v002，2026-12-27）
- 補齊全域 `[hidden] { display: none !important; }` 修復 `#mergeClearBtn` `LIVE_HIDDEN_BUG`（R105 ERROR）。
- 補齊 `#toast:not(:popover-open) { display: none; }` 修復 R098/R154 `popover-overrides-hidden` ERROR。
- 將 `.link-btn`（`#offsetZeroBtn`、`#pickCueABtn`、`#pickCueBBtn`）、`.toggle-inline` 與 `.toast-action` 觸控高度由 36px 提升至 ≥ 44px。
- 驗收：`tools/prepare-preview.mjs`（v002＋`offline.html`）、`tools/verify.mjs`（23/23 PASS）、`stability-lint.mjs srt-studio`（0 error / 0 warn）、`stability-smoke.mjs srt-studio`（8/8 gates PASS）。
