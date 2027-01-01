# C3 Desert Pickup: original Blender cabin detail

Blender 4.3.2 authored static chrome radio surround, lower dash trim, pedal stems and ribbed rubber pedal faces. Car-space coordinates are metres, +X right, +Y up, +Z rear in Three.js/glTF. No external assets or packages.

Reproduce from this directory:

```sh
blender -b --factory-startup --disable-autoexec --python build_pickup_detail.py -- ./output
python3 pack.py ./output
```

The first command generates an editable `.blend` and `.glb` (924 triangles, three materials, 73,336 bytes in the authoring run). The second emits `packed.json` with three material groups: signed little-endian millimetre positions, signed normalized 16-bit normals, unsigned 16-bit indices. These rows are embedded in `pickupC3Details()` in `index.html`, using existing game materials and mesh batching; no runtime GLB loader or extra network dependency. Position error at most 0.5 mm. Source geometry is original. The generated binary files are not required to build or run the game.
