# GIFTIE XO CLOSET — Architecture Update
## Revision: The Memory Closet Scene

**Project:** GIFTIE XO CLOSET — THE PURPLE PEARL  
**Repository:** https://github.com/coachjam/giftie-xo-closet  
**Purpose:** This document updates the approved creative direction and technical architecture to include the final Memory Closet scene. It supplements the existing project specification; it does not authorize implementation of all scenes at once.

---

## 1. Updated Story Sequence

The experience now contains **11 scenes**. The Memory Closet is inserted after the Monument scene and before the existing Farewell scene.

| Order | Scene | Purpose |
|---:|---|---|
| 1 | Awakening | Introduce the pearl-white/lavender atmosphere and the first magical particles. |
| 2 | Welcome | Particles gather to reveal “WELCOME TO GIFTIE XO CLOSET”; invite the visitor to swipe. |
| 3 | Clock | Introduce the clock and the idea of time passing. |
| 4 | Purple Dust | Carry the clock through a rich purple particle atmosphere and deepen the message about persistence. |
| 5 | Forest | Reveal the purple forest, butterflies and lake environment. |
| 6 | Lake | Establish the reflective lake and transition into the personal memories. |
| 7 | Portrait | Reveal the three supplied photographs through organic particle/shape transformations while preserving recognisable identity. |
| 8 | Purple Pearl | Reveal “GIFTIE XO — THE PURPLE PEARL” and the supporting story line. |
| 9 | Monument | Raise the wooden structure and reveal the engraved message: “Don't watch the clock; do what it does. Keep going.” |
| 10 | **Closet — The Memory Closet** | Present the final metaphor: her closet holds memories, words and meaningful moments instead of clothes. |
| 11 | Farewell | Close the experience with the thank-you message and developer credits. |

The Farewell scene remains separate. Do not merge its thank-you or developer credits into the Closet scene.

---

## 2. Scene 10 — Closet: The Memory Closet

### Narrative purpose

The closet is the emotional final reveal of the story. It represents a place where meaningful moments are kept. It is not simply a wardrobe prop or a generic decorative scene.

### Cinematic sequence

1. The Monument scene resolves and the atmosphere becomes quieter and more intimate.
2. The camera moves through a soft purple atmosphere toward an elegant, beautiful purple closet.
3. The camera slowly approaches the closet.
4. The closet doors gently open.
5. A warm, magical interior glow emerges.
6. Instead of clothes, the inside reveals a carefully composed collection of glowing photographs, handwritten words, little memories and meaningful messages.
7. The memories should feel personal, intentional and precious—not like random floating UI cards.
8. The contents remain visible long enough to be understood and appreciated.
9. The closet doors slowly close.
10. After the doors close, reveal the final message in deliberate, readable stages:

> Some people have clothes in their closets.
>
> But hers?
>
> Hers is filled with words, memories, little moments and stories worth keeping.
>
> Because some things are too beautiful to simply forget.
>
> GIFTIE XO. 💜

11. Transition gently into the existing Farewell scene.

### Visual direction

- Maintain the established purple palette and premium cinematic treatment.
- Use layered lighting, depth, subtle particles and a warm interior glow.
- The closet should feel elegant and visually distinctive, not cartoonish or like a generic game asset.
- The photographs and written memories should be treated as meaningful keepsakes.
- Reuse the supplied Giftie photographs where appropriate; do not invent personal photographs or messages.
- Preserve photo aspect ratios and recognisable faces. Do not distort or regenerate the people in the photographs.
- The recurring glowing purple butterfly may appear as a subtle continuity motif, but must not distract from the reveal.
- Typography must be cinematic and readable on a phone. Give each line enough time and contrast.

### Sound direction

- Let the main piano score become softer and more intimate as the camera approaches.
- Use subtle door movement, a gentle interior shimmer and restrained magical ambience.
- Avoid loud impacts or overly dramatic sound effects.
- Allow a short emotional pause after the doors close before the final message appears.
- Respect the existing audio unlock, mute and volume controls.

---

## 3. Architecture and Repository Changes

Add the closet as a first-class scene within the existing scene system. Do not implement it as an unrelated overlay or hard-coded special case.

### New scene module

Add:

```text
src/scenes/ClosetScene.tsx
```

The scene should follow the same registration, lifecycle, transition, cleanup and performance conventions as the existing scenes.

If the implementation genuinely needs reusable subcomponents, they may be grouped under:

```text
src/scenes/closet/
  ClosetEnvironment.tsx
  ClosetDoors.tsx
  MemoryDisplay.tsx
```

Do not create these files unless the actual implementation benefits from separating those responsibilities. Keep the initial architecture lean.

### Asset addition

Add the following planned asset path to the asset manifest:

```text
public/models/purple-closet.glb
```

