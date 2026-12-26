'use strict';

const el = id => document.getElementById(id);
const LANG_KEY = 'srt-studio.language';
const PREF_KEY = 'srt-studio.prefs.v1';
const SCHEMA_VERSION = 1;
const PREVIEW_CAP = 180;

// In-memory subtitle state (never persisted to browser storage or uploaded).
let primaryCues = [];
let secondaryCues = [];
let primaryFileName = '';
let primaryEncoding = '';
let secondaryFileName = '';
let lastResult = null;
let undoSnapshot = null;
let showAllRows = false;
let viewMode = 'all'; // 'all' | 'changed' | 'raw'
let activeTab = 'shift';
let toastTimer = 0;

// Used by site.js canApplyUpdate() to avoid reloading while a user has work open.
function hasActiveWork() {
  return primaryCues.length > 0 || secondaryCues.length > 0;
}

const DEFAULT_PREFS = Object.freeze({
  schemaVersion: SCHEMA_VERSION,
  offsetMs: 0,
  stretchEnabled: false,
  stretchScale: 1,
  pointAOrig: '',
  pointATarget: '',
  pointBOrig: '',
  pointBTarget: '',
  toleranceMs: 1200,
  mergeSwap: false,
  mergeKeep: true,
  stripTags: false,
  stripSdh: false,
  stripSpeakers: false,
  dropEmpty: true,
  zhMode: 'none',
  widthMode: 'none',
  outputFormat: 'srt',
  txtTimestamps: false
});

