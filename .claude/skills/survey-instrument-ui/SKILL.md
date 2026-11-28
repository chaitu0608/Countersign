---
name: survey-instrument-ui
description: Builds pages in a dark "survey instrument" style (studied from the Norrvik template) - warm near-black canvas, cream type, monospace FIG-style captions, ruler rails, hairline grids, two-tone headlines, live point-cloud canvases and a bottom telemetry bar. Use when the user asks for this look, a "Norrvik-style", technical, scientific, data-instrument, LiDAR, blueprint or engineering landing page or hero, or wants a marketing page for KhataSense in that style.
---

# Survey-instrument UI

A design language for pages that should feel like a measuring instrument: everything labelled,
measured and numbered. Studied from https://norrvik-template.modulify.website/ (a commercial Modulify
template). Reproduce the **language**, never its code, copy, 3D assets or the Norrvik name.

## Tokens (measured from the rendered page)
```css
:root {
  --canvas: #0A0908;   /* body, warm near-black */
  --panel:  #11100E;   /* raised strips, telemetry bar (use at 90% over canvas) */
  --line:   #26231F;   /* every hairline border: 1px solid */
  --ink:    #ECE6D8;   /* cream primary text */
  --ink-85: rgb(236 230 216 / .85);   /* body copy */
  --muted:  #8A8478;   /* nav, labels */
  --faint:  #6F6A60;   /* second line of headlines, tick numbers */
  --wash:   rgb(236 230 216 / .035);  /* cell fills */
  --accent: #86B6F0;   /* the ONLY colour: active marker, CTA arrow block, highlighted points */
  --ease:   cubic-bezier(.16, 1, .3, 1);
}
```
- Fonts: **Inter Tight** (text, headlines) + **JetBrains Mono** (every label, number, nav item).
- Corners are square (radius 0). No shadows, no gradients except faint scrims over canvases.

## Type scale
| Role | Spec |
|---|---|
| Hero H1 | Inter Tight 50px / 500 / letter-spacing −0.03em / line-height 0.98; line 1 `--ink`, line 2 `--faint` |
| Section H2/H3 | 36px / 500 / −0.022em / 1.08, same two-tone split |
| Body | 15px / 400 / 1.6 / `--ink-85`, max ~34ch in heroes |
| Label (mono) | JetBrains Mono 11px / 400 / uppercase / letter-spacing 0.14em / `--muted` |
| Stat value | JetBrains Mono 14px / 0.06em / tabular-nums / `--ink`; group digits with spaces (318 420 000) |

## Components
- **Header**: fixed, 56px, bottom hairline. Mono nav items with superscript index (`PLATFORM ⁰²`).
  Right side: `■ LIVE MODEL` status (accent square), an icon box and a bordered `CONTACT` box.
- **FIG caption**: top-left of any visual, two mono lines: `FIG. 01 / SUBJECT / MEDIUM` then a muted
  scale line `LOCAL GRID / 1 : 400`. Mirror a readout top-right (`YAW 036 / PITCH 32`).
- **Eyebrow**: accent mono `(01) CAPTURE / PROJECT / LIVE` above the H1; or `02 ──── MODEL` with a rule.
- **Ruler rail**: 24px column on the left edge, hairline with ticks every ~46px, labelled every 3rd tick
  with two-digit numbers in `--faint`; the active section's span is drawn in `--accent`.
- **Primary CTA**: cream block `ENGAGE …` (mono label, `--canvas` text, 48px tall, ~18px padding)
  joined to a 48×48 accent block holding a → arrow. Secondary: mono text link with underline hairline and ↗.
- **Spec list**: rows of `LABEL · VALUE` in mono, each separated by a hairline, no bullets.
- **Telemetry bar**: bottom strip (72px, `--panel` 90%, top hairline) split into equal hairline cells:
  stat cells (label + value) then numbered step tabs (`01 CAPTURE`), active tab in accent with a top bar.
- **Callout flags** over visuals: `FLAG-01  SLAB DEFLECTION · Δ 11 MM` mono on a `--panel` chip,
  accent for the ID.
- **Split section**: left text column, hairline divider, right full-bleed canvas with its own FIG caption.

## Motion
- All transitions use `--ease`: colour 420 ms, transforms 500 ms. Hover = colour shift to `--ink`, never scale.
- Section reveals: fade + 12px rise, staggered 60 ms per line; respect `prefers-reduced-motion`.
- Pinned scroll stories (section ~230vh tall, sticky inner) that advance the telemetry tabs.
- The visual is alive: a slowly orbiting point cloud (`assets/pointcloud.js`, own implementation,
  Canvas 2D, no dependencies). Drag to orbit; arrows step views.

## Point cloud asset
`assets/pointcloud.js` exports `mountPointCloud(canvas, { points, accentShare, speed })`. It samples points
on the surfaces of stacked boxes (a building massing), projects with a simple perspective camera and
draws 1px cream dots with a small accent share. Use it for heroes; replace the sampler with real data
(e.g. transaction volumes as a 3D histogram for KhataSense) when you have it.

## Rules
- Every number on the page is real data or clearly marked as illustrative.
- One accent colour only. Status colours (if a product UI needs them) stay muted and small.
- Keep it legible: body copy ≥ 15px, labels ≥ 11px, contrast of `--muted` on `--canvas` is fine for labels,
  not for paragraphs.
- Credit: "Design language inspired by the Norrvik template by Modulify" in the page source comment.
