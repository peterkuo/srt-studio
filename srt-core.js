'use strict';

// Pure subtitle parsing, shifting, linear stretching, bilingual merging, cleanup and export engine.
// Zero network calls, zero DOM dependencies; works in browsers and Node tests.
(function (root) {
  const ZhConv = typeof module !== 'undefined' && module.exports
    ? require('./zh-conv.js')
    : root.ZhConv;

  const HTML_ENTITIES = {
    '&amp;': '&',
    '&lt;': '<',
    '&gt;': '>',
    '&quot;': '"',
    '&#39;': "'",
    '&apos;': "'",
    '&nbsp;': ' '
  };

  const FPS_PRESETS = Object.freeze([
    { id: '23976-25', label: '23.976 → 25', ratio: 23.976 / 25 },
    { id: '25-23976', label: '25 → 23.976', ratio: 25 / 23.976 },
    { id: '23976-24', label: '23.976 → 24', ratio: 23.976 / 24 },
    { id: '24-23976', label: '24 → 23.976', ratio: 24 / 23.976 },
    { id: '24-25', label: '24 → 25', ratio: 24 / 25 },
    { id: '25-24', label: '25 → 24', ratio: 25 / 24 }
  ]);

  function normalizeNewlines(text) {
    return String(text ?? '')
      .replace(/^\uFEFF/, '')
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n');
  }

  function parseTimestamp(raw) {
    const clean = String(raw ?? '').trim();
    // Accepts HH:MM:SS,mmm / HH:MM:SS.mmm / MM:SS.mmm / H:MM:SS,mmm
    let m = /^(\d{1,3}):([0-5]?\d):([0-5]?\d)[,.](\d{1,3})$/.exec(clean);
    if (m) {
      const ms = Number(m[4].padEnd(3, '0'));
      return ((Number(m[1]) * 3600) + (Number(m[2]) * 60) + Number(m[3])) * 1000 + ms;
    }
    m = /^([0-5]?\d):([0-5]?\d)[,.](\d{1,3})$/.exec(clean);
    if (m) {
      const ms = Number(m[3].padEnd(3, '0'));
      return (Number(m[1]) * 60 + Number(m[2])) * 1000 + ms;
    }
    return null;
  }

  function formatTimestamp(ms, format = 'srt') {
    const clamped = Math.max(0, Math.round(Number.isFinite(ms) ? ms : 0));
    const hours = Math.floor(clamped / 3600000);
    const minutes = Math.floor((clamped % 3600000) / 60000);
    const seconds = Math.floor((clamped % 60000) / 1000);
    const millis = clamped % 1000;
    const sep = format === 'vtt' ? '.' : ',';
    return (
      String(hours).padStart(2, '0') + ':' +
      String(minutes).padStart(2, '0') + ':' +
      String(seconds).padStart(2, '0') + sep +
      String(millis).padStart(3, '0')
    );
  }

  function detectFormat(text) {
    const norm = normalizeNewlines(text).trimStart();
    if (/^WEBVTT(?:\s|$)/i.test(norm)) return 'vtt';
    if (/\d{1,3}:\d{2}:\d{2}\.\d{3}\s*-->/.test(norm) && !/\d{1,3}:\d{2}:\d{2},\d{3}\s*-->/.test(norm)) {
      return 'vtt';
    }
    return 'srt';
  }

  function parseSubtitles(rawText) {
    const norm = normalizeNewlines(rawText);
    const format = detectFormat(norm);
    const cues = [];
    if (!norm.trim()) return { format, cues, skippedBlocks: 0 };

    const blocks = norm.split(/\n{2,}/);
    let skippedBlocks = 0;

    for (const rawBlock of blocks) {
      const lines = rawBlock.split('\n');
      while (lines.length && !lines[0].trim()) lines.shift();
      while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
      if (!lines.length) continue;

      // Skip WebVTT headers, NOTE comments, STYLE and REGION blocks.
      const first = lines[0].trim();
      if (/^WEBVTT(?:\s|$)/i.test(first) || /^NOTE(?:\s|$)/i.test(first) ||
          /^STYLE(?:\s|$)/i.test(first) || /^REGION(?:\s|$)/i.test(first)) {
        continue;
      }

      // Locate the timing line (either line 0 or line 1 after cue index/id).
      let timingIdx = -1;
      for (let i = 0; i < Math.min(lines.length, 3); i++) {
        if (lines[i].includes('-->')) {
          timingIdx = i;
          break;
        }
      }
      if (timingIdx === -1) {
        skippedBlocks++;
        continue;
      }

      const timingParts = lines[timingIdx].split('-->');
      if (timingParts.length < 2) {
        skippedBlocks++;
        continue;
      }
      const start = parseTimestamp(timingParts[0]);
      const rightTokens = timingParts[1].trim().split(/\s+/);
      const end = parseTimestamp(rightTokens[0]);
      if (start === null || end === null) {
        skippedBlocks++;
        continue;
      }

      const cueSettings = rightTokens.slice(1).join(' ');
      const text = lines.slice(timingIdx + 1).join('\n');
      cues.push({
        index: cues.length + 1,
        origIndex: cues.length + 1,
        start,
        end: Math.max(start, end),
        text,
        settings: cueSettings
      });
    }

    return { format, cues, skippedBlocks };
  }

  function decodeBytes(bytes) {
    const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    // Check UTF-16 BOMs first
    if (arr.length >= 2 && arr[0] === 0xFF && arr[1] === 0xFE) {
      return { text: new TextDecoder('utf-16le').decode(arr), encoding: 'utf-16le' };
    }
    if (arr.length >= 2 && arr[0] === 0xFE && arr[1] === 0xFF) {
      return { text: new TextDecoder('utf-16be').decode(arr), encoding: 'utf-16be' };
    }
    if (arr.length >= 3 && arr[0] === 0xEF && arr[1] === 0xBB && arr[2] === 0xBF) {
      return { text: new TextDecoder('utf-8').decode(arr), encoding: 'utf-8-bom' };
    }
    // Try strict UTF-8
    try {
      const text = new TextDecoder('utf-8', { fatal: true }).decode(arr);
      return { text, encoding: 'utf-8' };
    } catch {
      // Fallback decoders common for legacy subtitle files
      const candidates = ['big5', 'gbk', 'shift_jis', 'windows-1252'];
      let best = null;
      for (const enc of candidates) {
        try {
          const text = new TextDecoder(enc, { fatal: true }).decode(arr);
          const cjkMatches = (text.match(/[\u4e00-\u9fff\u3040-\u30ff]/g) || []).length;
          const weirdMatches = (text.match(/\uFFFD/g) || []).length;
          const score = cjkMatches * 3 - weirdMatches * 10;
          if (!best || score > best.score) best = { text, encoding: enc, score };
        } catch {
          // Decoder unsupported or byte sequence invalid for this encoding.
        }
      }
      if (best) return { text: best.text, encoding: best.encoding };
      return { text: new TextDecoder('utf-8').decode(arr), encoding: 'utf-8-lossy' };
    }
  }

  function decodeHtmlEntities(str) {
    return str
      .replace(/&(?:amp|lt|gt|quot|#39|apos|nbsp);/gi, m => HTML_ENTITIES[m.toLowerCase()] || m)
      .replace(/&#(\d+);/g, (_, num) => {
        const code = Number(num);
        return code > 0 && code < 0x110000 ? String.fromCodePoint(code) : _;
      })
      .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
        const code = parseInt(hex, 16);
        return code > 0 && code < 0x110000 ? String.fromCodePoint(code) : _;
      });
  }

  function fullToHalf(text) {
    // Convert fullwidth ASCII (0xFF01..0xFF5E) and ideographic space (0x3000) to halfwidth.
    return text
      .replace(/\u3000/g, ' ')
      .replace(/[\uFF01-\uFF5E]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0));
  }

  function halfToFull(text) {
    // Normalize common halfwidth ASCII punctuation adjacent to CJK or standalone punct into fullwidth.
    return text
      .replace(/([\u4e00-\u9fff\u3000-\u303f]),/g, '$1，')
      .replace(/([\u4e00-\u9fff\u3000-\u303f])\./g, '$1。')
      .replace(/([\u4e00-\u9fff\u3000-\u303f])\?/g, '$1？')
      .replace(/([\u4e00-\u9fff\u3000-\u303f])!/g, '$1！')
      .replace(/([\u4e00-\u9fff\u3000-\u303f]):/g, '$1：')
      .replace(/([\u4e00-\u9fff\u3000-\u303f]);/g, '$1；')
      .replace(/\(([^()]*[\u4e00-\u9fff][^()]*)\)/g, '（$1）');
  }

  function cleanCueText(text, opts = {}) {
    let out = normalizeNewlines(text);

    if (opts.stripTags) {
      // Remove ASS/SSA override blocks like {\an8} and HTML/VTT tags like <i>, <font ...>, <c.color>
      out = out.replace(/\{\\[^}]*\}/g, '');
      out = out.replace(/<\/?[a-zA-Z][^>]*>/g, '');
      out = decodeHtmlEntities(out);
    }

    if (opts.stripSdh) {
      // Remove musical note cues and bracketed/parenthesized sound cues like [music], (applause), [嘆氣], （笑聲）
      out = out.replace(/[♪♫♬]+[^♪♫♬\n]*[♪♫♬]+/g, '');
      out = out.replace(/[♪♫♬]+/g, '');
      out = out.replace(/\[[^\]]*\]/g, '');
      out = out.replace(/\((?:[^()]{1,40})\)/g, match => {
        // Keep short purely numeric/time annotations only if desired? SDH cues are almost always sound descriptions.
        return match.length <= 40 ? '' : match;
      });
      out = out.replace(/（[^）]{1,40}）/g, '');
      out = out.replace(/【[^】]{1,40}】/g, '');
    }

    if (opts.stripSpeakers) {
      out = out
        .split('\n')
        .map(line => line.replace(/^\s*(?:[-–—]\s*)?(?:[A-Z][A-Z0-9 .]{1,20}|[\u4e00-\u9fff]{1,6})\s*[:：]\s+/, ''))
        .join('\n');
    }

    if (opts.widthMode === 'half') out = fullToHalf(out);
    else if (opts.widthMode === 'full') out = halfToFull(out);

    if (opts.zhMode === 's2t' && ZhConv) out = ZhConv.toTraditional(out);
    else if (opts.zhMode === 't2s' && ZhConv) out = ZhConv.toSimplified(out);

    if (opts.trimSpaces !== false) {
      out = out
        .split('\n')
        .map(line => line.replace(/[ \t]+/g, ' ').trim())
        .filter(line => line.length > 0)
        .join('\n');
    }

    return out;
  }

  function computeTimingTransform(opts = {}) {
    const offsetMs = Number.isFinite(Number(opts.offsetMs)) ? Number(opts.offsetMs) : 0;
    const stretch = opts.stretch;
    if (stretch && stretch.enabled) {
      const aOrig = Number(stretch.aOrig);
      const aTarget = Number(stretch.aTarget);
      const bOrig = Number(stretch.bOrig);
      const bTarget = Number(stretch.bTarget);
      if ([aOrig, aTarget, bOrig, bTarget].every(Number.isFinite) && bOrig !== aOrig && bTarget !== aTarget) {
        const scale = (bTarget - aTarget) / (bOrig - aOrig);
        return {
          mode: 'two-point',
          scale,
          offsetMs,
          map(t) {
            return aTarget + (t - aOrig) * scale + offsetMs;
          }
        };
      }
      if (Number.isFinite(Number(stretch.scale)) && Number(stretch.scale) > 0) {
        const scale = Number(stretch.scale);
        return {
          mode: 'ratio',
          scale,
          offsetMs,
          map(t) {
            return t * scale + offsetMs;
          }
        };
      }
    }
    return {
      mode: 'shift',
      scale: 1,
      offsetMs,
      map(t) {
        return t + offsetMs;
      }
    };
  }

  function mergeBilingualCues(primaryCues, secondaryCues, opts = {}) {
    const toleranceMs = Number.isFinite(Number(opts.toleranceMs)) ? Math.max(0, Number(opts.toleranceMs)) : 1200;
    const swapOrder = Boolean(opts.swapOrder);
    const keepUnmatched = opts.keepUnmatched !== false;

    const usedSec = new Set();
    const merged = [];
    let matchedCount = 0;

    for (const p of primaryCues) {
      const pMid = (p.start + p.end) / 2;
      const matchedTexts = [];

      for (let j = 0; j < secondaryCues.length; j++) {
        if (usedSec.has(j)) continue;
        const s = secondaryCues[j];
        const overlap = Math.min(p.end, s.end) - Math.max(p.start, s.start);
        const sMid = (s.start + s.end) / 2;
        const dist = Math.abs(pMid - sMid);
        if (overlap > 0 || dist <= toleranceMs) {
          usedSec.add(j);
          matchedTexts.push(s.text);
        }
      }

      if (matchedTexts.length) {
        matchedCount++;
        const secCombined = matchedTexts.join('\n');
        const combined = swapOrder ? (secCombined + '\n' + p.text) : (p.text + '\n' + secCombined);
        merged.push({ ...p, text: combined, merged: true });
      } else {
        merged.push({ ...p, merged: false });
      }
    }

    let unmatchedSecCount = 0;
    if (keepUnmatched) {
      for (let j = 0; j < secondaryCues.length; j++) {
        if (usedSec.has(j)) continue;
        unmatchedSecCount++;
        const s = secondaryCues[j];
        merged.push({ ...s, merged: false, secondaryOnly: true });
      }
      merged.sort((a, b) => a.start - b.start || a.end - b.end);
    } else {
      unmatchedSecCount = secondaryCues.length - usedSec.size;
    }

    return {
      cues: merged.map((c, i) => ({ ...c, index: i + 1 })),
      stats: {
        matchedCount,
        unmatchedPrimaryCount: primaryCues.length - matchedCount,
        unmatchedSecondaryCount: unmatchedSecCount
      }
    };
  }

  function processSubtitles(primaryCues, secondaryCues, options = {}) {
    const transform = computeTimingTransform(options);
    const cleanOpts = {
      stripSdh: Boolean(options.stripSdh),
      stripTags: Boolean(options.stripTags),
      stripSpeakers: Boolean(options.stripSpeakers),
      widthMode: options.widthMode || 'none',
      zhMode: options.zhMode || 'none',
      trimSpaces: options.trimSpaces !== false
    };
    const dropEmpty = options.dropEmpty !== false;

    let baseCues = primaryCues.map(c => ({ ...c }));
    let mergeStats = null;

    if (Array.isArray(secondaryCues) && secondaryCues.length > 0 && options.mergeEnabled !== false) {
      const m = mergeBilingualCues(baseCues, secondaryCues, {
        toleranceMs: options.toleranceMs,
        swapOrder: options.swapOrder,
        keepUnmatched: options.keepUnmatched
      });
      baseCues = m.cues;
      mergeStats = m.stats;
    }

    let clampedCount = 0;
    let droppedEmptyCount = 0;
    let textChangedCount = 0;
    let timeChangedCount = 0;
    const processed = [];

    for (const cue of baseCues) {
      const rawStart = transform.map(cue.start);
      const rawEnd = transform.map(cue.end);
      const wasClamped = rawStart < 0 || rawEnd < 0;
      if (wasClamped) clampedCount++;
      const start = Math.max(0, Math.round(rawStart));
      const end = Math.max(start, Math.round(rawEnd));
      const timeChanged = start !== cue.start || end !== cue.end;
      if (timeChanged) timeChangedCount++;

      const cleaned = cleanCueText(cue.text, cleanOpts);
      const textChanged = cleaned !== normalizeNewlines(cue.text).trim();
      if (textChanged || cue.merged) textChangedCount++;

      if (dropEmpty && !cleaned.trim()) {
        droppedEmptyCount++;
        continue;
      }

      processed.push({
        index: processed.length + 1,
        origIndex: cue.origIndex || cue.index,
        origStart: cue.start,
        origEnd: cue.end,
        origText: cue.text,
        start,
        end,
        text: cleaned,
        settings: cue.settings || '',
        changed: timeChanged || textChanged || Boolean(cue.merged) || Boolean(cue.secondaryOnly),
        clamped: wasClamped,
        merged: Boolean(cue.merged),
        secondaryOnly: Boolean(cue.secondaryOnly)
      });
    }

    // Check overlaps after sorting check
    let overlapCount = 0;
    for (let i = 1; i < processed.length; i++) {
      if (processed[i].start < processed[i - 1].end) overlapCount++;
    }

    return {
      cues: processed,
      transform: { mode: transform.mode, scale: transform.scale, offsetMs: transform.offsetMs },
      stats: {
        totalInput: primaryCues.length,
        totalOutput: processed.length,
        timeChangedCount,
        textChangedCount,
        clampedCount,
        droppedEmptyCount,
        overlapCount,
        durationMs: processed.length ? processed[processed.length - 1].end : 0,
        merge: mergeStats
      }
    };
  }

  function formatOutput(cues, format = 'srt', opts = {}) {
    if (format === 'vtt') {
      const blocks = cues.map(c => {
        const line = formatTimestamp(c.start, 'vtt') + ' --> ' + formatTimestamp(c.end, 'vtt') +
          (c.settings ? ' ' + c.settings : '');
        return line + '\n' + c.text;
      });
      return 'WEBVTT\n\n' + blocks.join('\n\n') + (blocks.length ? '\n' : '');
    }
    if (format === 'txt') {
      const includeTime = Boolean(opts.txtTimestamps);
      const lines = cues.map(c => {
        const flat = c.text.replace(/\n+/g, ' ');
        return includeTime ? `[${formatTimestamp(c.start, 'vtt').slice(0, 8)}] ${flat}` : flat;
      });
      return lines.join('\n') + (lines.length ? '\n' : '');
    }
    // Default SRT
    const blocks = cues.map((c, i) => {
      return (i + 1) + '\n' +
        formatTimestamp(c.start, 'srt') + ' --> ' + formatTimestamp(c.end, 'srt') + '\n' +
        c.text;
    });
    return blocks.join('\n\n') + (blocks.length ? '\n' : '');
  }

  function getSampleSubtitles() {
    const primary = [
      '1',
      '00:00:01,200 --> 00:00:03,800',
      '<i>[dramatic music playing]</i>',
      '',
      '2',
      '00:00:04,500 --> 00:00:07,200',
      'NARRATOR: Welcome to the late-night express.',
      '',
      '3',
      '00:00:08,100 --> 00:00:11,600',
      '{\\an8}(sighs) Our journey begins with clean timing.',
      '',
      '4',
      '00:00:12,400 --> 00:00:15,900',
      'You can shift, stretch, or merge tracks locally.',
      '',
      '5',
      '00:00:16,800 --> 00:00:20,400',
      '♪ Soft rain fading out ♪',
      '',
      '6',
      '00:00:21,000 --> 00:00:24,500',
      'Zero uploads. Everything stays in your browser.',
      '',
      '7',
      '00:00:25,300 --> 00:00:28,900',
      'Export to SRT, VTT, or plain transcript anytime.'
    ].join('\n');

    const secondary = [
      'WEBVTT',
      '',
      '00:00:04.450 --> 00:00:07.300',
      '欢迎搭乘深夜特快车，现在检查默认字幕设置。',
      '',
      '00:00:08.050 --> 00:00:11.650',
      '我们的旅程从准确的时间轴开始。',
      '',
      '00:00:12.500 --> 00:00:16.000',
      '你可以在浏览器本地平移、拉伸或合并双语字幕。',
      '',
      '00:00:21.100 --> 00:00:24.600',
      '零上传，所有视频字幕都留在你的设备里。',
      '',
      '00:00:25.250 --> 00:00:28.850',
      '随时一键导出为 SRT、VTT 或纯文字逐字稿。'
    ].join('\n');

    return { primary, secondary };
  }

  const api = {
    FPS_PRESETS,
    normalizeNewlines,
    parseTimestamp,
    formatTimestamp,
    detectFormat,
    parseSubtitles,
    decodeBytes,
    fullToHalf,
    halfToFull,
    cleanCueText,
    computeTimingTransform,
    mergeBilingualCues,
    processSubtitles,
    formatOutput,
    getSampleSubtitles
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.SrtCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
