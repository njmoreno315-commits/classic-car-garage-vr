# Store-ready checklist: Meta Horizon Store

A written checklist only. No account, payment, app package or store page has been made.
Joey decides section 5 and approves every step that needs an account, money or player data.

Written Dec 28, 2026 for VR BEST v18. Meta changes its rules, so read the linked pages again before submitting.

**Short answer:** the game can go in the store as a packaged web app, and the store can sell a one-time "Full Game" unlock
in it. It is not ready yet. The biggest gaps are:

1. ~~The race keeps running when the headset menu is open.~~ Built in v19, waiting for a headset test.
2. The web address. Packaging needs a small file at the **top level** of the site, which this repository cannot provide.
3. No app details file, icon, store pictures or privacy policy yet.

## 1. Meta's VR checks

Meta calls these VRCs. **Ready** means the code does it, not that a headset test proved it.

### Required

| Check | What Meta wants | Today | To do |
|---|---|---|---|
| Functional.2 | A single-player game pauses when the headset asks | Built in v19: the race, clock and sound stop, "Paused" shows, then 3-2-1 and on. Passes in a desktop test | Headset test |
| Input.4 | With the menu open, hide hands and ignore controllers | Built in v19, passes in a desktop test | Headset test |
| Performance.1 | Holds the refresh rate (72 per second) | Asks for 72 and lowers quality when late (v18) | Joey reads the fps on Quest 2 and Quest 3 |
| Performance.3 | VR picture within 4 seconds, or a loading sign | Not measured on a headset | Time it. Add a loading sign if slow |
| Functional.1, .3 | No crashes, and nobody gets stuck | Tests pass. Hold B/Y leaves a drive | One 45-minute headset session |
| Functional.4 | No lost progress | Saved on the headset only. Clearing browser data erases it | Check that a packaged app keeps its save. Online saves are roadmap step 4 |
| Functional.5, .9 | Follows the head; view can be reset | Ready: a stick click re-centers the seat, B/Y returns to the start spot | Also test Meta's own reset button |
| Functional.12 | Works for each user of a shared headset | Unknown | Test with two accounts on one Quest |
| Input.7 | Switching between controllers and hands | Built in v16, passes in a desktop test | Headset test |
| Input.8 | Meta's own hand gesture does nothing in the game | Unknown | Headset test, both hands |
| Security.2 | Ask only for permissions we need | Ready: asks only for optional hand tracking | Keep it so when packaging |
| Tracking.1, .2 | Store page says how you play | Seated driving, standing garage | Choose "sitting" and "standing"; list controllers and hands |
| Functional.6, Asset.6 | No other brands of headset | Ready. The page says "Meta Quest" since v19 | Nothing |
| Privacy.1 to .5 | A public privacy policy: what is collected, why, how to delete it | **Missing** | Joey approves the text. Today the game itself sends nothing |
| Publishing.1 to .8 | Working website, honest name and description | Website works | Write the store text |
| Packaging.1 to .6 | Signed, 64-bit, under 1 GB | Not packaged. The game is 1.4 MB | Section 2 |

Ads checks do not apply because the game has no ads. Streaming checks do not apply either.

Private races are different: Meta exempts multiplayer from pausing. The other cars keep going, but Input.4 still applies.

### Recommended, worth doing

- **Playable without sound** and **legible text**: check on a headset. ChatGPT has "easier to read" panels on its list.
- **Not color only**: check that race results and locked cars are clear without color.
- **One-handed play**: the gas and brake are on different hands today. Consider a one-hand option.
- **Grab with the grip, not the trigger**: ready, the wheel already works this way.
- **Turn without moving your head**: ready, the right stick turns.
- **Ownership check** (Security.1): only needed if the app itself costs money. Ours is free.

## 2. Packaging the web app

Meta's supported way is a tool called Bubblewrap. It wraps the website in a small Android app that opens the live site.
**Once released, a merge to `main` could reach store players right away**, so a separate release site is safer.

| Step | Who | Notes |
|---|---|---|
| App details file (`manifest.webmanifest`) with name, colors, start address and icon | Claude, after the icon exists | Harmless on the current site |
| Icon, 512 x 512, square corners, not see-through | ChatGPT | In the "Store artwork" item |
| Go straight into VR when opened from the store | Claude | Meta asks for no flat start page first. The website keeps its button |
| Choose the web address | **Joey** | See below |
| Work offline | Claude, optional | The game loads nothing from other sites, so this is a small job |
| Build and sign the app | Claude and Joey | Joey keeps the signing key and password safe, **never in this public repository**. Without it, updates are not possible |
| Test the packaged app on Quest 2 and 3 | Joey and his son | Before anything is submitted |

**The web address problem.** Android needs a file at the top of the site: `https://<site>/.well-known/assetlinks.json`.
Our game lives in a sub-folder (`njmoreno315-commits.github.io/classic-car-garage-vr/`), so a file here ends up in the
wrong place. Two ways to fix it:

- **A. A free second repository** named `njmoreno315-commits.github.io` that holds only that file. Costs nothing.
- **B. Our own web address**, for example `classiccargarage…`. A small yearly fee. Looks better, and moving hosts later
  does not break the store app.

Option B is better before a public release. Changing the address later loses progress saved in the browser, so
choose **before** many people play.

