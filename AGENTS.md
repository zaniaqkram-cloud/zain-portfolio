# Zain Portfolio — Agent Guide

## Repo layout

- Workspace root contains only `.git/` and `ZAIN Portfolio/` (the real project root).
- **All commands must run from `ZAIN Portfolio/`.**

## Stack

React 18 + Vite 5 + TypeScript 5.6 (strict) + Tailwind 3.4.  
Animations: GSAP 3.15 (ScrollTrigger) + Framer Motion 12.  
Video: HLS.js 1.6 — Hero.tsx and Contact.tsx reference the same Mux stream URL.  
No router — the app uses `element.scrollIntoView()` for anchor-based nav.

App entry: `src/main.tsx` → `App.tsx`. A `LoadingScreen` component gates the entire app; no content renders until it calls `onComplete`.

## Commands

| Command | Action |
|---|---|
| `npm run dev` | Start Vite dev server (HMR) |
| `npm run build` | Typecheck (`tsc -b`) + production build |
| `npm run lint` | ESLint 9 flat config on all files |
| `npm run preview` | Preview production build locally |

No test, format, or CI tooling exists.

## Color System (Locked)

All UI colors must come exclusively from the locked design tokens defined in `ZAIN Portfolio/src/index.css` and `ZAIN Portfolio/tailwind.config.js`:

- **Primary (`red` 50–900):** `50: #f6e7e8`, `100: #e4b3b8`, `200: #d78e95`, `300: #c55b65`, `400: #b93b47`, `500: #a80a19`, `600: #990917`, `700: #770712`, `800: #5c060e`, `900: #47040b`
- **Secondary (`Orange` 50–900, Tailwind `orange-*`):** `50: #fdefe9`, `100: #f8ceba`, `200: #f4b699`, `300: #f0946a`, `400: #ed804d`, `500: #e86021`, `600: #d3571e`, `700: #a54417`, `800: #803512`, `900: #61280e`
- **Neutral (`grey` 50–900):** `50: #ebebeb`, `100: #c1c1c1`, `200: #a3a3a3`, `300: #787878`, `400: #5e5e5e`, `500: #363636`, `600: #313131`, `700: #262626`, `800: #1e1e1e`, `900: #171717`
- **Rules:** Use semantic tokens (`bg`, `surface`, `text-primary`, `muted`, `stroke`), scale tokens (`red-*`, `orange-*`, `grey-*`), or `.accent-gradient` / `.accent-gradient-text` (`red-900` → `red-500` → `orange-500`). Never introduce gold, yellow/amber, green, blue, or arbitrary unapproved hex/RGB colors.

## Quirks

- `react-router-dom` v7 is in `dependencies` but **unused** in any source file.
- No Prettier or `.editorconfig` — only ESLint for code quality.
- Navbar "Say hi" link uses placeholder `hello@michaelsmith.com`. Real contact email `zaniaqkram@gmail.com` appears in Hero.tsx and Contact.tsx.
- `zain.md` is unrelated Apple iPhone design guidance — not project documentation.
- `.agents/` contains AI skill definitions (brand, frontend design, themes), not project docs.
- `src/index.css` defines `hsl()` CSS custom properties for theming and utility classes (`accent-gradient`, `accent-gradient-text`, `halftone`) used across components.
