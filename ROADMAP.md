# Roadmap

Goal: a multiplayer classic car racing game for players 13 and up that earns revenue fairly.

## Steps
- [ ] 1. Driving feels good on a real Quest (v8 tested by Joey Dec 27: driving, steering and colors work. v9 fixes the hidden messages and the joystick. v15 fixes the v11 report: drifting while standing still, spinning collected cars, slowing down on full gas. Waiting for a retest)
- [ ] 2. Solo races, XP, decals with boosts, free chests, saved progress (v8)
- [ ] 3. Private races by room code, no chat. **Needs Joey: choose and pay for a server** (v20: rooms, races and a local test server are built, see `server/README.md`; nothing is hosted)
- [ ] 4. Accounts and progress stored online so it cannot be faked. **Needs Joey: privacy review**
- [ ] 5. Meta Horizon Store version with purchases: decals, paint, wheels, car packs, 7-Day Race Pass with double XP. **Needs Joey: store account and legal review**

Money rules: chests are always free. Paid items show exactly what you get. Paid boosts stay out of ranked races.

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
- [ ] Inside of the car: open up the blocks, working gauges, the driver's arms and hands on the wheel
- [ ] Real floor height in VR (found in the ruflo test run): ask the headset instead of guessing 1.5 m, without lowering the garage view
- [ ] Later release: manual gearbox option (Joey, Dec 31: nice to have, not needed)

## ChatGPT: design
- [x] Better decal art. Edit only the `DECAL_ART` drawings in `index.html` (canvas size 384 x 128)
- [x] Free chest model and an opening animation. Edit only the `chest3d` block
- [ ] Garage look that is obvious at first glance: lighting, wall color, floor, signs
- [ ] Race road scenery: finish line, crowd stands, desert town, sunset
- [ ] Easier to read decal shop and wall panel
- [ ] Store artwork: icon and cover image, original art only