function loadPrefs() {
  try {
    const raw = localStorage.getItem(PREF_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || parsed.schemaVersion !== SCHEMA_VERSION) {
      return { ...DEFAULT_PREFS };
    }
    return {
      ...DEFAULT_PREFS,
      offsetMs: 0,
      stretchEnabled: false,
      stretchScale: 1,
      pointAOrig: '',
      pointATarget: '',
      pointBOrig: '',
      pointBTarget: '',
      toleranceMs: Number.isFinite(Number(parsed.toleranceMs)) ? Math.max(0, Math.min(10000, Number(parsed.toleranceMs))) : 1200,
      mergeSwap: Boolean(parsed.mergeSwap),
      mergeKeep: parsed.mergeKeep !== false,
      stripTags: Boolean(parsed.stripTags),
      stripSdh: Boolean(parsed.stripSdh),
      stripSpeakers: Boolean(parsed.stripSpeakers),
      dropEmpty: parsed.dropEmpty !== false,
      zhMode: ['none', 's2t', 't2s'].includes(parsed.zhMode) ? parsed.zhMode : 'none',
      widthMode: ['none', 'half', 'full'].includes(parsed.widthMode) ? parsed.widthMode : 'none',
      outputFormat: ['srt', 'vtt', 'txt'].includes(parsed.outputFormat) ? parsed.outputFormat : 'srt',
      txtTimestamps: Boolean(parsed.txtTimestamps)
    };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

let prefs = loadPrefs();

function savePrefs() {
  try {
    const payload = {
      schemaVersion: SCHEMA_VERSION,
      toleranceMs: prefs.toleranceMs,
      mergeSwap: prefs.mergeSwap,
      mergeKeep: prefs.mergeKeep,
      stripTags: prefs.stripTags,
      stripSdh: prefs.stripSdh,
      stripSpeakers: prefs.stripSpeakers,
      dropEmpty: prefs.dropEmpty,
      zhMode: prefs.zhMode,
      widthMode: prefs.widthMode,
      outputFormat: prefs.outputFormat,
      txtTimestamps: prefs.txtTimestamps
    };
    localStorage.setItem(PREF_KEY, JSON.stringify(payload));
  } catch {
    // Private browsing or quota limits must never break the workbench.
  }
}

// Language setup (18 locales in messages; Beta workbench text falls back cleanly to en).
const language = el('language');
const dialog = document.querySelector('dialog');
const toast = el('toast');
let choice = matchLanguage(new URLSearchParams(location.search).get('lang'));
try { choice ||= matchLanguage(localStorage.getItem(LANG_KEY)); } catch {}

function currentLang() {
  return choice || detectLanguage(navigator.languages, navigator.language);
}
function ui(key) {
  const code = currentLang();
  const dict = uiStrings[code] || uiStrings.en;
  return dict[key] ?? uiStrings.en[key] ?? key;
}

el('version').textContent = RELEASE + ' · ' + ui('betaBadge');
language.add(new Option('', 'auto'));
for (const [code, text] of Object.entries(messages)) {
  language.add(new Option(text.name, code));
}

function showToast(message, options = {}) {
  if (!toast) return;
  const durationMs = options.durationMs ?? (options.actionLabel ? 4200 : 1800);
  clearTimeout(toastTimer);
  toast.textContent = '';
  const msgSpan = document.createElement('span');
  msgSpan.textContent = String(message ?? '');
  toast.appendChild(msgSpan);

  if (options.actionLabel && typeof options.onAction === 'function') {
    toast.classList.add('has-action');
    const actionBtn = document.createElement('button');
    actionBtn.type = 'button';
    actionBtn.className = 'toast-action';
    actionBtn.textContent = options.actionLabel;
    actionBtn.onclick = () => {
      hideToast();
      options.onAction();
    };
    toast.appendChild(actionBtn);
  } else {
    toast.classList.remove('has-action');
  }

  if (typeof toast.showPopover === 'function') {
    try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
    try { toast.showPopover(); } catch {}
  }
  toast.classList.add('show');
  toastTimer = setTimeout(hideToast, durationMs);
}

function hideToast() {
  clearTimeout(toastTimer);
  if (!toast) return;
  toast.classList.remove('show', 'has-action');
  if (typeof toast.hidePopover === 'function') {
    try { if (toast.matches(':popover-open')) toast.hidePopover(); } catch {}
  }
}

function translate() {
  const code = currentLang();
  const t = messages[code];
  document.documentElement.lang = code;
  document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
  document.title = t.appTitle || 'SRT Studio';
  el('appTitle').textContent = t.appTitle || 'SRT Studio';
  el('version').textContent = RELEASE + ' · ' + ui('betaBadge');

  language.options[0].textContent = t.auto;
  language.value = choice || 'auto';
  for (const id of ['language', 'help', 'close']) el(id).setAttribute('aria-label', t[id]);
  for (const node of document.querySelectorAll('[data-text]')) {
    node.textContent = t[node.dataset.text];
  }
  for (const node of document.querySelectorAll('[data-ui]')) {
    node.textContent = ui(node.dataset.ui);
  }
  for (const node of document.querySelectorAll('[data-ui-html]')) {
    node.innerHTML = ui(node.dataset.uiHtml);
  }
  for (const node of document.querySelectorAll('[data-ui-placeholder]')) {
    node.setAttribute('placeholder', ui(node.dataset.uiPlaceholder));
  }
  const other = el('otherApps');
  if (other) other.setAttribute('aria-label', t.otherAppsLabel || t.otherApps);
  const fb = el('feedback');
  if (fb) {
    const params = new URLSearchParams({ app: 'srt-studio', v: RELEASE, lang: code });
    fb.setAttribute('href', 'https://peterkuo.github.io/webApps/feedback/?' + params.toString());
  }
  updateSourceHeader();
  updateMergeStatus();
}

language.onchange = () => {
  choice = matchLanguage(language.value);
  try {
    if (choice) localStorage.setItem(LANG_KEY, choice);
    else localStorage.removeItem(LANG_KEY);
  } catch {}
  if (location.protocol !== 'file:') {
    const url = new URL(location.href);
    url.searchParams.delete('lang');
    history.replaceState(null, '', url);
  }
  translate();
  renderAll();
};
window.addEventListener('languagechange', () => {
  if (!choice) {
    translate();
    renderAll();
  }
});

// Global error escape hatch (prevents silent white screen).
window.addEventListener('error', () => {
  const banner = el('errorBanner');
  if (banner) banner.hidden = false;
});
window.addEventListener('unhandledrejection', () => {
  const banner = el('errorBanner');
  if (banner) banner.hidden = false;
});
el('errorResetBtn').onclick = () => {
  try {
    localStorage.removeItem(PREF_KEY);
    localStorage.removeItem(LANG_KEY);
  } catch {}
  prefs = { ...DEFAULT_PREFS };
  syncControlsFromPrefs();
  el('errorBanner').hidden = true;
  renderAll();
  showToast(ui('resetDone'));
};

// Help dialog + '?' keyboard shortcut + Share (R053 inside Help top)
el('help').onclick = () => dialog.showModal();
document.addEventListener('keydown', e => {
  if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey) {
    const tag = document.activeElement?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (!dialog.open) {
      e.preventDefault();
      dialog.showModal();
    }
  }
});

el('shareApp').onclick = async () => {
  const code = currentLang();
  const t = messages[code];
  const url = 'https://peterkuo.github.io/srt-studio/' + (code !== 'en' ? '?lang=' + encodeURIComponent(code) : '');
  const shareData = {
    title: t.appTitle || 'SRT Studio',
    text: (t.appTitle || 'SRT Studio') + ' — ' + (t.shareDesc || ''),
    url
  };
  if (navigator.share) {
    try {
      await navigator.share(shareData);
      return;
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
  }
  const copyText = shareData.text + '\n' + shareData.url;
  try {
    await navigator.clipboard.writeText(copyText);
    showToast(t.shareCopied || 'Link copied');
  } catch {
    showToast(ui('copyFailed'));
  }
};

// Undo snapshot helpers
function pushUndo() {
  undoSnapshot = {
    primaryCues: primaryCues.map(c => ({ ...c })),
    secondaryCues: secondaryCues.map(c => ({ ...c })),
    primaryFileName,
    primaryEncoding,
    secondaryFileName,
    prefs: { ...prefs }
  };
  el('undoBtn').disabled = false;
}

function restoreUndo() {
  if (!undoSnapshot) return;
  const snap = undoSnapshot;
  undoSnapshot = null;
  primaryCues = snap.primaryCues;
  secondaryCues = snap.secondaryCues;
  primaryFileName = snap.primaryFileName;
  primaryEncoding = snap.primaryEncoding;
  secondaryFileName = snap.secondaryFileName;
  prefs = snap.prefs;
  el('undoBtn').disabled = true;
  syncControlsFromPrefs();
  updateSourceHeader();
  updateMergeStatus();
  renderAll();
  showToast(ui('undoDone'));
}

el('undoBtn').onclick = restoreUndo;

// Tabs
const TAB_MAP = [
  { btn: 'tabShift', panel: 'panelShift', key: 'shift' },
  { btn: 'tabMerge', panel: 'panelMerge', key: 'merge' },
  { btn: 'tabClean', panel: 'panelClean', key: 'clean' },
  { btn: 'tabExport', panel: 'panelExport', key: 'export' }
];
function setActiveTab(key) {
  activeTab = key;
  for (const item of TAB_MAP) {
    const active = item.key === key;
    const b = el(item.btn);
    b.classList.toggle('active', active);
    b.setAttribute('aria-selected', String(active));
    el(item.panel).hidden = !active;
  }
}
for (const item of TAB_MAP) {
  el(item.btn).onclick = () => setActiveTab(item.key);
}

// Control sync
function syncControlsFromPrefs() {
  el('offsetInput').value = String(prefs.offsetMs);
  el('stretchToggle').checked = prefs.stretchEnabled;
  el('pointAOrig').value = prefs.pointAOrig;
  el('pointATarget').value = prefs.pointATarget;
  el('pointBOrig').value = prefs.pointBOrig;
  el('pointBTarget').value = prefs.pointBTarget;
  el('mergeToleranceInput').value = String(prefs.toleranceMs);
  el('mergeSwapChk').checked = prefs.mergeSwap;
  el('mergeKeepChk').checked = prefs.mergeKeep;
  el('cleanTagsChk').checked = prefs.stripTags;
  el('cleanSdhChk').checked = prefs.stripSdh;
  el('cleanSpeakersChk').checked = prefs.stripSpeakers;
  el('cleanDropEmptyChk').checked = prefs.dropEmpty;
  el('zhModeSelect').value = prefs.zhMode;
  el('widthModeSelect').value = prefs.widthMode;
  el('txtTimestampsChk').checked = prefs.txtTimestamps;
  updateFormatButtons();
  updateOffsetReadout();
}

function updateOffsetReadout() {
  const ms = Number(prefs.offsetMs) || 0;
  const sign = ms >= 0 ? '+' : '−';
  el('offsetSecReadout').textContent = sign + (Math.abs(ms) / 1000).toFixed(3) + 's';
}

function updateFormatButtons() {
  const fmtMap = { srt: 'fmtSrtBtn', vtt: 'fmtVttBtn', txt: 'fmtTxtBtn' };
  for (const [k, id] of Object.entries(fmtMap)) {
    const active = prefs.outputFormat === k;
    el(id).classList.toggle('active', active);
    el(id).setAttribute('aria-pressed', String(active));
  }
  el('txtTimeRow').hidden = prefs.outputFormat !== 'txt';
}

function updateSourceHeader() {
  const bar = el('dropZone');
  if (primaryCues.length) {
    bar.classList.add('loaded');
    el('fileNameLabel').textContent = primaryFileName || 'subtitle.srt';
    const parts = [primaryCues.length + ' ' + ui('statCues').toLowerCase()];
    if (primaryEncoding && primaryEncoding !== 'utf-8') {
      parts.push(ui('encodingFallback') + ' ' + primaryEncoding);
    }
    el('fileMetaLabel').textContent = parts.join(' · ');
  } else {
    bar.classList.remove('loaded');
    el('fileNameLabel').textContent = ui('dropTitle');
    el('fileMetaLabel').textContent = ui('dropHint');
  }
}

function updateMergeStatus() {
  const statusEl = el('mergeStatus');
  const clearBtn = el('mergeClearBtn');
  if (!secondaryCues.length) {
    statusEl.textContent = ui('mergeEmpty');
    clearBtn.hidden = true;
    return;
  }
  clearBtn.hidden = false;
  const ms = lastResult?.stats?.merge;
  if (ms) {
    statusEl.textContent = `${secondaryFileName || 'track-2'} · ${secondaryCues.length} (${ms.matchedCount} matched, ${ms.unmatchedSecondaryCount} extra)`;
  } else {
    statusEl.textContent = `${secondaryFileName || 'track-2'} · ${secondaryCues.length}`;
  }
}

function loadPrimaryFromText(text, fileName, encoding = 'utf-8') {
  const parsed = SrtCore.parseSubtitles(text);
  if (!parsed.cues.length) {
    showToast(ui('noValidCues'));
    return false;
  }
  pushUndo();
  primaryCues = parsed.cues;
  primaryFileName = fileName || ('subtitle.' + parsed.format);
  primaryEncoding = encoding;
  showAllRows = false;
  updateSourceHeader();
  renderAll();
  return true;
}

function loadSecondaryFromText(text, fileName) {
  const parsed = SrtCore.parseSubtitles(text);
  if (!parsed.cues.length) {
    showToast(ui('noValidCues'));
    return false;
  }
  pushUndo();
  secondaryCues = parsed.cues;
  secondaryFileName = fileName || ('track-2.' + parsed.format);
  updateMergeStatus();
  renderAll();
  return true;
}

async function readSubtitleFile(file) {
  const buf = await file.arrayBuffer();
  return SrtCore.decodeBytes(new Uint8Array(buf));
}

// File pick & drag-drop
el('pickFileBtn').onclick = () => el('fileInput').click();
el('fileInput').onchange = async e => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  try {
    const { text, encoding } = await readSubtitleFile(file);
    if (loadPrimaryFromText(text, file.name, encoding)) {
      showToast(ui('fileLoaded') + ': ' + file.name);
    }
  } catch {
    showToast(ui('noValidCues'));
  }
};

const dropZone = el('dropZone');
dropZone.addEventListener('dragover', e => {
  e.preventDefault();
  dropZone.classList.add('drag-over');
});
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));
dropZone.addEventListener('drop', async e => {
  e.preventDefault();
  dropZone.classList.remove('drag-over');
  const file = e.dataTransfer?.files?.[0];
  if (!file) return;
  try {
    const { text, encoding } = await readSubtitleFile(file);
    if (loadPrimaryFromText(text, file.name, encoding)) {
      showToast(ui('fileLoaded') + ': ' + file.name);
    }
  } catch {
    showToast(ui('noValidCues'));
  }
});

