# ContribSutra AI - logo and brand specification (v1.0, proposal)

**Repo / product:** shahvatsalofficial/contribsutra-ai (ContribSutra AI, offline keyless CLI + 25 agent skills). Files: Google Drive, Work / Open-Source / ContribSutra AI (svg, png, jpeg, favicon.ico, brand-kit.html, tokens). Same family as the other Sutra marks (rounded square, stitched seam, a thread). Own colour family: **graphite + win-lime** (others: rose, rust, teal, green, blue, indigo).

## Concept
Open **C** = the contributor's path into a project. A dotted **thread** (the sutra) leaves the ring and ends at one **lime dot**: the single, small, well-aimed contribution. The dot sits outside the ring on purpose: ContribSutra only guides, it never opens the pull request for you. Reads at 16 px (favicon drawing: C + bigger dot). No octopus, branch, merge-arrow, robot or magnifier clichés.

## Geometry (64 x 64 grid)
- Frame: 64 x 64, radius 15, gradient 135 degrees #1B2430 to #3B4A5E.
- Seam: inset 4.5, 55 x 55, radius 11, stroke 1.2, dash 2.6 / 3.4, Lime at 45%, round caps.
- C: arc centre (29,32), radius 12.5, opening 90 degrees to the right (end points at +-45 degrees), stroke 5, round caps, white.
- Thread: M30.5 32 H42.5, stroke 2.4, dash 1.2 / 3, round caps, Lime.
- Dot: centre (47,32), radius 3.4, Lime.
- Small size (favicon, under 24 px): no seam, no thread. C centre (28,32), radius 12, stroke 7. Dot (47,32) radius 5.
- Glyph only (no frame): viewBox 12 15 40 34.
- Maskable / app icon: full-bleed square, glyph scaled to 80% (Android) and 86% (Apple).
- On dark: square gradient #D9FB86 to #A6E22B, glyph and seam in Deep.

## Colours
| Name | Hex | Use | Contrast |
|---|---|---|---|
| Graphite | #1B2430 | Mark square, dark UI | white on Graphite 15.65:1 |
| Slate | #3B4A5E | Gradient end, large graphics | white on Slate 9.02:1 |
| Win Lime | #B8F03A | Thread, dot, seam, accent on dark | Lime on Deep 14.24:1; Lime on Graphite 11.60:1 |
| Moss | #3F6212 | Links, buttons, text on light | Moss on Paper 6.65:1; on white 7.08:1 |
| Glow | #C6F55A | Accent text on dark | Glow on Deep 15.20:1 |
| Ink | #11161D | Text on light | Ink on Paper 17.06:1 |
| Paper | #F6F8FA | Light background | |
| Deep | #0B0F14 | Dark background, Mix hero, code panels | Fog on Deep 16.46:1 |
| Fog | #E9EEF3 | Text on dark | |
| Border | #D5DDE6 | Light borders | |
| Mute | #9FB0C0 | Secondary text on dark | 8.64:1 on Deep |
Never use Lime as text on light (fails); use Moss. Never use Graphite or Moss text on Deep (Graphite on Deep 1.23:1); use Glow. Severity colours (critical, high, medium, low, info) are separate and never used for the logo.

## Wordmark
"Contrib" Inter Bold 700 in Ink (light) or Fog (dark); "Sutra" Inter Regular 400 in Moss (light) or Glow (dark); "AI" Inter SemiBold, 15 px at the 34 px lockup, raised to cap height, same colour as "Sutra"; tracking -0.6 at 34 px; all white for the white lockup. Text is converted to outlines in every SVG (no font needed). One word, capital C and S. In text write "ContribSutra AI", never "Contribsutra" or "CONTRIBSUTRA".

## Files (Drive: svg / png / jpeg subfolders, 66 files incl. this spec)
- svg: logo-mark, -on-dark, -white, -mono (currentColor); logo-glyph-graphite / -white / -black / -on-dark; logo-horizontal-light / -dark / -white; logo-stacked-light / -dark; favicon; icon-maskable; apple-touch-icon; social-card (1200x630); github-social-preview (1280x640).
- png (transparent): marks 256, 512, 1024; on-dark 512, 1024; white 512, 1024; black 512; glyphs 1024 (graphite, white, black, on-dark); lockups 600 and 1200 (light, dark, white); stacked 600 (light, dark); favicons 16/32/48/64; apple-touch-icon 180; icon-192; icon-512-maskable; social card 1200x630; GitHub preview 1280x640. Ready backgrounds (opaque): mark on white, Paper, Deep, Lime (1024).
- jpeg (no transparency): mark on white, Paper, Deep, Lime (1024); lockups on matching backgrounds (1200); social card; GitHub preview.
- favicon.ico (16/32/48), brand-tokens.css / .json, brand-kit.html (single file, offline, themes Auto / Light / Dark / Mix), README.md.

## Themes: Auto, Light, Dark, Mix
Auto follows the device. Light = Paper bg, Ink text, Moss accent, white panels, border #D5DDE6. Dark = Deep bg, Fog text, Glow accent, button text Deep, panel #141B24, border #26323F. **Mix** = Deep header, hero and code panels (Fog text) over a light Paper reading area. Light lockup on Light and Mix content, dark lockup on Dark and on the Mix header. Choice remembered on the device (localStorage in try/catch, set before first paint). Tokens: brand-tokens.css.

## Usage rules
- Clear space: one quarter of the mark height on every side. Minimum: mark 16 px (favicon drawing below 24 px), lockup 96 px wide.
- Allowed backgrounds: Paper, white, Ink, Deep, Graphite, Lime (one-colour version). Not on busy photos, red or orange.
- Do not rotate, stretch, outline, add shadows, recolour, close the C, break the thread, move the dot, remove the seam (except favicon), or put text inside the frame.
- Alt text: "ContribSutra AI"; empty alt when the name is written next to it.

## Apply it (acceptance)
1. README: centered `<picture>` header (light + dark lockups), tagline, badges.
2. GitHub Pages: inline SVG header logo that follows the theme, favicon set, web manifest (theme_color #1B2430, background #F6F8FA), Open Graph / Twitter card, /brand page, theme switch Auto/Light/Dark/Mix, mobile-first; replace current "CS" gradient square (#4f46e5 indigo) with this mark and the Graphite/Lime tokens.
3. HTML reports: logo in the top bar, favicon as data URI, four themes, one-colour logo in print.
4. CLI: plain-text banner on --version (honours NO_COLOR).
5. npm page, GitHub social preview, VS Code icon, Action branding.
6. shahvatsal.com/open-source/contribsutra-ai uses the same files.
7. Checks: crisp at 16/32/64/256 px; right on light, dark, Mix; colour-blind check; SVG valid, no scripts, no external references.

## Honest limits
Proposal for owner approval; no repo or website files changed. Pixel snapping is exact on the 64 grid and the 16/32/48/64 favicon sizes. No manual kerning (Inter metrics, tracking -0.6). The 16 px favicon is a simplified drawing, by design. Lime has low contrast on white: use it only on Graphite, Deep or Ink.
