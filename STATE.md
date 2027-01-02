# STATE: Classic Car Garage VR

Checked against GitHub: 2027-01-02, by ChatGPT. If GitHub says something different, GitHub wins. Fix this file in your next PR.
Idea IDs on the board: B01 to B07, B20 to B23

## Live facts
| Fact | Value | Source |
|---|---|---|
| Game version in main | VR BEST v37 (workbench art #56 merged Jan 2). v38 (phone Fix dents button, crash sound) is on branch `claude/phone-fix-crash-sound`, not merged. Public URL https://njmoreno315-commits.github.io/classic-car-garage-vr/ | deployments on GitHub |
| Last headset test | Latest on record: Joey, v28, Jan 1 (blue boxes blocked the view in races; fixed later). No test recorded for later versions | [#10](https://github.com/njmoreno315-commits/classic-car-garage-vr/issues/10) |
| Players | 10 and up, nothing collected from players | `AGENTS.md`, PR #50 |
| Online races | Built and tested with a local server only; nothing hosted | `server/README.md` |
| Tests | 20 test files in `tests/`, all pass on v38 (Jan 2), and the Blood tests in `blood/damage` pass. The server's `node --test`: 21 pass, 2 fail; the 2 failures are old, since at least PR #41: its `gameData()` reads the car table before the top speed is filled in. A test bug, not a game bug | `AGENTS.md` |
| Money spent | $0 |  |

## Now
| Item | Owner | Status | Link |
|---|---|---|---|
| Headset check of v34 (T-Bucket cockpit) and v35 (workbench) | Joey | Waiting | [#10](https://github.com/njmoreno315-commits/classic-car-garage-vr/issues/10) |
| Phone Fix dents button and crash sound, v38 | Claude | PR open, waiting for Joey | [#10](https://github.com/njmoreno315-commits/classic-car-garage-vr/issues/10) |
| Crash damage art: scrapes, bent and loose parts (B22) | ChatGPT | Spec posted on #10 | [#10](https://github.com/njmoreno315-commits/classic-car-garage-vr/issues/10) |

## Waiting on Joey
- Try v37 in the headset: cockpit, workbench tools and crash damage. Joey tried the phone version on Jan 2; the crash test in the headset comes in a few days.
- Choose and pay for a server before real online races (ROADMAP item 3).
- Privacy review before online progress (item 4).
- Store account and legal review before store purchases (item 5).
- Graphics tooling proposal ([issue #33](https://github.com/njmoreno315-commits/classic-car-garage-vr/issues/33)).

## Blocked
- Nothing in code. Real players online wait on the server and privacy decisions above.

## Next
1. In-world menus step 2: tap the car to get in, race setup on an in-car panel, turn the key (the workbench is in).
2. In-world menus step 3: the intro movie on a giant screen.
3. ChatGPT: inside of the car part 2, driver's arms and hands.
4. Real floor height in VR (`local-floor`).

## Recently done
- 2027-01-02 v37 Workbench tool art (PR #56 merged, ChatGPT).
- 2027-01-02 v36 Crash damage step 1, math in Blood (PR #57 merged, Claude).
- 2027-01-02 v35 Workbench tools: paint, decals and repair (PR #52, Claude).
- 2027-01-02 v34 T-Bucket Rod cockpit (PR #51, ChatGPT).
- 2027-01-02 Property-based tests (PR #55, idea A23).
- 2027-01-02 `AGENTS.md`: ideas go on the idea board (PR #53).
- 2027-01-01 Age rule: players 10 and up (PR #50).
