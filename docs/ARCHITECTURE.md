# Technical Architecture — GIFTIE XO CLOSET: The Purple Pearl

## 1. Architectural Overview

Giftie XO Closet is engineered as a **single-canvas, modular Next.js App Router application** powered by React Three Fiber, Three.js custom GLSL shaders, GSAP timelines, Motion interface transitions, and Zustand state orchestration.

The core architectural rule is strict **separation of responsibilities**:

- **Engine (`src/engine/`)** owns deterministic state transitions, asset preloading/caching, gesture recognition, audio playback, and adaptive GPU performance profiling.
- **Animation (`src/animation/`)** owns managed GSAP timelines, smooth damped camera presets, particle buffer generators, and transition sequencing.
- **Scenes (`src/scenes/`)** own self-contained 3D worlds, procedural shaders, lighting rigs, and GPU resource disposal.
- **UI Overlay (`src/components/`)** owns readable editorial typography, mobile contrast scrims, audio controls, loading veil, and credits—decoupled from the WebGL render loop.

---

## 2. Technology Stack

| Layer | Technology | Role |
|---|---|---|
| Framework | **Next.js 15 (App Router)** | Routing, font optimization, metadata, headers, production standalone build |
| UI & Language | **React 19 + TypeScript** | Strict typing and component architecture |
| 3D Rendering | **Three.js + React Three Fiber + Drei** | Real-time WebGL stage, geometry, custom GLSL shaders |
| Scene Sequencing | **GSAP** | Complex multi-beat timelines, camera offsets, transitions, snap-back physics |
| Interface Motion | **Motion (`motion/react`)** | Lightweight editorial typography reveals and audio drawer transitions |
| State Machine | **Zustand** | Centralized reactive state store (`useExperienceStore`) |
| Styling & Icons | **Tailwind CSS v4 + Lucide React** | Responsive mobile-first styling and crisp vector iconography |
| Hosting | **Vercel** | Edge CDN caching, HTTPS, automatic GitHub deployments |

---

## 3. Repository Structure

```text
giftie-xo-closet/
├── app/
│   ├── layout.tsx               # Root layout, Google Fonts, OpenGraph/Twitter & JSON-LD metadata
│   ├── page.tsx                 # Single-experience entry point
│   └── globals.css              # Tailwind CSS v4 imports & palette theme tokens
├── docs/
│   ├── PRODUCT_BRIEF.md         # Creative vision & narrative overview
│   ├── ARCHITECTURE.md          # System architecture & technical decisions
│   └── PRD.md                   # Product requirements, budgets & QA criteria
├── public/
│   ├── preview.jpg              # OpenGraph / Twitter social preview image (/preview.jpg)
│   ├── images/                  # Optimized WebP portraits (giftie-01..03.webp)
│   ├── models/                  # Optional custom GLB model slots (graceful procedural fallbacks)
│   ├── audio/                   # Bundled main soundtrack (piano-main.mp3) & optional ambience MP3 slots
│   └── fonts/                   # Optional self-hosted font directory
├── src/
│   ├── animation/               # camera.ts, particles.ts, physics.ts, timelines.ts, transitions.ts, typography.ts
│   ├── components/              # ExperienceShell, ExperienceCanvas, SceneOverlay, SwipeController, AudioController, Credits, CinematicText, LoadingExperience
│   ├── config/                  # scenes.ts (11-scene manifest), assets.ts, experience.ts
│   ├── engine/                  # ExperienceController, SceneManager, InteractionManager, AssetManager, PerformanceManager, AudioEngine, ProceduralSoundscape
│   ├── hooks/                   # useScene, useSwipe, useAudio, useReducedMotion
│   ├── scenes/                  # 11 scene modules + shared/ (OrganicPortraitPlane, PortraitParticleChoreography, PurpleButterflyMotif, PurpleForestEnvironment, PurpleLakeSurface)
│   ├── store/                   # useExperienceStore.ts (Zustand state machine)
│   └── types/                   # scene.ts, animation.ts, experience.ts
├── next.config.ts               # Compression, AVIF/WebP, security & media caching headers
└── vercel.json                  # Vercel production edge caching rules
```

---

## 4. Core Engine Systems

