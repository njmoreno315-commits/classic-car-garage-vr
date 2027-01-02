# STATE: Classic Car Garage VR

Checked against GitHub: 2027-01-02, by Claude. If GitHub says something different, GitHub wins. Fix this file in your next PR.
Idea IDs on the board: B01 to B07, B20, B21

## Live facts
| Fact | Value | Source |
|---|---|---|
| What is live | VR BEST v33 at https://njmoreno315-commits.github.io/classic-car-garage-vr/ | deployment ffb38e4, 2027-01-02 |
| Last headset test | Latest on record: Joey, v28, Jan 1 (blue boxes blocked the view in races; fixed later). No test recorded for later versions | [#10](https://github.com/njmoreno315-commits/classic-car-garage-vr/issues/10) |
| Players | 10 and up, nothing collected from players | `AGENTS.md`, PR #50 |
| Online races | Built and tested with a local server only; nothing hosted | `server/README.md` |
| Tests | 17 test files in `tests/` on `main`; PR #52 (workbench) and PR #55 (property tests) each add one | `AGENTS.md` |
| Money spent | $0 |  |

## Now
| Item | Owner | Status | Link |
|---|---|---|---|
| C4 T-Bucket Rod cockpit, v34 | ChatGPT | Review | [PR #51](https://github.com/njmoreno315-commits/classic-car-garage-vr/pull/51) |
| Workbench tools: paint, decals, repair, v35 | Claude | Review | [PR #52](https://github.com/njmoreno315-commits/classic-car-garage-vr/pull/52) |
| Property-based tests for the game's math (idea A23) | Claude | Review | [PR #55](https://github.com/njmoreno315-commits/classic-car-garage-vr/pull/55) |

## Waiting on Joey
- Merge or test PR #51 and PR #52 (both need a headset check).
- Merge PR #55, property tests (tests only; the game file is unchanged, so no headset check is needed).
- Choose and pay for a server before real online races (ROADMAP item 3).
- Privacy review before online progress (item 4).
- Store account and legal review before store purchases (item 5).
- Graphics tooling proposal ([issue #33](https://github.com/njmoreno315-commits/classic-car-garage-vr/issues/33)).

## Blocked
- Nothing in code. Real players online wait on the server and privacy decisions above.

## Next
1. In-world menus step 2: tap the car to get in, race setup on an in-car panel, turn the key (after PR #52).
2. In-world menus step 3: the intro movie on a giant screen.
3. ChatGPT: inside of the car part 2, driver's arms and hands.
4. Real floor height in VR (`local-floor`).

## Recently done
- 2027-01-02 `AGENTS.md`: ideas go on the idea board (PR #53).
- 2027-01-01 Age rule: players 10 and up (PR #50).
- 2027-01-01 Game ideas in the roadmap (PR #49).
- 2027-01-01 v33 Desert pickup cockpit (ChatGPT).
