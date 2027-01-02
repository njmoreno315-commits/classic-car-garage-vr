# Blood code for the game

The game's heavier math is written in [Blood](https://github.com/anomalyco/blood) (idea A23, adopted
Jan 2, 2027), built to WebAssembly and embedded in `index.html`, so the game stays one file and
works offline. Drawing stays in JavaScript and three.js.

| Folder | What it does |
|---|---|
| `damage/` | Crash damage (idea B22): where a hit dents, how far each point of the body moves, how the light tilts into a dent, scuffed paint, the repair price, and cutting the body into small triangles so it can bend |

## Changing it

1. Install Blood 0.0.30 (free) with the official installer from the Blood repository. The version is pinned; `build.mjs` refuses another.
2. Edit `damage/main.blood`. Run `blood test` in `damage/` (add `--seeds 300` for more random cases).
3. Run `node blood/build.mjs` from the repository root. It runs the tests, builds the WebAssembly, puts it in `index.html` and writes `damage/BUILD.txt`.
4. Change the JavaScript copy of the math in `tests/crash-damage.cjs` to match, and run that test.

You don't need Blood to play the game or run any test. `node blood/build.mjs --check` checks that
`index.html` holds the build `BUILD.txt` describes.

## What the game passes in

A dent is 9 numbers in the car's own coordinates (front is −z, right is +x, up is +y):
where it hit (x y z), which way the metal was pushed (x y z, length 1), depth and reach in metres,
and scrape 0 to 1. A car keeps at most 12 dents (`state.damage[kind]`, saved with the game).
Arrays go in as a pointer and a length; `bloodCall()` in `index.html` does the copying.