// Paste drawer
el('pasteToggleBtn').onclick = () => {
  const panel = el('pastePanel');
  panel.hidden = !panel.hidden;
  if (!panel.hidden) el('pasteArea').focus();
};
el('cancelPasteBtn').onclick = () => { el('pastePanel').hidden = true; };
el('applyPasteBtn').onclick = () => {
  const raw = el('pasteArea').value;
  if (loadPrimaryFromText(raw, 'pasted.srt', 'utf-8')) {
    el('pastePanel').hidden = true;
    showToast(ui('fileLoaded'));
  }
};

// Sample loader
el('sampleBtn').onclick = () => {
  const sample = SrtCore.getSampleSubtitles();
  if (loadPrimaryFromText(sample.primary, 'sample-night-express.srt', 'utf-8')) {
    showToast(ui('sampleLoaded'));
  }
};

// Shift controls
function setOffset(ms) {
  prefs.offsetMs = Number.isFinite(Number(ms)) ? Math.round(Number(ms)) : 0;
  el('offsetInput').value = String(prefs.offsetMs);
  updateOffsetReadout();
  renderAll();
}
el('offsetInput').oninput = e => {
  prefs.offsetMs = Number(e.target.value) || 0;
  updateOffsetReadout();
  renderAll();
};
el('offsetZeroBtn').onclick = () => { pushUndo(); setOffset(0); };
const nudges = [
  ['nudgeM1000', -1000], ['nudgeM500', -500], ['nudgeM100', -100],
  ['nudgeP100', 100], ['nudgeP500', 500], ['nudgeP1000', 1000]
];
for (const [id, delta] of nudges) {
  el(id).onclick = () => setOffset((Number(prefs.offsetMs) || 0) + delta);
}

