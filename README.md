# Giftie XO Closet — The Purple Pearl

An immersive, mobile-first 3D interactive cinematic storytelling experience dedicated to **Giftie XO — The Purple Pearl**, crafted with Next.js, Three.js, React Three Fiber, custom GLSL shaders, GSAP, Motion, and Zustand.

**Creative Direction & Development:** [Joel Amosu (JAM)](https://coachjam.vercel.app)

---

## Experience Highlights

- **One Continuous 11-Scene World:** Flows seamlessly through *Awakening → Welcome → Clock → Purple Dust → Forest → Lake → Portrait → Purple Pearl → Monument → The Memory Closet → Farewell* with zero page reloads or conventional website chrome.
- **Custom 3D & GLSL Visuals:** Procedural particle choreography, reflective purple lake water shader with ripples, illuminated purple woodland, recurring glowing purple butterfly motif, rising engraved wooden monument, and an arched luxury Memory Closet with hinged double doors.
- **Organic Photographic Reveals:** Three frameless feathered portrait transformations (`giftie-01..03.webp`) with distinct entrance animations that morph with surrounding particles into **Circle**, **Triangle**, and glowing **Heart** formations while preserving natural proportions.
- **Synchronized Hybrid Audio:** Bundled atmospheric main soundtrack (`public/audio/piano-main.mp3`) with smooth crossfading and scene-aware volume ducking across all 11 chapters, paired with subtle environmental ambience (clock ticking, forest breeze, water) and synchronized sound effects.
- **Mobile-First Performance & Accessibility:** Adaptive `HIGH / BALANCED / LITE` GPU quality tiers, background-tab WebGL pausing, `prefers-reduced-motion` support, touch swipe/drag + keyboard navigation, and mobile-optimized typography contrast.

---

## Documentation

- [**Product Brief**](./docs/PRODUCT_BRIEF.md) — Creative vision, visual direction, colour palette, and 11-scene narrative arc.
- [**Technical Architecture**](./docs/ARCHITECTURE.md) — System architecture, engine modules, shaders, audio pipeline, and deployment topology.
- [**Product Requirements Document (PRD)**](./docs/PRD.md) — Functional specs, performance budgets, accessibility standards, and QA criteria.

---

## Tech Stack

- **Framework:** Next.js 15 (App Router), React 19, TypeScript
- **3D & Shaders:** Three.js, React Three Fiber, Drei, GLSL
- **Animation:** GSAP (scene timelines & transitions), Motion (editorial UI reveals)
- **State & Styling:** Zustand, Tailwind CSS v4, Lucide React
- **Deployment:** Vercel

---

## Getting Started

```bash
# Install dependencies
npm install

# Run local development server (http://localhost:3000)
npm run dev

# Type check & lint
npx tsc --noEmit
npm run lint

# Build for production
npm run build
npm run start
```

---

## Optional Media Drop-In Slots

The experience runs out of the box with its procedural 3D environments and live Web Audio soundscape, and automatically upgrades when optional custom assets are placed in `public/`:

- **Social Preview (`public/`)**: `preview.jpg` (served at `/preview.jpg`)
- **Portraits (`public/images/`)**: `giftie-01.webp`, `giftie-02.webp`, `giftie-03.webp`
- **Audio (`public/audio/`)**: `piano-main.mp3` (bundled main website soundtrack), plus optional ambience/SFX drop-ins (`clock-ticking.mp3`, `magical-chimes.mp3`, `forest-ambience.mp3`, `water-ambience.mp3`)
- **Optional 3D Models (`public/models/`)**: `antique-clock.glb`, `purple-forest.glb`, `purple-butterfly.glb`, `wooden-monument.glb`, `purple-closet.glb`

---

## Deployment on Vercel

This repository is preconfigured for zero-config deployment on Vercel via `vercel.json` and `next.config.ts` with edge caching for static media, security headers, and OpenGraph social share metadata.

1. Push the repository to GitHub.
2. Import the repository into [Vercel](https://vercel.com).
3. Optionally set `NEXT_PUBLIC_SITE_URL` to your production domain (for canonical OpenGraph image URLs) and deploy.

---

*Dedicated to Giftie XO — The Purple Pearl. Created with imagination and purpose by Joel Amosu (JAM).*
