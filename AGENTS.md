# srt-studio 專案規則

此為獨立的 GitHub Pages 純靜態 Web App「字幕時間軸校準與清理器（SRT Studio）」。先讀相鄰的 `../webapp-kit/AGENTS.md` 及其共用章節，或備援快照 [WEBAPP-RULES.md](docs/WEBAPP-RULES.md)。本專案使用繁體中文溝通。

## 專案定位與邊界
- 屬通用型（C 類，無硬地區限定）純本機字幕工具，支援 `.srt`、`.vtt` 讀取、時間軸整體平移、兩點線性拉伸／FPS 換算、雙語字幕合併、標籤清理、全半形／離線繁簡轉換與 SRT/VTT/TXT 匯出。
- **零上傳隱私底線**：字幕檔案與文字一律只留瀏覽器記憶體，絕不上傳、不寫入 `localStorage` 或網址參數。僅保存非敏感介面偏好（`srt-studio.prefs.v1`、`srt-studio.language`）。
- **R053 分享歸類**：純個人本機工具（無可分享私人字幕結果），分享按鈕置於 **「？」說明頁頂端**，不增加主頁按鈕。
- **R042 / 許願箱**：頂部純文字不可點擊 `v001 · Beta by TaiOne`；「？」說明頁底部保留 `https://peterkuo.github.io/webApps/feedback/?app=srt-studio&v=v001&lang=...` 與 `https://peterkuo.github.io/webApps/` 兩條原生連結，離線單檔保留並由 `tools/verify.mjs` 精確前綴白名單放行。
- **Beta v001 語系範圍**：工作台操作介面提供完整繁中（`zh-TW`）與英文（`en`），其餘 16 語安全回退至英文；說明、安裝、分享、作者聲明、許願箱與 `tools/directory-names.json` 維持全 18 語齊備。
- **離線與快取**：`zh-conv.js` 與 `srt-core.js` 為零外部依賴純本機模組，列入 `sw.js` 預快取並由 `tools/offline.mjs` 內嵌進 `offline.html`。

## 開發與驗收指令
- 準備預覽與離線單檔：`node tools/prepare-preview.mjs`
- 專案測試：`node --test tools/verify.mjs`
- 本機預覽：`node tools/preview.mjs`
- 跨專案靜態檢查與煙霧測試（於 `webapp-kit` 執行）：`node tools/stability-lint.mjs srt-studio`、`node tools/stability-smoke.mjs srt-studio`
- **GH 單線解耦**：首發建倉、推送與投遞 `directory-queue` 統一由常駐窗口「GH 發布員」接手，個別開發對話禁止自行 `gh repo create` 或等待 `gh-throttle.mjs`。