// Stretch controls
el('stretchToggle').onchange = e => {
  prefs.stretchEnabled = e.target.checked;
  renderAll();
};
for (const id of ['pointAOrig', 'pointATarget', 'pointBOrig', 'pointBTarget']) {
  el(id).oninput = e => {
    prefs[id] = e.target.value;
    if (SrtCore.parseTimestamp(prefs.pointAOrig) !== null &&
        SrtCore.parseTimestamp(prefs.pointATarget) !== null &&
        SrtCore.parseTimestamp(prefs.pointBOrig) !== null &&
        SrtCore.parseTimestamp(prefs.pointBTarget) !== null) {
      prefs.stretchEnabled = true;
      el('stretchToggle').checked = true;
    }
    renderAll();
  };
}
el('pickCueABtn').onclick = () => {
  if (!primaryCues.length) { showToast(ui('emptyPreview')); return; }
  const ts = SrtCore.formatTimestamp(primaryCues[0].start, 'srt');
  prefs.pointAOrig = ts;
  if (!prefs.pointATarget) prefs.pointATarget = ts;
  el('pointAOrig').value = prefs.pointAOrig;
  el('pointATarget').value = prefs.pointATarget;
  renderAll();
};
el('pickCueBBtn').onclick = () => {
  if (!primaryCues.length) { showToast(ui('emptyPreview')); return; }
  const ts = SrtCore.formatTimestamp(primaryCues[primaryCues.length - 1].start, 'srt');
  prefs.pointBOrig = ts;
  if (!prefs.pointBTarget) prefs.pointBTarget = ts;
  el('pointBOrig').value = prefs.pointBOrig;
  el('pointBTarget').value = prefs.pointBTarget;
  renderAll();
};

