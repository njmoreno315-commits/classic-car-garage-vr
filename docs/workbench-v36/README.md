# Workbench art v36 (B02)
Original native Blender 4.3.2 meshes for Claude's v35 workbench tool callbacks. No downloaded assets or new runtime dependencies. Three glTF meshes sets, quantized positions 0.1 mm grid, normals signed int16, inline base64; one mesh per material. Exact source base #52 head e188e1af0d0c4fdbac55d2fe7726cddc340edc64, base index blob 05e32803ebcb641c116e3151154991e3e2580aa4. Tested output index blob b3ba8a3f41c3c7876d8f4efc2a77a347583b49af.
## Reproduce
From this directory, copy the exact v35 base index to base.html (not a current unrelated deployment). Run `blender -b --factory-startup --disable-autoexec --python build_tools.py -- output`, then `python pack.py`, `python integrate.py`, `node check.cjs`. Blender saves an editable .blend and 3 GLBs in output. These intermediate generated files are not needed at runtime. The packer validates indices and bounds. The local Node VM uses the game's actual bundled Three.js, not an approximation.
## Tests and scope
| Tool | Old triangles | New triangles | Old/new mesh counts |
|---|---:|---:|---:|
| Spray gun | 132 | 616 | 4/4 |
| Decal sheet | 204 | 644 | 4/4 |
| Wrench | 336 | 436 | 2/2 |
Total +1,024 triangles in the garage only, same 10 art meshes/material batches (not measured draw calls). All models within pad x ±0.20 m, z ±0.16 m and y 0–0.251 m; the paint cup stays below old 0.25 m height. Both inline scripts parse, all positions finite, pad/target/tag/menu scaffold unchanged. No runtime imports. Full Claude workbench test attempted; Chromium wrapper points to missing executable, so browser rendering, input, full regression and real Quest test remain pending. Claude to run workbench and regression on combined current main/C4/v35/v36 and compare actual garage/race draw calls; verify color/decals, low-row reach, labels and repair. Alder visual/priority review. No merge/deploy until Nick approves. v35 must be reconciled first; this is a stacked draft.