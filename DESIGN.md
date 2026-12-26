---
version: alpha
name: NOMOS Paper & Prism Lab
description: A light, joyful, high-contrast scientific playground design system for NOMOS — pairing crisp daylight studio surfaces, tactile floating HUD panels, vivid playful semantic accents, and museum-grade 3D topography lighting.
---

# NOMOS Design System — Paper & Prism Lab

## Overview

NOMOS feels like a **sunlit interactive science museum** (Exploratorium meets Linear Light and Figma craft). Instead of dark obsidian hacker aesthetics, the entire observatory lives on an airy alabaster-sky studio canvas with bright, frosted white glass controls, deep midnight ink typography, and cheerful, high-saturation semantic accents that make game theory, adversarial fuzzing, and coinductive Mealy machines inviting and effortless to explore.

Every existing layout region, button, floating HUD panel, slider, tab, drawer, and interactive workflow stays intact. The transformation is purely tonal, atmospheric, and tactile: crisp daylight figure-ground separation, joyful color coding, effortless WCAG AA+ readability across every readout and SVG label, and snappy spring/ease-out micro-interactions.

## Colors

The palette anchors on cool daylight studio neutrals (`#F5F7FB` canvas, `#FFFFFF` cards, `#0F172A` ink) energized by five crisp, playful semantic hues calibrated for **WCAG AA contrast (≥ 4.5:1)** on light surfaces. Use the vivid **fill** shade for 3D geometry, charts, dots, and active borders, and the deeper **ink** shade whenever text sits on a white or tinted background.

- **Canvas & Surfaces**
  - `surface-canvas` (`#F5F7FB`): Main app shell backdrop and studio paper ground.
  - `surface-viewport` (`#EAF1FB`): Soft daylight sky backdrop for the 3D WebGL Mechanism Orbit (`#F8FAFF` zenith → `#DCE7F7` horizon gradient).
  - `surface-card` (`#FFFFFF`): Elevated cards, active pills, and primary drawers (`rgba(255, 255, 255, 0.88)` when floating over the 3D canvas).
  - `surface-hud` (`rgba(255, 255, 255, 0.84)`): Frosted translucent HUD panels with `backdrop-filter: blur(16px)` and crisp `1px` slate border.
  - `surface-muted` (`#ECF1F8`): Segmented control tracks, secondary chips, slider tracks, and subtle row hover wells.
  - `surface-code` (`#F0F4FA`): Light studio `.nomos` DSL editor and Haskell code well with crisp dark ink syntax highlighting.
- **Ink & Borders**
  - `ink` (`#0F172A`): Primary headlines, wordmark, active values, and code text (16.4:1 on `#FFFFFF`).
  - `ink-secondary` (`#334155`): Body text, panel descriptions, and SVG state labels (9.6:1 on `#FFFFFF`).
  - `ink-muted` (`#526074`): Secondary labels, timestamps, axis ticks, and hints (5.9:1 on `#FFFFFF`, 5.4:1 on `#F5F7FB`).
  - `border` (`rgba(15, 23, 42, 0.10)`): Crisp hairline borders separating floating panels and cards.
  - `border-strong` (`rgba(15, 23, 42, 0.18)`): Hover states, active outlines, and input focus frames.
- **Playful Semantic Accents**
  - **Primary / Cobalt (`#2563EB`)**: Primary CTAs, active navigation pill, focus rings, Player 1 orbit trajectory and chart line.
  - **Player 2 / Iris Violet (`#7C3AED`)**: Player 2 Mealy machine state highlights, move tape, and discounted payoff curve.
  - **Nash / Marigold Gold (`#F59E0B` fill, `#B45309` text)**: Nash equilibrium marker, `δ` shadow-of-the-future slider thumb, caution states.
  - **Pareto / Mint Jade (`#10B981` fill, `#047857` text)**: Pareto frontier ridge, `IncentiveCompatible` verified badge, patched rule shield.
  - **Exploit / Coral Rose (`#F43F5E` fill, `#BE123C` text)**: Exploit valley beacon, counterexample trace alert, `Unverified` / `Dev > 0` badge.
  - **Warning / Tangerine (`#EA580C`)**: Shrinking animation highlight, intermediate fuzzer steps, high-variance signals.

