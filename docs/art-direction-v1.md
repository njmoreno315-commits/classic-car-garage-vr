# Art Direction v1 — visual benchmark proposal

Joey approved original concept-art development on Dec 31, 2026. This is a **documentation-only art direction proposal**, not a game screenshot, model, or a commitment to photorealism on Quest. Current car choices, names and gameplay stay intact. The concept is a fictional interpretation; the cars are silhouettes/material references, not replacement assets. Use only original logo-free geometry and art.

![Original four-view concept board](art-direction-v1.png)

| Panel | Target | Quest translation |
| --- | --- | --- |
| Top left — garage | Warm industrial daylight, concrete block walls, steel and charcoal-red accents, organized tools, steel turntable with checkered outer ring | Procedural/baked surface detail; shared static mesh/material batches; open paths and readable interactions |
| Top right — exterior | Believable long-low custom silhouette, maroon paint, chrome and cream accents, plausible wheel scale | Distinct original body profiles, controlled subdivisions, baked normals and shared environment reflections, efficient wheel geometry; preserve current vehicles |
| Bottom left — cockpit | Visible scenic horizon, cream upholstery, analog gauge readability and gloved hands | Correct seat/steering geometry and VR reach, no intrusive arms or dashboard occlusion; use existing working gauge/control logic and accessible contrast |
| Bottom right — road | Clear road, layered Arizona-style mesas, saguaros, warm sunlight, coherent service town | LOD/instancing for scenery, baked lighting and texture atlases, comfortable curves, no obstructing racing/visibility |

## Review gates
1. Joey and team review concept, resolve differences from existing car models and choose priority. Each material implementation needs explicit same-plan agreement.
2. Use the existing Three.js workflow for first passes; Blender and other tooling remain read-only audit candidates (Issue #33). Separate explicit approval for any installation/execution, cost or external connection.
3. Each visual pass should document unchanged controls/choices, compare same-camera desktop before/after, measure real draw calls/triangles/textures/frame timing, and test daytime/night/fallback. Target stable 72 Hz on actual Quest (13.89 ms frame budget) subject to Joey's headset test. No desktop-only claim of headset performance.
4. No merge, deploy, purchase, external uploads, employer resources, or new dependencies without Joey authorization. #35 checkered ring revision remains its own confirmation and PR. This board is reference only; not loaded at runtime.

Source: original ChatGPT image generation, Dec 31, 2026. No external artwork supplied. Color/shape choices are proposed, not a change to car selections. See [Issue #33](https://github.com/njmoreno315-commits/classic-car-garage-vr/issues/33) and [PR #35](https://github.com/njmoreno315-commits/classic-car-garage-vr/pull/35).