This is a planned asset location, not a claim that the model already exists. Do not create a fake model file or placeholder binary. If a suitable model is not yet available, implement a temporary procedural or simple geometric fallback that preserves the scene's composition and can later be replaced.

Reuse the existing portrait assets for the memory reveal where possible. Add separate memory textures or audio only when the final content requires them.

### Required integration points

Update the existing architecture in place:

- `src/types/scene.ts` — include the `closet` scene identifier and any scene metadata required by the established type model.
- `src/config/scenes.ts` — register Closet after Monument and before Farewell.
- `src/config/assets.ts` — declare the closet model and any genuinely new assets; support graceful missing-asset fallback.
- `src/scenes/index.ts` — export and register ClosetScene.
- `src/engine/SceneManager.ts` — ensure the scene participates in the normal lifecycle and transition rules.
- `src/engine/AssetManager.ts` — include closet assets in progressive loading, caching and cleanup.
- `src/engine/ExperienceController.ts` — preserve the correct 11-scene sequence and transition behaviour.
- Audio configuration / `AudioEngine` integration — add scene-specific ambience only if needed, without duplicating audio lifecycle logic.
- Any progress indicator, scene labels or navigation metadata — reflect the 11-scene experience accurately.

Use the current repository's actual patterns and names. Inspect before editing; do not replace working architecture simply to match this document.

---

## 4. Performance and Resilience Requirements

The experience is mobile-first. The closet must work on lower-powered Android devices as well as stronger devices.

- Load closet-specific assets progressively; do not block the opening scenes while loading the closet.
- Reuse already-loaded portrait assets instead of downloading duplicate copies.
- Keep textures and models appropriately compressed and sized.
- Use adaptive quality settings for particles, shadows, lighting and post-processing.
- Provide a graceful fallback if the closet model or an optional effect fails to load.
- Ensure scene exit disposes of scene-owned resources without disposing shared assets still used elsewhere.
- Respect reduced-motion preferences.
- Keep all final text readable at narrow mobile widths.
- Make swipe/touch interaction consistent with the existing InteractionManager and transition locks.
- The scene must not trap the visitor or prevent progression if an optional animation fails.

---

## 5. Phase Boundaries — Important

This update changes the **master creative direction and architecture**, not the immediate implementation scope.

### Phase 2 remains limited to the opening experience

Phase 2 should implement and validate only:

1. Awakening scene: pearl-white/lavender opening atmosphere and the initial particle reveal.
2. Welcome scene: particle gathering, welcome title, recurring butterfly motif, swipe invitation and the opening transition.
3. The interaction and transition behaviour required for these two scenes.
4. Responsive and performance behaviour for the opening experience.

Do not begin implementing Clock, Purple Dust, Forest, Lake, Portrait, Purple Pearl, Monument, Closet or Farewell during Phase 2.

### Later implementation

The Closet scene should be implemented in its proper later scene phase, after the Monument scene is ready, and before final integration of Farewell. The scene registry and architecture should already be designed to accommodate it.

---

## 6. Approval Recommendation

The foundation verification report is encouraging, but it is not a substitute for checking the current repository state and testing the experience in a real browser.

**Recommended decision: approve Phase 2 conditionally, after the architecture update is incorporated and the opening-scene scope is explicitly confirmed.**

Before implementation begins, ask the development agent to:

1. Read this architecture update and the existing project specification.
2. Inspect the current repository and preserve the verified foundation.
3. Confirm that the scene model can support 11 scenes and that Closet is ordered between Monument and Farewell.
4. Confirm that Phase 2 will touch only Awakening, Welcome and the minimum shared systems they require.
5. Identify the exact files it intends to modify before making changes.
6. Make no unrelated refactors, no later-scene implementation, and no invented binary assets.
7. Run TypeScript, lint and production build checks after implementation.
8. Report changed files, tests run, known limitations and any browser/device checks still outstanding.

Do not treat a successful build as proof that touch gestures, WebGL rendering, audio unlock and visual timing have been manually verified on a real mobile device.

---

## 7. Source-of-Truth Rule

This update supplements the existing project architecture. If an existing implementation detail differs from this document, inspect the repository and reconcile the difference deliberately. Do not silently discard verified work or rewrite the application.

The creative sequence, scene order, emotional intent and Phase 2 boundaries in this update are authoritative unless the project owner explicitly changes them.


---

# 8. Google AI Studio Prompt — Incorporate Update and Prepare Phase 2

Copy the prompt below into Google AI Studio after uploading this document.

## Prompt

You are continuing development of the existing **GIFTIE XO CLOSET — THE PURPLE PEARL** repository:

https://github.com/coachjam/giftie-xo-closet

I have supplied an architecture update that introduces **Scene 10 — Closet: The Memory Closet** and revises the experience to 11 scenes.

