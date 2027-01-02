# C4 T-Bucket Rod — original Blender details

Native Blender 4.3.2 authored the turned gauge bezel, satin-metal dash trim, ribbed pedal pads/stems and seat-back seams. Car-space metres: +X right, +Y up, +Z rear. No external assets or packages.

Reproduce from this directory:
```sh
blender -b --factory-startup --disable-autoexec --python build_hotrod_detail.py -- ./output
python3 pack.py ./output
```

The first command saves editable .blend and uncompressed GLB; the second emits packed.json. This run: 1,392 triangles, 3 materials, 3 primitives, GLB 103,404 bytes, 57,024 base64 characters; position error <=0.5 mm. Blender emitted a missing optional Draco library warning; normal uncompressed export and packing succeeded. The packed rows are embedded in hotrodC4Details() using the existing palette and bakeStatic. No extra runtime asset requests.

Local actual bundled THREE r186 construction (not WebGL): drive hot rod 49 meshes / 19 materials / 8 maps both versions; triangles 17,256 -> 21,300. Whole-car bounds and wheel/needle positions match. No change to geometry metrics for parked cars or other driven cars. Physical Quest and full renderer/browser checks pending. Original profile coordinates are reversed longitudinally by bodyFromProfile; the relieved lip is the rear edge, not the nose. Existing cream bench geometry and eye relationship retained.