```yaml
colors:
  primary: "#2563EB"
  primary-hover: "#1D4ED8"
  primary-soft: "#DBEAFE"
  on-primary: "#FFFFFF"
  secondary: "#7C3AED"
  secondary-soft: "#EDE9FE"
  surface-canvas: "#F5F7FB"
  surface-viewport: "#EAF1FB"
  surface-card: "#FFFFFF"
  surface-hud: "rgba(255, 255, 255, 0.84)"
  surface-hud-solid: "rgba(255, 255, 255, 0.96)"
  surface-muted: "#ECF1F8"
  surface-code: "#F0F4FA"
  ink: "#0F172A"
  ink-secondary: "#334155"
  ink-muted: "#526074"
  border: "rgba(15, 23, 42, 0.10)"
  border-strong: "rgba(15, 23, 42, 0.18)"
  nash-gold: "#F59E0B"
  nash-gold-ink: "#B45309"
  nash-gold-soft: "#FEF3C7"
  pareto-mint: "#10B981"
  pareto-mint-ink: "#047857"
  pareto-mint-soft: "#D1FAE5"
  exploit-coral: "#F43F5E"
  exploit-coral-ink: "#BE123C"
  exploit-coral-soft: "#FFE4E6"
  warn-tangerine: "#EA580C"
  warn-tangerine-soft: "#FFEDD5"
  code:
    keyword: "#7C3AED"
    type: "#0284C7"
    number: "#B45309"
    string: "#047857"
    operator: "#BE123C"
    comment: "#64748B"
```

## Typography

Use **2 font families** (already loaded in `web/index.html`):
- **Inter** for UI structure, headings, buttons, labels, and explanatory copy.
- **JetBrains Mono** (`font-variant-numeric: tabular-nums`) strictly for `.nomos` DSL code, Haskell snippets, numeric telemetry (`δ`, `u₁`, `u₂`, dollar amounts), and state-machine transition labels (`C / C`, `D / D`).

**Math casing rule**: Never apply CSS `uppercase` to any text containing mathematical symbols (`δ`, `uᵢ(aₜ)`, `v₁`, `v₂`, `δ*`). Keep `δ` lowercase everywhere so it never renders as `Δ`.

```yaml
typography:
  wordmark:
    fontFamily: Inter
    fontSize: 18px
    fontWeight: 700
    lineHeight: 1.1
    letterSpacing: -0.025em
  heading-md:
    fontFamily: Inter
    fontSize: 15px
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: -0.015em
  body-sm:
    fontFamily: Inter
    fontSize: 13px
    fontWeight: 400
    lineHeight: 1.5
  label-sm:
    fontFamily: Inter
    fontSize: 12px
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: 0.01em
  code-sm:
    fontFamily: JetBrains Mono
    fontSize: 12.5px
    fontWeight: 500
    lineHeight: 1.55
  telemetry-md:
    fontFamily: JetBrains Mono
    fontSize: 13px
    fontWeight: 600
    lineHeight: 1.2
    fontFeature: '"tnum" 1'
```

## Layout

Preserve the exact existing NOMOS spatial layout:
- **Top bar** (`h-14` / `56px`): Compact floating/pinned frosted white header (`rgba(255, 255, 255, 0.88)` with `backdrop-filter: blur(16px)` and `1px` bottom border). Brand mark on left, segmented view tabs centered (`Mechanism Orbit`, `Rule Studio`, `Mealy Arena`), actions (`Export Report`, `Haskell Core`) on right. Keep everything on a single crisp desktop line.
- **3D Mechanism Orbit (Hero View)**: Full-bleed daylight WebGL viewport (`100% × 100%`) behind non-overlapping edge-anchored floating glass inspector panels (left: live parameter controls + preset indicator; top-right/bottom-right: legend & camera controls; bottom strip: live telemetry readout). Keep the center viewport open for drag-to-orbit.
- **Rule Studio & Mealy Arena**: Airy studio paper canvas (`#F5F7FB`) with subtle drafting dot grid (`rgba(15, 23, 42, 0.055)` at `24px` spacing) and crisp white elevated cards separated by generous `16px–20px` gutters.
- **Haskell Core Drawer**: High-opacity frosted sheet (`rgba(255, 255, 255, 0.96)` + soft dim scrim `rgba(15, 23, 42, 0.18)`) so header buttons never bleed through behind the drawer title.

```yaml
spacing:
  xs: 4px
  sm: 8px
  md: 12px
  lg: 16px
  xl: 24px
  header-height: 56px
  panel-padding: 16px
  card-gap: 16px
```

## Elevation & Depth

Depth comes from **crisp tonal layering and soft, cool daylight shadows** rather than heavy dark drop shadows or harsh neon glows.

