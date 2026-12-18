# Product Requirements Document (PRD) — GIFTIE XO CLOSET: The Purple Pearl

## 1. Product Objective

Deliver a production-ready, mobile-first interactive 3D cinematic storytelling experience dedicated to **Giftie XO — The Purple Pearl**, engineered by **Joel Amosu (JAM)** for fast, responsive playback across modern mobile devices, tablets, and desktop browsers on Vercel.

---

## 2. Functional Requirements

### 2.1 Continuous 11-Scene Narrative Flow
The application must present exactly 11 ordered scenes within one continuous viewport with no traditional navigation bar or multi-page reloads:

| # | Scene ID | Core Visual & Narrative Requirements |
|---:|---|---|
| 1 | `awakening` | Pearl-white/lavender atmosphere, gathering violet light particles, recurring purple butterfly entrance, radial letter scatter on exit |
| 2 | `welcome` | *"WELCOME TO GIFTIE XO CLOSET"* animated typewriter reveal, directional swipe cue, repeating idle invitation |
| 3 | `clock` | 3D antique clock arrival, sweeping hands, rhythmic 60 BPM ticking, *"Some people watch time pass."* |
| 4 | `purple-dust` | Deep purple dust field, tracking camera motion, persistent *"But some people keep moving, regardless of what time says."* |
| 5 | `forest` | Procedural 3D purple forest canopy, illuminated flowers, independent butterfly flight, woodland breeze |
| 6 | `lake` | Custom GLSL reflective purple lake shader with Fresnel edges, animated ripples, moonlight glow, water ambience |
| 7 | `portrait` | Frameless organic reveals for `giftie-01.webp`, `giftie-02.webp`, and `giftie-03.webp` (distinct entrance animation per portrait) followed by **Circle → Triangle → Heart** particle and portrait choreography while preserving natural aspect ratios and recognisable faces |
| 8 | `purple-pearl` | Luminous convergence revealing *"GIFTIE XO — THE PURPLE PEARL"* and supporting story quote |
| 9 | `monument` | Wooden monument emerging from the purple lake with procedural wood grain, vines, base flowers, animated waterfalls, glowing wood-engraved quote (*"Don't watch the clock; do what it does. Keep going."*), and landing butterfly |
| 10 | `closet` | Luxury arched purple Memory Closet with hinged double doors opening into warm pearlescent interior light, floating keepsake portraits (reusing `giftie-01..03.webp`), doors softly closing, and staged delivery of the Memory Closet poem |
| 11 | `farewell` | Fast, serene dissolution of purple world particles into pearl-white stillness, departing butterfly, closing thank-you message, JAM creator credits, and *Return to Beginning* reset |

### 2.2 Gesture, Mouse & Keyboard Interaction
- Proportional horizontal drag response while dragging (`translate`, opacity, subtle 3D camera parallax).
- Smooth spring snap-back animation when a drag does not cross distance, progress, or velocity thresholds.
- Full support for mobile touch swipes, desktop mouse dragging, keyboard `ArrowRight` / `ArrowLeft`, and explicit accessible Prev/Next buttons (`>= 44×44px` touch targets).
- Strict interaction locking during active transitions so visitors cannot trigger overlapping or corrupted scene states.

### 2.3 Audio Requirements
- Audio must never auto-play before deliberate visitor interaction (tap, drag, or navigation key press).
- Must provide visible top-right mute/unmute control (`M` keyboard shortcut) and accessible volume adjustment.
- Bundled main website soundtrack (`public/audio/piano-main.mp3`) must loop smoothly across all 11 scenes, soften intimately inside the Memory Closet, and pair with subtle environmental ambience and SFX.
- Audio and animations must pause automatically when switching browser tabs or locking a mobile device.

### 2.4 Readability & Accessibility
- All editorial typography must remain high-contrast and legible on narrow mobile viewports (360px–430px) against both pearl-white and dark twilight 3D scenes via pure CSS gradient scrims and text shadows (zero `backdrop-blur` over WebGL).
- Full support for `prefers-reduced-motion` (replaces intense 3D motion and kinetic scatters with calm, instant fades).
- Graceful WebGL fallback rendering if hardware acceleration is unavailable or GPU context is lost.

---

## 3. Non-Functional & Performance Requirements

| Metric / Budget | Target | Current Status |
|---|---|---|
| Combined portrait assets (`giftie-01..03.webp`) | 300–600 KB | **378 KB** (within target) |
| Initial boot blocking | Zero blocking on later scenes or optional media | **Non-blocking progressive boot** |
| Scene transition responsiveness | Instant gesture start, ~0.75–1.05s dissolve | **Optimized across all 11 scenes** |
| Adaptive quality tiers | `HIGH`, `BALANCED`, `LITE` with FPS hysteresis | **Implemented** |
| Background tab GPU usage | Halted WebGL frameloop while hidden | **Implemented** |
| Production build & lint | Zero TypeScript errors, zero ESLint errors | **Verified** |

---

## 4. Verification & Release Checklist

- [x] All 11 scenes initialize, activate, deactivate, and dispose GPU resources cleanly.
- [x] Forward traversal, backward traversal, concurrent transition locking, and *Return to Beginning* reset verified.
- [x] Missing optional `.glb` and `.mp3` files degrade gracefully with procedural 3D rigs and Web Audio soundscape.
- [x] OpenGraph (`/preview.jpg`) and brand logo (`https://coachjam.vercel.app/logo.png`) social preview metadata configured.
- [x] Production `next.config.ts` and `vercel.json` caching headers configured.
- [x] Manual visual & touch check recommended on physical iOS Safari and Android Chrome devices after live Vercel deployment.