const fpsBtnMap = [
  ['fps23976To25', 23.976 / 25],
  ['fps25To23976', 25 / 23.976],
  ['fps23976To24', 23.976 / 24],
  ['fps24To23976', 24 / 23.976],
  ['fps24To25', 24 / 25],
  ['fps25To24', 25 / 24]
];
for (const [id, ratio] of fpsBtnMap) {
  el(id).onclick = () => {
    pushUndo();
    prefs.stretchEnabled = true;
    prefs.stretchScale = ratio;
    prefs.pointAOrig = '';
    prefs.pointATarget = '';
    prefs.pointBOrig = '';
    prefs.pointBTarget = '';
    syncControlsFromPrefs();
    renderAll();
  };
}

// Merge controls
el('mergePickBtn').onclick = () => el('mergeFileInput').click();
el('mergeFileInput').onchange = async e => {
  const file = e.target.files?.[0];
  e.target.value = '';
  if (!file) return;
  try {
    const { text } = await readSubtitleFile(file);
    if (loadSecondaryFromText(text, file.name)) {
      showToast(ui('fileLoaded') + ': ' + file.name);
    }
  } catch {
    showToast(ui('noValidCues'));
  }
};
el('mergeSampleBtn').onclick = () => {
  const sample = SrtCore.getSampleSubtitles();
  if (!primaryCues.length) {
    primaryCues = SrtCore.parseSubtitles(sample.primary).cues;
    primaryFileName = 'sample-night-express.srt';
    primaryEncoding = 'utf-8';
  }
  loadSecondaryFromText(sample.secondary, 'sample-zh.vtt');
  updateSourceHeader();
  showToast(ui('samplePairLoaded'));
};
el('mergeClearBtn').onclick = () => {
  pushUndo();
  secondaryCues = [];
  secondaryFileName = '';
  updateMergeStatus();
  renderAll();
};
el('mergeToleranceInput').oninput = e => {
  prefs.toleranceMs = Math.max(0, Math.min(10000, Number(e.target.value) || 0));
  savePrefs();
  renderAll();
};
el('mergeSwapChk').onchange = e => {
  prefs.mergeSwap = e.target.checked;
  savePrefs();
  renderAll();
};
el('mergeKeepChk').onchange = e => {
  prefs.mergeKeep = e.target.checked;
  savePrefs();
  renderAll();
};
el('mergePasteBtn').onclick = () => {
  const raw = el('mergePasteArea').value;
  if (loadSecondaryFromText(raw, 'track-2.srt')) {
    el('mergePasteArea').value = '';
    showToast(ui('fileLoaded'));
  }
};

