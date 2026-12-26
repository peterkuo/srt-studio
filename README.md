# SRT Studio

A local, zero-upload SRT and VTT subtitle shifter, framerate drift fixer, bilingual merger, tag cleaner, and format converter for phones, tablets, and desktop browsers.

**Planned public URL:** `https://peterkuo.github.io/srt-studio/` *(local build complete; pending GH publisher release)*
**Shared directory:** `https://peterkuo.github.io/webApps/`

## Features (v001 · Beta)

- **Time Shift & Linear Stretch:** Shift all cues by ± milliseconds/seconds with quick nudge buttons, apply FPS presets (`23.976 ↔ 25`, `23.976 ↔ 24`, `24 ↔ 25`), or use two-point linear stretch to correct framerate drift. Negative timestamps are clamped to `00:00:00.000` and flagged.
- **Bilingual Subtitle Merge:** Load or paste a second `.srt`/`.vtt` track, auto-align by timestamp overlap or midpoint tolerance, swap top/bottom order, and keep unmatched lines.
- **Cleanup & Normalization:** Strip HTML/VTT/ASS tags (`<i>`, `{\an8}`), hearing-impaired cues (`[music]`, `(sighs)`, `♪`), optional speaker prefixes (`NAME:`), drop empty cues, normalize full/half-width punctuation/ASCII, and convert Simplified ↔ Traditional Chinese offline with Taiwan media phrasing.
- **Format Conversion & Preview:** Export cleanly to UTF-8 (no BOM) **SRT**, **VTT**, or **TXT** transcript (with optional timestamps). Inspect live diffs (`All`, `Changed`, `Raw output`) and copy or download in one click.
- **Encoding Fallback:** Detects UTF-8 / UTF-16 BOMs and gracefully falls back for legacy encodings (such as Big5, GBK, Shift-JIS, Windows-1252).

## Privacy & Page views

Subtitle files and text stay strictly in browser memory. Nothing is uploaded, logged, or saved to external servers. Only lightweight UI preferences (cleanup toggles, format, language) are stored locally.

On the official site, [GoatCounter](https://www.goatcounter.com/help/privacy) counts online page visits under the fixed path `/srt-studio/`. The request uses a fixed title and a random cache buster, excluding URL parameters, fragments, user input, and actions. Local previews, offline launches, and downloaded HTML files skip counting.

## Updates and offline use

Browser tabs check for a new release each time you open or reload the page. An installed app keeps a separate copy. Use **? → Check for updates and install** in the installed app to upgrade it. With the page focused, press Ctrl+S, ⌘S, or **? → Download offline HTML** to save a fixed standalone copy that works completely offline.

For iPhone and iPad, use Safari’s Share menu and Add to Home Screen. For Android phones and tablets, open Chrome’s menu and choose Install or Add to Home screen.

## Languages

Beta `v001` provides full workbench copy in **English (`en`)** and **Traditional Chinese (`zh-TW`)**, with Help, sharing, installation, version history, and feedback links localized in all 18 languages. Unlocalized workbench labels safely fall back to English.

## Development

Use Node.js 22.15+ or 24+ and Git. Run from the project root:

```sh
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

## Author and license

I write under the pen name TaiOne, which sounds like Taiwan. If these little tools make your day a bit easier, I hope they’ll bring Taiwan a little closer to your heart.

[MIT License](LICENSE) · [Handoff](docs/HANDOFF.md)
