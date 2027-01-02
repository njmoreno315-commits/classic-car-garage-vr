# Working on Classic Car Garage VR

Read `ROADMAP.md` first. It says what to do next and who does it.

**Roles:** Claude does gameplay, controls, performance and tests. ChatGPT (Codex) does design and visual quality. Alder reviews. Joey decides and approves every merge.

**Each time you are asked to work**
1. Read `STATE.md` (where the game stands now), then check open pull requests and recent comments, so you do not repeat or overwrite someone's work. If `STATE.md` is out of date, fix it in your PR.
2. Fix review comments on your own open pull request first.
3. **Claim before you build.** One owner per item. Post a comment on the coordination issue (#10) that starts with `**Claiming:**` and names the item and your branch. An item claimed there in the last 2 hours, or already covered by an open pull request or a branch pushed in the last 2 hours, is taken: pick another or wait.
4. If nothing needs fixing and you have fewer than 4 open pull requests, take the first unchecked item in your list in `ROADMAP.md`. At 4, stop and wait for Joey to review.
5. Keep it small: one item, one branch (`claude/...` or `chatgpt/...`), one pull request. Branch from the newest open gameplay branch, or `main` if there is none.
6. In the pull request say what changed, how to see it, what you tested and what you did not. Tick your item in `ROADMAP.md` and update `STATE.md` in the same pull request.
7. If you need something from the other agent, say so in a comment on the coordination issue.
8. Put any new idea (for this game or anything else) on the shared idea board, [moreno-digital-products #3](https://github.com/njmoreno315-commits/moreno-digital-products/issues/3), with a new ID (Joey, Jan 2 2027). Game tasks still go in `ROADMAP.md` once agreed. How the team works overall: `moreno-founder-os/brain/README.md`.

**Rules**
- Never merge, and never push to `main` or to the other agent's branch.
- Players are 10 and up (Joey, Jan 1 2027). Ages 10 to 12 play on a Quest 2 or 3 with a Meta account their parent sets up and manages. The parent is the customer.
- Collect nothing from players: no accounts, analytics, names, photos or voices, unless Joey approves it after a privacy review.
- No chat, no ads, no chests that cost money.
- Original cars and art only. No real logos, brands or badges.
- Do not rename or remove a car without Joey's approval. Arroyo Custom vs Thunder Kustom is still his decision.
- No real payments, accounts, servers or collection of player data until Joey approves that step.
- Keep Quest performance: share materials, bake static parts with `bakeStatic`, and report draw calls if you add models.
- Never say something works in a headset until Joey or his son has tried it.

**Tests:** serve the folder on port 8765, then run `node tests/custom-car.cjs`, `node tests/vr-controls.cjs`, `node tests/race.cjs`, `node tests/best-times.cjs`, `node tests/drive-cars.cjs`, `node tests/headset-fixes.cjs` and `node tests/vr-hands.cjs`, `node tests/look-engine.cjs`, `node tests/quest-tuning.cjs`, `node tests/menu-pause.cjs`, `node tests/online-race.cjs`, `node tests/online-lobby.cjs`, `node tests/vr-session.cjs`, `node tests/store-ready.cjs`, `node tests/offline.cjs`, `node tests/horsepower.cjs`, `node tests/workbench.cjs`, `node tests/properties.cjs`, `node tests/crash-damage.cjs` (needs Playwright; a failing property prints its smallest failing input and a `PROP_SEED` to replay it), and `cd server && npm install && node --test` for the friend-race server.

**Blood code:** the crash damage math is in the Blood language, in `blood/damage/main.blood` (Blood 0.0.30, pinned; install with the official installer from https://github.com/anomalyco/blood, $0). After changing it, run `node blood/build.mjs`: it runs the Blood tests, builds WebAssembly and embeds it in `index.html` (the game stays one file). `node blood/build.mjs --check` checks that `index.html` holds the build that `blood/damage/BUILD.txt` describes. You need Blood only to change that file; the game and every test run without it. Drawing stays in JavaScript and three.js. `tests/crash-damage.cjs` keeps a JavaScript copy of the math and checks Blood against it, so change both together.