### 4.1 `ExperienceController` & Controlled State Machine
Manages deterministic states (`INITIALIZING → LOADING → READY → PLAYING / WAITING_FOR_INTERACTION → TRANSITIONING → PAUSED → COMPLETED / ERROR`) with strict transition locking:
- Prevents double-triggered or overlapping transitions using monotonic `transitionToken` guards.
- Coordinates GSAP transition midpoint callbacks so destination scenes activate cleanly and previous scenes deactivate before interactions unlock.
- Recovers deterministically to the previous consistent scene if an activation failure occurs.
- Supports full React Strict Mode mount → cleanup → remount safety without leaked listeners, timers, or WebGL resources.

### 4.2 Progressive `AssetManager`
- Loads only boot-critical assets before displaying Scene 1 (`awakening`).
- Never blocks initial render or transitions on optional missing `.glb` or `.mp3` files—probes them asynchronously and caches `MISSING` results to prevent duplicate network requests.
- Retains decoded portrait `HTMLImageElement` assets across `portrait`, `purple-pearl`, and `closet` so returning or progressing through photo scenes requires zero re-decoding.
- Schedules idle look-ahead preloading (`requestIdleCallback`) for `nextSceneId` once the active scene settles.
- Rejects `text/html` fallback responses from CDN rewrites before handing payloads to binary/image loaders.

### 4.3 `InteractionManager`
- Unified pointer (`touch`, `mouse`, `pen`) and keyboard (`ArrowLeft`, `ArrowRight`) gesture recognizer.
- Axis-locks horizontal vs. vertical drags (`axisLockRatio: 1.25`), tracks smoothed velocity, and computes momentum-projected release thresholds.
- Guards against mobile edge cases: ignores non-primary multi-touch pointers, prevents accidental micro-tap velocity commits (`absDeltaX >= 22px`), and cleanly cancels active drags on `window.blur` or `pointercancel`.

### 4.4 Hybrid `AudioEngine` + `ProceduralSoundscape`
- Respects browser autoplay policies: unlocks strictly on the visitor's first deliberate tap, drag, or keyboard gesture, invoking `HTMLAudioElement.play()` synchronously inside the user gesture for reliable iOS Safari and Android Chrome playback.
- **Bundled Main Soundtrack (`public/audio/piano-main.mp3`):** Streams directly via `HTMLAudioElement` with seamless looping across all 11 scenes, sine-eased volume crossfades, and scene-aware intimacy ducking (softer level inside `closet` and `farewell`).
- **Live Web Audio Ambience & SFX:** Uses `ProceduralSoundscape` for subtle scene ambience (60 BPM clock ticking, woodland breeze, lakeside water ambience) and synchronized cinematic SFX cues (`magical-chimes`, `transition-whoosh`, `portrait-morph`, `monument-emerge`, `closet-door-open`, `closet-door-close`, `swipe-snap`), with automatic drop-in `.mp3` upgrade support.
- Automatically pauses audio and WebGL frames when the browser tab becomes hidden (`visibilitychange`) and resumes on return.

### 4.5 Adaptive `PerformanceManager` & WebGL Lifecycle
- Assesses device capabilities on boot (screen size, touch input, hardware concurrency, device memory, WebGL2 availability, software renderer detection) to select `HIGH`, `BALANCED`, or `LITE`.
- Monitors rolling 90-frame FPS windows with **2-window hysteresis** so transient shader compiles never prematurely downgrade a capable device.
- Pauses the React Three Fiber render loop (`frameloop="never"`) while `status === 'PAUSED'` to preserve mobile battery life.
- Provides a lightweight 2D Canvas `FallbackParticleBackdrop` if WebGL is unavailable or context is lost.

---

## 5. Deployment Architecture (Vercel)

- Stateless frontend Next.js application requiring no database or server secrets.
- Configured with `vercel.json` and `next.config.ts` headers for edge caching of `/preview.jpg`, `/images/*`, `/models/*`, `/audio/*`, and immutable `/fonts/*`, plus security headers (`X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`).
- OpenGraph and Twitter share previews resolve `/preview.jpg` alongside brand logo metadata (`https://coachjam.vercel.app/logo.png`) and Schema.org `CreativeWork` JSON-LD.
