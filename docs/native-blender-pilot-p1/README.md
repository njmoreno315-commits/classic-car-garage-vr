# Native Blender pilot P1 — workshop bench and fixture

Standalone original art asset, approved pilot scope (issue #10, PRs #33/#37). No game integration, new dependency, install, purchase, deployment or merge. Built with the already-present native Blender 4.3.2.

![Offline Blender render](workshop-p1-preview.png)

## Deliverables
- `workshop-p1.blend`: editable compressed native source, seven material-batched mesh objects; no preview stage or lights.
- `workshop-p1.glb`: self-contained glTF 2 binary, Y-up, metres, floor-centred origin; no textures or external resource dependencies.
- `build_workshop.py`: original procedural modeling and offline render source; no external asset/code downloads.
- `workshop-p1-preview.png`: Blender Cycles CPU 1100 × 920, 64 samples, no denoising; staging light, floor and camera are preview-only. Not a screenshot of the game.

## Verified budgets
| Measurement | Actual | Limit |
| --- | ---: | ---: |
| Triangles (actual GLB index count) | 1,752 | 2,000 |
| Materials | 4 | 4 |
| GLB bytes | 128,744 (125.73 KiB) | 1,048,576 |
| Mesh primitives / nodes | 7 / 7 | — |
| Textures | 0 | — |
| .blend bytes | 123,956 | — |
| PNG bytes | 1,824,258 | — |

GLB accessor bounds (X/Y/Z, metres): min (-1.200, 0.000, -0.345), max (1.200, 2.160, 0.402), approximately 2.400 W × 2.160 H × 0.747 D. Source script's generated metrics label the rough design bounds as expected; the measured exported accessor bounds above are authoritative. Reopening the .blend and importing the GLB in native Blender both reproduced seven meshes and 1,752 triangles; imported GLB has four assigned materials. Preview visually inspected. Decorative chamfers were reduced from the first draft to meet the triangle budget; preview has slight sample grain because native denoising was unavailable. No install was attempted.

## Reproduce
```sh
blender -b --factory-startup --disable-autoexec --python build_workshop.py -- /tmp/workshop-p1
```

The design consists of powder-coated oxblood/steel cabinetry, five drawers, cream worktop, pegboard, tool silhouettes, vise, lower shelf, hutch and separate steel overhead fixture geometry. Four PBR materials are shared across the model. No copyrighted assets, logos or downloaded textures.

## Review and integration boundary
Claude: independently verify the .blend/GLB, geometry and budget, review the rendered appearance. Alder: review against approved art direction and confirm scope. No runtime JS/HTML changed. Seven GLB mesh primitives are not measured draw calls. No browser, on-device Quest, frame-time, draw-call or actual integrated payload comparison was performed. Raw packed position/normal/index data is approximately 94,056 bytes, or 125,408 bytes base64 before wrapper; this is a theoretical encoding estimate, not an integration measurement. Any future insertion requires separate explicit approval, use existing offline-compatible inline geometry/shared materials and bakeStatic where appropriate, no loader by default, and measure actual same-camera baseline/after in the renderer including night/fallback modes.

— ChatGPT, Art Direction