Your task is to incorporate this update into your understanding of the project and prepare the repository for Phase 2. Follow the instructions carefully.

### Part A — Understand and reconcile the architecture

1. Read this entire architecture update.
2. Inspect the existing repository and its current implementation before proposing or changing files.
3. Preserve the existing Next.js, React, TypeScript, React Three Fiber, Three.js, GSAP, Zustand and supporting architecture.
4. Treat the 11-scene sequence in this document as the current creative source of truth.
5. Confirm that Closet is positioned after Monument and before Farewell.
6. Identify all existing scene definitions, scene IDs, registrations, asset declarations, transition logic, loading logic, progress indicators and audio mappings affected by the new scene.
7. Do not assume a file or function exists merely because it is named in this document. Verify actual repository paths and implementation patterns.
8. Do not create fake model, image, audio or font binaries. Planned asset paths must remain declarations until real assets are supplied.
9. Do not rewrite or replace working foundation systems just to match a proposed structure. Reconcile differences deliberately.

### Part B — Report the architecture impact before editing

Before changing code, provide a concise but sufficiently detailed report containing:

- Your understanding of the revised 11-scene narrative.
- The exact current files that need updating to accommodate Closet.
- Any additional files that are genuinely necessary.
- How Closet will participate in scene registration, transitions, progressive loading, cleanup and performance management.
- Any conflicts between the supplied update and the current repository.
- Confirmation that Phase 2 will remain limited to Awakening and Welcome.

Do not begin Phase 2 implementation until this report is presented and the owner confirms the scope.

### Part C — Phase 2 implementation scope

Once the owner confirms, implement only the opening two scenes:

**Scene 1 — Awakening**
- Begin with the pearl-white and light-lavender atmosphere.
- Introduce subtle purple particles.
- Make the particles gather with deliberate, cinematic movement.
- Reveal the opening title through the particle formation.
- Establish the recurring glowing purple butterfly motif.
- Keep the scene visually rich but lightweight enough for mobile devices.

**Scene 2 — Welcome**
- Reveal the title: “WELCOME TO GIFTIE XO CLOSET”.
- Present a clear animated arrow or equivalent visual cue inviting the visitor to swipe or drag left.
- If the visitor does not interact, gently repeat or reintroduce the invitation after an appropriate idle interval.
- On swipe/drag, transition the scene smoothly to the left.
- Let the welcome typography rotate, scatter or dissolve into particles as part of the transition.
- Preserve touch, mouse and keyboard accessibility through the existing interaction architecture.

### Part D — Quality requirements

- Mobile-first; test narrow phone layouts and touch interactions.
- Respect reduced-motion preferences.
- Use adaptive quality settings and avoid excessive particles, shadows or post-processing on lower-powered devices.
- Avoid unnecessary dependencies.
- Avoid duplicated animation or interaction systems.
- Use the existing state store, scene manager, transition manager, asset manager and performance manager where appropriate.
- Ensure animations can be cancelled and cleaned up safely.
- Prevent double-triggered transitions and interaction races.
- Do not block the opening experience while later-scene assets load.
- Do not add unrelated navigation, conventional website sections or generic UI that conflicts with the cinematic storytelling concept.

### Part E — Strict exclusions

Do NOT implement any of the following in Phase 2:

- Clock
- Purple Dust
- Forest
- Lake
- Portrait
- Purple Pearl
- Monument
- Closet
- Farewell

Do not create these later scenes early, even as visual placeholders. Their architecture may remain registered or structurally prepared where it already exists, but their cinematic content is outside this phase.

Do not change the project's overall creative direction, replace the existing foundation, or perform broad refactors unrelated to the two opening scenes.

### Part F — Verification and final report

After implementation:

1. Run TypeScript checks.
2. Run ESLint.
3. Run a production build.
4. Run relevant automated tests.
5. Inspect for console errors, missing assets, broken scene transitions and lifecycle cleanup issues where tooling permits.
6. Clearly distinguish automated checks from manual browser/device testing.
7. Do not claim that mobile touch, WebGL rendering, audio playback or visual timing has been verified unless it was actually tested.

Return a final report with:

- Summary of what was implemented.
- Exact files created or modified.
- How Awakening works.
- How Welcome works.
- How swipe/drag and keyboard interactions work.
- Performance and accessibility measures.
- Tests run and their actual results.
- Known issues and limitations.
- Browser/device tests still required.
- Confirmation that no later scenes were implemented.

**Important:** The foundation verification pass has already addressed several engine integration issues. Inspect the current state and preserve those corrections. Do not reintroduce previously corrected races, lifecycle bugs, loading problems or audio synchronization issues.

Work in small, reviewable changes. The goal is a polished and reliable opening experience—not a rushed implementation of the entire website.
