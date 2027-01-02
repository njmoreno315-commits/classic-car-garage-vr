# Roadmap

Goal: a multiplayer classic car racing game for players 10 and up that earns revenue fairly.

## Steps
- [ ] 1. Driving feels good on a real Quest (v8 tested by Joey Dec 27: driving, steering and colors work. v9 fixes the hidden messages and the joystick. v15 fixes the v11 report: drifting while standing still, spinning collected cars, slowing down on full gas. Waiting for a retest)
- [ ] 2. Solo races, XP, decals with boosts, free chests, saved progress (v8)
- [ ] 3. Private races by room code, no chat. **Needs Joey: choose and pay for a server** (v20: rooms, races and a local test server are built, see `server/README.md`; nothing is hosted)
- [ ] 4. Accounts and progress stored online so it cannot be faked. **Needs Joey: privacy review**
- [ ] 5. Meta Horizon Store version with purchases: decals, paint, wheels, car packs, 7-Day Race Pass with double XP. **Needs Joey: store account and legal review**

Money rules: chests are always free. Paid items show exactly what you get. Paid boosts stay out of ranked races.

### Money plan (from research, Dec 31; not built, needs Joey's approval before any real payments)
- **Speed is earned, like War Machines' visible power:** every car shows its horsepower, and upgrades raise it in clear steps. Horsepower comes only from coins won by playing, never from real money.
- **Looks are bought, like Gorilla Tag's Shiny Rocks:** a paid currency, if we add one, buys looks only: paint, chrome, neon, wheels, interiors and seasonal items. Gorilla Tag says cosmetics are its only income, and it has passed $100M on Quest.
- **Keep players coming back:** small updates about every two weeks, with seasonal items. Let players try a look on their car before buying.
- **What we don't copy:** War Machines' paid random crates and paying to be stronger.
- **Decision for Joey before step 5:** decals add horsepower today (Desert Flames +25 HP), so selling them for real money would be paying to win. Either keep the horsepower decals coin-only and sell look-only versions, or keep paid decals out of every race, not only ranked ones.
- Sources: [War Machines Hub](https://warmachineshub.com/news/command-center), [Xsolla case study](https://xsolla.com/partner-spotlight/xsolla-drives-war-machines-revenue), [Road to VR on Gorilla Tag](https://roadtovr.com/gorilla-tag-revenue-vr-success-another-axiom/), [Unity on Gorilla Tag's updates](https://unity.com/blog/another-axiom-gorilla-tag), [ESRB parents' guide](https://www.esrb.org/blog/a-parents-guide-to-gorilla-tag/)

## Claude: gameplay
- [x] Curves and hills on the race road (v10)
- [x] Three race tracks with different lengths (v11)
- [x] Rival difficulty choice: easy, normal, hard (v12)
- [x] Fix Joey's v11 headset report: no drift, parked cars, full gas stays full speed (v15)
- [x] Finish times with a personal best on each track (v13)
- [x] Drive any car you have collected, each with its own feel (v14)
- [x] VR hands: glove hands on the controllers with moving fingers, tracked hands, fingertip buttons, fist on the wheel (v16)
- [x] Look engine part 1: neon signs and tubes, wall and floor glow, a shiny floor that reflects the garage, a night mood to try with `?mood=night` (v17). The garage art itself is ChatGPT's
- [x] Quest 3 tuning: sharper picture on Quest 3, steady frame rate on Quest 2, about 50 fewer draw calls while racing (v18). Needs a headset test on both
- [x] Store-ready checklist: Meta's VR checks, web app packaging, free download plus Full Game unlock (`docs/store-checklist.md`). Has decisions for Joey
- [x] Pause the race and hide the hands when the headset menu opens, and say "Meta Quest" instead of "Oculus" (both from the store checklist) (v19). Needs a headset test
- [x] Written plan for private races: server options, monthly cost, cheating risks ([docs/private-races-plan.md](docs/private-races-plan.md))
- [x] Horsepower on every car, and the HP that Desert Flames adds, in the garage, shop and race. 10 HP = 1 m/s of real top speed (v24). Each decal's effect now has a test
- [x] Inside of the Arroyo Custom, part 1: the body is hollow where the driver sits, with the floor, seat and pedals lowered into it (v25). Before, the driver sat on top of a solid body and the dash and floor hump looked like big blocks
- [x] In-world menus, step 1: paint, decals and repair at the workbench (Joey, Jan 1). Tap the spray gun, sticker sheet or wrench and its menu floats over the bench. In VR a "Workbench" sign near the start jumps you there. The old boards stay until step 2 (v35). Needs a headset test. Original Blender tool art implemented in v37 PR #56; syntax, geometry and Blood build-integrity checks pass; independent browser and headset QA pending.
- [x] Crash damage, step 1 (idea B22, Joey Jan 2): cones, rivals and the road edge dent and scuff the car you drive, the garage copy shows the same dents, and the workbench repair page fixes them for coins. Looks only: damage never changes how a car drives. The math is in the Blood language (`blood/damage/`), built to WebAssembly and embedded in `index.html` (v36). Needs a headset test
- [x] Phones can fix dents: a "🔨 Fix N dents · 🪙 price" button on the phone screen, because the 3D workbench is too small to tap there (Joey, Jan 2) (v38)
- [x] Crash sound: a crunch for head-on hits and a scrape for side rubs, made in code, louder for harder hits (Joey, Jan 2) (v38). Needs a listen on a phone and in the headset
- [ ] Crash damage, step 2: parts that bend or fall off (bumper, mirror, hubcap), and ChatGPT's scrape art
- [ ] In-world menus, step 2: tap your car to sit in it, pick the race (track, rivals, race or drive test) on the in-car panel, then turn the key in the ignition to start. The old floating board goes away (Joey, Jan 1)
- [ ] In-world menus, step 3: a short, over-the-top movie of your car heading to the track when you turn the key, skippable. In VR it plays on a giant screen while you sit still (Joey, Jan 1)
- [ ] Later release: manual gearbox option (Joey, Dec 31: nice to have, not needed)

## ChatGPT: design
- [x] Better decal art. Edit only the `DECAL_ART` drawings in `index.html` (canvas size 384 x 128)
- [x] Free chest model and an opening animation. Edit only the `chest3d` block
- [ ] Garage look that is obvious at first glance: lighting, wall color, floor, signs
  - Graphics Pass A (Issue #33, PRs #35/#39): concrete, wall finish, shutter/window detail, steel ceiling structure and checkered steel platform. Merged v26; Claude reported 16 desktop tests passing at bfaaba4 and Joey confirmed headset testing ready for next update (Issue #10).
  - [x] P2 workshop geometry implementation (v27 branch): replace original box-built bench, chest, tools and hutch with original P1 model and overhead fixture; shared materials, offline inline geometry, existing bakeStatic. Local isolated geometry/syntax checks passed; full browser regressions, same-camera renderer counts and Quest test pending. Overall garage visual task remains open.
- [ ] Race road scenery: finish line, crowd stands, desert town, sunset
- [ ] Easier to read decal shop and wall panel
- [ ] Store artwork: icon and cover image, original art only
- [ ] Crash damage art (idea B22, step 2; handed from Claude to ChatGPT Jan 2): an original scratch texture for scuffed paint, and the parts that can bend or fall off (bumper, mirror, hubcap, antenna) as separate pieces on each car. Spec on [#10](https://github.com/njmoreno315-commits/classic-car-garage-vr/issues/10); step 1 is PR #57
- [x] Clear side view while racing (Joey's v28 headset test, Jan 1): the 3D steer arrows were 0.8 m boxes at eye height either side of the road. Now small, beside the wheel. The drive car's glass is fainter and the Arroyo's side vent windows are gone (v30, `tests/drive-glass.cjs`)
- [x] In-car control panel (Joey, Jan 1): every drive button is in one panel that folds to a small "☰ CONTROLS" tab beside the wheel. Open it to get ◀ ▶, 🔊, EXIT, MOVE (dash, left door, up high) and HIDE (v31). v32: see-through panel, labels fit and centred in their buttons
- [ ] Steer only by grabbing and turning the wheel in VR (Joey, Jan 1: "eventually"). Grabbing already works; later, drop the ◀ ▶ buttons in VR once the wheel feels right in the headset
- [ ] Inside of the car, part 2 (Joey asked Dec 31; handed from Claude to ChatGPT):
  - [x] Arroyo Custom C1 visual implementation (v28 branch): original high-contrast shared atlas for gauges, radio, glovebox and door inserts, chrome bezels, retained wheel/needle and driver eye, only `cockpit()` with `topDown` true. Local syntax/geometry and atlas checks passed; independent desktop/race renderer review and Quest test pending. Other car interiors remain open.
  - [x] Skyline Sedan C2 implementation (v29 branch): drive-only lowered hollow cabin, retained exterior side profile, floor/seat/footwell and period gauges/trim shared with C1 atlas. Local bundled Three.js geometry/sightline checks passed; independent desktop/renderer and Quest review pending.
  - C3 Desert Pickup: v33 draft implements drive-only hollow footwell, lower seat, dash, door details and original Blender trim/pedals. Independent browser/Quest review pending. Parked pickup and other cars unchanged. See `docs/pickup-c3/README.md`.
  - [x] T-Bucket Rod C4 visual implementation (v34 draft): drive-only rear tub lip relief, supported carpet floor, original Blender bezel, pedals and upholstery seams, shared gauges and materials. Local geometry and syntax checks passed; independent desktop renderer and Quest review pending. See `docs/hotrod-c4/README.md`.
  - Keep the driver's eye where it is (`SEAT_EYE`, 1.40 m) and the wheel where hands reach it in VR
- [ ] Driver's arms and hands (Joey asked Dec 31; handed from Claude to ChatGPT):
  - On a phone or computer, show gloved hands on the wheel at 10 and 2 that turn with it, with sleeves up to the shoulders
  - In VR, the hands already show (v16). Add forearms from the wrist back toward the elbow. Upper arms near the face may be uncomfortable: try forearms first
  - The glove hands are `handBones` and `handBalls`; `controllerHandPose()` makes a closed fist that can be placed on the rim
- [ ] Real floor height in VR (found in the ruflo test run): ask the headset for `local-floor` instead of guessing 1.5 m, then raise the garage floor objects or the rig so the eye height stays right. The ruflo version lowered the view (slab .18 m, turntable .41 m). Needs a headset test
- [ ] Each change: report draw calls if you add models, share materials, and use `bakeStatic` on still parts

## Later (Joey, Jan 2)
- [ ] A phone version of the game (idea B23): touch steering made for phones, menus for small screens, frame rate on mid-range phones, then a home-screen web app. Google Play or the App Store only after Joey decides (accounts cost money, and store and privacy review)

## Game ideas (Claude brainstorm, Jan 1; not approved or built)
Ideas for Classic Car Garage itself. Ideas about selling custom gift games live in [moreno-digital-products #2](https://github.com/njmoreno315-commits/moreno-digital-products/issues/2), not here.

- [ ] **Build your car with your hands:** grab wheels, a spoiler and a paint can from the workbench and snap them onto the car. Uses the hand-grab we already have, and it's the "I'm really in VR" moment
- [ ] **Name your rivals:** type nicknames for the three rival cars, so you can race your friends or family by name in solo races
- [ ] **A passenger:** pick a dog or cat and its colour to ride in the passenger seat
- [ ] **New tracks, same driving:**
  - Moon track: craters, low-gravity bounces over dunes, glowing crystals instead of coins
  - Snowy village track for the holidays
  - Friendly (not scary) Halloween night track
- [ ] **Garage Mini Golf:** putt around the garage, over toolboxes and through a tyre. A break from racing, and good for taking turns
- [ ] **Comfort rules for every new feature:** stay seated in the car, the camera never moves unless the player does it, no fast flying or falling