// Clean controls
el('cleanTagsChk').onchange = e => { prefs.stripTags = e.target.checked; savePrefs(); renderAll(); };
el('cleanSdhChk').onchange = e => { prefs.stripSdh = e.target.checked; savePrefs(); renderAll(); };
el('cleanSpeakersChk').onchange = e => { prefs.stripSpeakers = e.target.checked; savePrefs(); renderAll(); };
el('cleanDropEmptyChk').onchange = e => { prefs.dropEmpty = e.target.checked; savePrefs(); renderAll(); };
el('zhModeSelect').onchange = e => { prefs.zhMode = e.target.value; savePrefs(); renderAll(); };
el('widthModeSelect').onchange = e => { prefs.widthMode = e.target.value; savePrefs(); renderAll(); };

// Export format controls
for (const [id, fmt] of [['fmtSrtBtn', 'srt'], ['fmtVttBtn', 'vtt'], ['fmtTxtBtn', 'txt']]) {
  el(id).onclick = () => {
    prefs.outputFormat = fmt;
    savePrefs();
    updateFormatButtons();
    renderAll();
  };
}
el('txtTimestampsChk').onchange = e => {
  prefs.txtTimestamps = e.target.checked;
  savePrefs();
  renderAll();
};

// Destructive actions with Undo toast (R099)
el('resetEditsBtn').onclick = () => {
  pushUndo();
  prefs = { ...DEFAULT_PREFS };
  savePrefs();
  syncControlsFromPrefs();
  renderAll();
  showToast(ui('resetDone'), { actionLabel: ui('undoAction'), onAction: restoreUndo });
};
el('clearAllBtn').onclick = () => {
  if (!primaryCues.length && !secondaryCues.length) return;
  pushUndo();
  primaryCues = [];
  secondaryCues = [];
  primaryFileName = '';
  primaryEncoding = '';
  secondaryFileName = '';
  updateSourceHeader();
  updateMergeStatus();
  renderAll();
  showToast(ui('clearedDone'), { actionLabel: ui('undoAction'), onAction: restoreUndo });
};