- **Level 0 (Studio Paper)**: `#F5F7FB` canvas with faint drafting dot grid.
- **Level 1 (Workspace Cards & Controls)**: `#FFFFFF` with `1px solid rgba(15, 23, 42, 0.09)` and `0 4px 16px -4px rgba(15, 23, 42, 0.06), 0 1px 3px rgba(15, 23, 42, 0.04)`.
- **Level 2 (Floating 3D HUD Panels & Popovers)**: `rgba(255, 255, 255, 0.84)` + `backdrop-filter: blur(16px)` + `1px solid rgba(15, 23, 42, 0.10)` + `0 12px 32px -10px rgba(15, 23, 42, 0.12), inset 0 1px 0 rgba(255, 255, 255, 0.9)`.
- **Level 3 (Slide-over Drawer & Tooltips)**: `rgba(255, 255, 255, 0.97)` + `0 20px 50px -12px rgba(15, 23, 42, 0.18)`.
- **3D Scene Lighting & Palette (`MechanismOrbit.tsx`)**:
  - Background / Fog: `#EAF1FB` sky with soft `THREE.FogExp2(0xeaf1fb, 0.018)` (or matching subtle zenith-to-horizon CSS gradient).
  - Lights: `HemisphereLight(0xffffff, 0xcbd5e1, 1.25)` + key sun `DirectionalLight(0xfffbeb, 1.35)` + cool sky rim `DirectionalLight(0x93c5fd, 0.65)`.
  - Manifold Surface (vertex colors): Cheerful museum-model topography gradient:
    - Low / Exploit Valley: pastel coral-peach `#FDA4AF` → `#FDE2E4`
    - Mid Basin: soft sky ice `#BAE6FD` → `#E0F2FE`
    - Cooperation Slope: fresh mint `#6EE7B7`
    - Peak Crest: warm sunlit butter-gold `#FDE68A`
  - Manifold Wireframe Overlay: `#334155` at `0.13` opacity (gives crisp architectural contour readability on light sky).
  - Drafting Orbital Rings & Grid: `#64748B` at `0.18–0.28` opacity; faint floating ambient motes in `#2563EB` / `#10B981` / `#F59E0B` at `0.35` opacity.
  - Markers:
    - **Nash Equilibrium**: faceted glossy marigold octahedron (`#F59E0B`, emissive `#D97706` at `0.18`) with crisp amber ring.
    - **Pareto Frontier Ridge**: smooth elevated jade tube (`#10B981`, emissive `#059669` at `0.12`).
    - **Exploit Valley Beacon**: vivid coral-rose pin (`#F43F5E`); switches to mint shield (`#10B981`) when verified `IncentiveCompatible`.
    - **Repeated-Game Strategy Trajectory**: cobalt ribbon (`#2563EB`) with bright white-rimmed sphere markers.

## Shapes

Friendly, precise modern instrument radii — tactile without looking cartoonish.

```yaml
rounded:
  sm: 8px
  md: 12px
  lg: 16px
  xl: 20px
  full: 9999px
```

## Motion & Micro-interaction

Inspired by tactile physical instruments (Emil Kowalski design-engineering principles):
- **Press feedback**: Every clickable button and pill gets `transform: scale(0.97)` on `:active` (`120ms` ease-out) so interactions feel crisp and heard.
- **Custom easing**: Use `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)` for UI transitions, popovers, and drawer slides — never `ease-in` and never `transition: all`.
- **Duration rhythm**: Keep UI transitions brisk (`140ms–240ms`; drawers `260ms–320ms`).
- **Property discipline**: Animate only `transform` and `opacity`. Wrap hover lift/scale effects in `@media (hover: hover) and (pointer: fine)`.
- **Reduced motion**: Honor `@media (prefers-reduced-motion: reduce)` by disabling pulse rings and spatial sliding while retaining clear opacity/color feedback.

```yaml
motion:
  press:
    duration: 120ms
    delay: 0ms
    timingFunction: cubic-bezier(0.23, 1, 0.32, 1)
  state-change:
    duration: 180ms
    delay: 0ms
    timingFunction: cubic-bezier(0.23, 1, 0.32, 1)
  surface-enter:
    duration: 240ms
    delay: 0ms
    timingFunction: cubic-bezier(0.23, 1, 0.32, 1)
  drawer-slide:
    duration: 280ms
    delay: 0ms
    timingFunction: cubic-bezier(0.32, 0.72, 0, 1)
```

## Voice & Content Strategy

- **Tone**: Smart, curious, playful, and lucid — like an approachable textbook diagram come to life. Zero dark cyberpunk jargon or intimidating walls of uppercase.
- **Capitalization**: Sentence case on UI labels, tabs, buttons, and headings. Preserve lowercase math symbols (`δ`, `δ*`, `uᵢ(aₜ)`) verbatim.
- **Status Badges**: Crisp tinted pill with deep readable ink (e.g., `IncentiveCompatible` on `#D1FAE5` with `#047857` text; `Exploit Found` on `#FFE4E6` with `#BE123C` text).
- **Standalone Export (`reportExport.ts`)**: Update the exported SVG + HTML report to match the light **Paper & Prism Lab** aesthetic (`#F5F7FB` page background, `#FFFFFF` card, `#0F172A` ink, `#F59E0B` Nash gold, `#10B981` Pareto mint, `#F43F5E` exploit coral, `#2563EB` trajectory cobalt) so exported reports look crisp both on screen and printed to PDF.