## 3. Free download plus Full Game unlock

Meta supports this. Store web apps sell through Meta's payment window. The game never sees a card number.

- **"Full Game" is a one-time item** that stays owned ("durable"). The game asks the store on each start what is owned,
  so it comes back after a reinstall.
- Payments only work in the app installed from the store, not on the website.
- Meta's web payments have **no subscriptions**. The planned 7-Day Race Pass would be an item bought again each time.
  It must not renew by itself.
- Meta must approve a data-use form before real customers can buy.
- Meta's fee: usually reported as **30%**. I could not confirm it on a Meta page. Joey will see it in his agreement.
  At 30%, a $9.99 sale leaves about $6.99 before tax.
- Payouts start at $100, by the middle of the next month. Until then the money carries over.

**A suggested split** (Joey decides, nothing is locked today):

| Free | Full Game |
|---|---|
| Garage, repairs, paint, Arroyo Custom | Every car, still unlocked by playing |
| The short track, all three rival levels | All tracks |
| Decals, XP and free chests | Same, no better odds |

**Fair-play rules**

- Chests stay free and coins are never sold. Meta does not allow paid random items for players under 18, and our players
  start at 13. If coins were for sale, coins that buy boosts would also mean paying to win.
- Paid boosts stay out of ranked races.
- Show the price and exactly what you get before Meta's payment window opens.

**A weak point:** the code is public and runs on the headset, so a skilled person can unlock everything on the website.
For a first release that is acceptable. A real lock needs a server check, which belongs with accounts (roadmap step 4).
If the free website stays open, it should match the free version, or nobody needs to buy.

## 4. Store page

From Meta's art rules. All are PNG and must be original art with no real car brands.

| Picture | Size |
|---|---|
| Icon | 512 x 512 |
| Hero cover | 3000 x 900 |
| Cover: landscape, square, portrait | 2560 x 1440, 1440 x 1440, 1008 x 1440 |
| Small landscape | 1080 x 360 |
| Logo, see-through background (optional) | up to 9000 x 1440 |
| 5 screenshots of real gameplay, no added text | 2560 x 1440 |
| Trailer | 30 seconds to 2 minutes |

Covers show the game's name and nothing else: no slogans. The mood-board pictures on issue #10 are other companies' games
and can never be used.

**Age group:** players are 10 and up (Joey, Jan 1 2027), so the store listing needs Meta's age group that includes ages 10 to 12, not "Teens and Adults" (13+). Check the group's exact name and its extra rules in Meta's developer policy before submitting. The person who owns the store account certifies it.

## 5. Decisions for Joey

1. **Web address:** free second repository, or our own address? Suggested: our own address before release.
2. **Free and paid split:** is the table in section 3 right?
3. **Price** for Full Game.
4. **The website after release:** keep it as the free version, or for testing only?
5. **Store account:** who owns it? Meta checks the owner's photo ID, or business papers, before anything can be published.
   Joey does this himself and never shares the ID here. The payment and tax forms can wait until something is for sale.
6. **Legal help:** have someone qualified read the privacy policy and store terms. This checklist is not legal advice.

## 6. Order of work

1. Done in v19: pause and hide hands when the headset menu opens, and "Meta Quest" instead of "Oculus".
2. Joey's headset retest, including the checks marked "headset test" above.
3. Icon and cover art (ChatGPT, started by Joey).
4. App details file and going straight into VR (Claude).
5. Joey: web address, store account, privacy text.
6. Package, then test privately on the family's Quests.
7. Full Game unlock, tested with Meta's test purchases first. **Only after Joey approves payments.**
8. Submit. Meta suggests two weeks before the wanted date on one page and four to five weeks on another. Plan for five.

## Sources

Read Dec 28, 2026. Several were saved copies from September and October 2026.

- VR checks: https://developers.meta.com/horizon/resources/publish-quest-req
- Pausing: https://developers.meta.com/horizon/resources/vrc-quest-functional-2/
- Menu open: https://developers.meta.com/horizon/resources/vrc-quest-input-4/
- Common failures: https://developers.meta.com/horizon/resources/publish-common-vrc-failures/
- VR web apps: https://developers.meta.com/horizon/documentation/web/pwa-webxr/
- Packaging: https://developers.meta.com/horizon/documentation/web/pwa-packaging/
- Where the site file goes: https://developer.android.com/training/app-links/configure-assetlinks.md
- Purchases in web apps: https://developers.meta.com/horizon/documentation/web/ps-iap/
- Setting up items for sale: https://developers.meta.com/horizon/resources/add-ons-setup/
- App rules, including random items: https://developers.meta.com/vr/policy/app-policies/
- Payouts and tax: https://developers.meta.com/horizon/faqs/financial-faq/
- 30% fee (not a Meta page): https://stack127.com/platform-fees/apps-and-software
- Store pictures: https://developers.meta.com/horizon/resources/asset-guidelines/
- Age groups: https://developers.meta.com/horizon/policy/age-groups/
- Owner check: https://developers.meta.com/vr/policy/developer-verification/ and https://developers.meta.com/horizon/resources/publish-organization-verification-admin/
- Submitting: https://developers.meta.com/horizon/documentation/web/pwa-submit-app/ and https://developers.meta.com/horizon/faqs/