// Preview mode toggles
const VIEW_MAP = [['viewAllBtn', 'all'], ['viewChangedBtn', 'changed'], ['viewRawBtn', 'raw']];
function setViewMode(mode) {
  viewMode = mode;
  for (const [id, key] of VIEW_MAP) {
    const active = key === mode;
    el(id).classList.toggle('active', active);
    el(id).setAttribute('aria-pressed', String(active));
  }
  renderPreview();
}
for (const [id, key] of VIEW_MAP) {
  el(id).onclick = () => setViewMode(key);
}
el('showAllRowsBtn').onclick = () => {
  showAllRows = true;
  renderPreview();
};

// Download & Copy
function buildOutputName() {
  const base = (primaryFileName || 'subtitle').replace(/\.(srt|vtt|txt)$/i, '');
  return base + '.fixed.' + prefs.outputFormat;
}
function getFormattedOutput() {
  if (!lastResult || !lastResult.cues.length) return '';
  return SrtCore.formatOutput(lastResult.cues, prefs.outputFormat, { txtTimestamps: prefs.txtTimestamps });
}

el('downloadBtn').onclick = () => {
  const output = getFormattedOutput();
  if (!output) {
    showToast(ui('emptyPreview'));
    return;
  }
  const mime = prefs.outputFormat === 'vtt' ? 'text/vtt;charset=utf-8' : 'text/plain;charset=utf-8';
  const blob = new Blob([output], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const fileName = buildOutputName();
  a.setAttribute('href', url);
  a.setAttribute('download', fileName);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast(ui('downloadedToast') + ': ' + fileName);
};

el('copyBtn').onclick = async () => {
  const output = getFormattedOutput();
  if (!output) {
    showToast(ui('emptyPreview'));
    return;
  }
  try {
    await navigator.clipboard.writeText(output);
    showToast(ui('copiedToast'));
  } catch {
    showToast(ui('copyFailed'));
  }
};

// Compute & render
function computeStretchOption() {
  if (!prefs.stretchEnabled) return null;
  const aO = SrtCore.parseTimestamp(prefs.pointAOrig);
  const aT = SrtCore.parseTimestamp(prefs.pointATarget);
  const bO = SrtCore.parseTimestamp(prefs.pointBOrig);
  const bT = SrtCore.parseTimestamp(prefs.pointBTarget);
  if (aO !== null && aT !== null && bO !== null && bT !== null && aO !== bO && aT !== bT) {
    return { enabled: true, aOrig: aO, aTarget: aT, bOrig: bO, bTarget: bT };
  }
  if (Number.isFinite(prefs.stretchScale) && prefs.stretchScale > 0 && prefs.stretchScale !== 1) {
    return { enabled: true, scale: prefs.stretchScale };
  }
  return null;
}

function renderAll() {
  const stretch = computeStretchOption();
  lastResult = SrtCore.processSubtitles(primaryCues, secondaryCues, {
    offsetMs: prefs.offsetMs,
    stretch,
    mergeEnabled: secondaryCues.length > 0,
    toleranceMs: prefs.toleranceMs,
    swapOrder: prefs.mergeSwap,
    keepUnmatched: prefs.mergeKeep,
    stripTags: prefs.stripTags,
    stripSdh: prefs.stripSdh,
    stripSpeakers: prefs.stripSpeakers,
    dropEmpty: prefs.dropEmpty,
    zhMode: prefs.zhMode,
    widthMode: prefs.widthMode
  });

  const scale = lastResult.transform.scale || 1;
  el('stretchRateLabel').textContent = scale.toFixed(6) + '×';

  const st = lastResult.stats;
  el('statCuesVal').textContent = String(st.totalOutput);
  el('statDurVal').textContent = SrtCore.formatTimestamp(st.durationMs, 'vtt').slice(0, 8);
  el('statChgVal').textContent = String(new Set(lastResult.cues.filter(c => c.changed).map(c => c.index)).size);

  const extraWrap = el('statExtraWrap');
  extraWrap.textContent = '';
  const extras = [];
  if (st.clampedCount > 0) extras.push(`${ui('statClamped')} ${st.clampedCount}`);
  if (st.droppedEmptyCount > 0) extras.push(`${ui('statDropped')} ${st.droppedEmptyCount}`);
  if (st.overlapCount > 0) extras.push(`${ui('statOverlap')} ${st.overlapCount}`);
  if (extras.length) {
    extraWrap.hidden = false;
    for (const label of extras) {
      const span = document.createElement('span');
      span.className = 'badge-warn';
      span.textContent = label;
      extraWrap.appendChild(span);
    }
  } else {
    extraWrap.hidden = true;
  }

  const hasData = lastResult.cues.length > 0;
  el('downloadBtn').disabled = !hasData;
  el('copyBtn').disabled = !hasData;

  updateMergeStatus();
  renderPreview();
}

function renderPreview() {
  const emptyEl = el('previewEmpty');
  const listEl = el('cueList');
  const rawEl = el('rawOutputArea');
  const moreBtn = el('showAllRowsBtn');

  if (!lastResult || !primaryCues.length) {
    emptyEl.hidden = false;
    emptyEl.textContent = ui('emptyPreview');
    listEl.hidden = true;
    rawEl.hidden = true;
    moreBtn.hidden = true;
    return;
  }

  if (viewMode === 'raw') {
    emptyEl.hidden = true;
    listEl.hidden = true;
    moreBtn.hidden = true;
    rawEl.hidden = false;
    rawEl.value = getFormattedOutput();
    return;
  }

  rawEl.hidden = true;
  const rows = viewMode === 'changed' ? lastResult.cues.filter(c => c.changed) : lastResult.cues;
  if (!rows.length) {
    emptyEl.hidden = false;
    emptyEl.textContent = ui('noChanged');
    listEl.hidden = true;
    moreBtn.hidden = true;
    return;
  }

  emptyEl.hidden = true;
  listEl.hidden = false;
  const limit = showAllRows ? rows.length : Math.min(rows.length, PREVIEW_CAP);
  const frag = document.createDocumentFragment();
  const fmt = prefs.outputFormat === 'vtt' ? 'vtt' : 'srt';

  for (let i = 0; i < limit; i++) {
    const c = rows[i];
    const li = document.createElement('li');
    li.className = 'cue-row' + (c.changed ? ' is-changed' : '');

    const num = document.createElement('div');
    num.className = 'cue-num';
    num.textContent = String(c.index);

    const main = document.createElement('div');
    main.className = 'cue-main';

    const times = document.createElement('div');
    times.className = 'cue-times';
    times.setAttribute('dir', 'ltr');
    const curTime = document.createElement('span');
    curTime.textContent = SrtCore.formatTimestamp(c.start, fmt) + ' --> ' + SrtCore.formatTimestamp(c.end, fmt);
    times.appendChild(curTime);

    if (c.start !== c.origStart || c.end !== c.origEnd) {
      const oldTime = document.createElement('span');
      oldTime.className = 'cue-time-old';
      oldTime.textContent = SrtCore.formatTimestamp(c.origStart, fmt);
      times.appendChild(oldTime);
    }
    if (c.clamped) {
      const tag = document.createElement('span');
      tag.className = 'cue-tag';
      tag.textContent = ui('statClamped');
      times.appendChild(tag);
    }
    if (c.merged) {
      const tag = document.createElement('span');
      tag.className = 'cue-tag tag-merged';
      tag.textContent = '+2';
      times.appendChild(tag);
    }

    const txt = document.createElement('div');
    txt.className = 'cue-text';
    txt.textContent = c.text;
    main.appendChild(times);
    main.appendChild(txt);

    if (c.text !== SrtCore.normalizeNewlines(c.origText).trim() && !c.merged) {
      const oldTxt = document.createElement('div');
      oldTxt.className = 'cue-text-old';
      oldTxt.textContent = SrtCore.normalizeNewlines(c.origText).trim();
      main.appendChild(oldTxt);
    }

    li.appendChild(num);
    li.appendChild(main);
    frag.appendChild(li);
  }

  listEl.textContent = '';
  listEl.appendChild(frag);
  if (rows.length > limit) {
    moreBtn.hidden = false;
    moreBtn.textContent = `${ui('showAllRows')} (${rows.length})`;
  } else {
    moreBtn.hidden = true;
  }
}

// Initialize
syncControlsFromPrefs();
translate();
renderAll();