## Components

- **Segmented Nav Tabs**: Track `#ECF1F8` with `1px` faint border; active tab pops in crisp `#FFFFFF` with subtle shadow and `#0F172A` / `#2563EB` label + icon.
- **Primary Action Button** (e.g. `Launch Adversarial Fuzzer`): Vivid cobalt `#2563EB` fill (or coral `#F43F5E` when framed as red-team action), crisp `#FFFFFF` text, soft colored shadow (`0 4px 14px rgba(37, 99, 235, 0.25)`), hover `#1D4ED8`, `:active` `scale(0.97)`.
- **Secondary / Utility Buttons** (e.g. `Export Report`, `Haskell Core`, `Reset Camera`): Pure `#FFFFFF` fill, `1px solid rgba(15, 23, 42, 0.12)`, `#0F172A` text, hover `#F1F5F9`.
- **Range Sliders**: Light rounded track (`#CBD5E1`, `5px` height) with crisp filled progress accent and tactile white-rimmed colored thumb (`16px` circle with subtle shadow, scales `1.15` on hover). Colors match semantics: Nash `δ` = `#F59E0B`, Penalty = `#F43F5E`, Threshold = `#10B981`.
- **Code Editor & Haskell Drawer**: Surface `#F0F4FA` with crisp `1px` `#CBD5E1`/60% border, dark ink `#0F172A`, line numbers in `#64748B`, and high-contrast syntax colors (`keyword: #7C3AED`, `type: #0284C7`, `number: #B45309`, `string: #047857`, `operator: #BE123C`).
- **Mealy Arena SVG Diagrams & Payoff Chart**:
  - Card well `#FFFFFF` with faint drafting grid lines (`rgba(15, 23, 42, 0.05)`).
  - Inactive nodes: `#F8FAFC` fill, `#CBD5E1` stroke, `#334155` text.
  - Active node (P1): `#DBEAFE` fill, `#2563EB` `2.5px` stroke, `#1E3A8A` text.
  - Active node (P2): `#EDE9FE` fill, `#7C3AED` `2.5px` stroke, `#4C1D95` text.
  - Edge label chips: opaque `#FFFFFF` pill backing (`stroke="#E2E8F0"`) behind every `C / D` label so labels are 100% legible even near curves.
  - Folk Theorem `δ*` gauge: `#ECF1F8` track, `#10B981` stable zone, `#F59E0B` critical threshold tick, crisp dark-ink `δ` indicator.

```yaml
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.md}"
    padding: 10px
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
  button-secondary:
    backgroundColor: "{colors.surface-card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: 10px
  badge-verified:
    backgroundColor: "{colors.pareto-mint-soft}"
    textColor: "{colors.pareto-mint-ink}"
    rounded: "{rounded.full}"
    padding: 6px
  badge-exploit:
    backgroundColor: "{colors.exploit-coral-soft}"
    textColor: "{colors.exploit-coral-ink}"
    rounded: "{rounded.full}"
    padding: 6px
  badge-nash:
    backgroundColor: "{colors.nash-gold-soft}"
    textColor: "{colors.nash-gold-ink}"
    rounded: "{rounded.full}"
    padding: 6px
  hud-panel:
    backgroundColor: "{colors.surface-hud}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: 16px
```

## Do's and Don'ts

- **Do** keep pure `#FFFFFF` cards crisp over `#F5F7FB` paper with subtle shadows and `1px` borders — light UI feels airy when hierarchy comes from clean contrast, not heavy outlines.
- **Do** pair bright semantic fills (`#F59E0B`, `#10B981`, `#F43F5E`) with their deep ink counterparts (`#B45309`, `#047857`, `#BE123C`) for text and badges so every label hits WCAG AA contrast.
- **Do** keep the 3D scene bright, pastel-iridescent, and airy (`#EAF1FB` daylight sky, crisp wireframe contours, soft hemisphere lighting) so it feels like a playful physics sculpture rather than a dark sci-fi grid.
- **Do** give SVG edge labels opaque white pill backings and keep lowercase math symbols (`δ`, `uᵢ(aₜ)`) out of CSS `uppercase`.
- **Don't** leave any dark obsidian panels (`#0b0e14`, `bg-slate-900`, `text-slate-100`) anywhere inside the redesigned web app or exported report.
- **Don't** use muddy beige/gray washes, neon glow shadows, `transition: all`, or `ease-in` animations.
- **Don't** remove, reorder, or hide any existing button, tab, slider, preset, or interactive workflow.
