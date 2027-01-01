# Plan: private races by room code

A written plan only. Nothing here is built, and no server or account has been set up or paid for.
Joey decides which option to use, pays for any server, and approves the privacy step before anything goes online
(AGENTS.md: "No real payments, accounts, servers or collection of player data until Joey approves that step.").

Written Dec 28, 2026 for VR BEST v14.1. Prices were checked online that day. They change, so check the provider's
pricing page again before paying.

## 1. What a private race is

- One player taps **Create room** and gets a code such as `KTRW7P`. Friends type the same code on their Quest and join the
  same race. Up to **4 players**. Empty places are filled with the computer rivals that race today.
- **No chat, no voice, no free-text names.** Each player gets a preset name like "Blue Racer 7" and a car color. Friends share
  the code in person or by text message, outside the game.
- A race runs exactly like today: countdown, same track, same finish line. A results board shows places and times.
- Each player drives the car they picked (v14). Each player keeps their own best times (v14.1).

## 2. What the game needs from a server

The game runs entirely on the player's Quest today. A private race needs one small program online that:

1. Makes a room code and keeps the room open while people are in it. It deletes the room when the room is empty or
   30 minutes old.
2. Starts everyone's countdown at the same moment.
3. Passes each car's position to the other players about **10 times a second**. That is a few hundred bytes per update.
4. Checks the positions for cheating (section 5), decides the finish order, and sends the results.

Amount of traffic for one 4-player race of about 90 seconds: about 4 × 10 × 90 = **3,600 messages in**, plus the same
messages sent back out. That is very little. Family use is a few races a day; even 1,000 races a month is only
3.6 million messages.

## 3. Server options

| Option | What it is | Monthly cost for this game | Good | Bad |
|---|---|---|---|---|
| **A. Cloudflare Workers + Durable Objects** (recommended) | One small "room object" per race, using WebSockets | **$0 to start, then $5/month** (Workers Paid minimum) | Very cheap. Rooms appear and disappear by themselves. Fast worldwide. No machine to look after. | Cloudflare's own tools and code style to learn. |
| B. Colyseus Cloud | A ready-made game-room server (Node.js) | **From $15/month** per location; no free plan | Built for exactly this: rooms, state sync, matchmaking. | Costs more for a small game. One region per $15. |
| C. Your own small server on Fly.io | Run our own Node.js room server on a tiny machine | **About $2.19/month** for the smallest machine (256 MB), plus traffic | Cheap and fully ours. | We have to keep it updated and running, and fix it when it crashes. |
| D. Supabase Realtime | A database with "broadcast channels" | **$0** (200 connections), Pro **$25/month** | Easy to start. | Not a game server: harder to check for cheating on the server. |
| E. Photon Realtime | A big commercial multiplayer service | Free 20-player plan is for **development only**. Paid plans are reported from about **$95/month** for 500 players. | Proven in many VR games. | Expensive. Made mostly for Unity, not for browser WebXR. |
| F. Peer to peer (WebRTC) | Quests connect directly to each other | Nearly $0, but still needs a small server for joining and sometimes a relay | No game server. | Cheating is easy because no one checks. Some home and school networks block it. |

### Cost estimate for option A

Cloudflare's paid plan is a **$5 a month** minimum. It includes 1 million requests (WebSocket messages count as
requests) and 400,000 GB-seconds of running time. Extra is $0.15 per million requests and $12.50 per million GB-seconds.
Cloudflare's docs also describe a free plan for this kind of object, with daily limits.

| Use | Messages in a month | Cost |
|---|---|---|
| Family testing, ~5 races a day | ~0.5 million | $0 on the free plan, or $5 |
| 1,000 races a month | ~3.6 million | about $5.40 |
| 10,000 races a month | ~36 million | about $10.25 |

Running time is tiny: one room uses about 11 GB-seconds per race. The **WebSocket Hibernation API** stops billing time
while a room is waiting in the lobby, and we should use it.

**Recommendation: option A.** Start on the free plan for testing with Joey's family. Move to the $5 plan before friends
outside the family use it. If Cloudflare becomes hard to work with, option C (Fly.io) is the cheap fallback, and the
room code would mostly carry over.

## 4. How it fits the current game

- **Same web page.** The game stays a single page on GitHub Pages. It talks to the room server over a secure WebSocket
  (`wss://`), which the Quest Browser supports.
- **Other players are "ghost" cars at first.** Human cars pass through each other. Bumping between humans with network lag
  causes arguments and odd jumps, so it waits until later. Computer rivals still bump like today.
- **Smooth movement.** Other players' cars are drawn about 0.1 s behind, sliding between updates so they never jump.
- **VR first.** Create room / Join room buttons go on the garage control panel. Joining uses a big 3D letter pad
  you point at, plus the on-screen keyboard on a phone or PC.
- **Rewards.** For the first version, private races give XP but **no coins and no chests**. Coins can still be edited on
  the player's own device, and that stays true until roadmap step 4 (accounts) exists. With no coin prize, there is
  nothing worth cheating for.

## 5. Cheating risks and what stops each one

Anyone can open a web game's code and change it, so **the server must not trust what a Quest says**. It checks:

| Risk | What could happen | What stops it |
|---|---|---|
| Speed hack | A changed game drives at 200 mph | The server knows each car's top speed (v14 `CAR_SPECS` + boosts + draft). Moves faster than that are clamped, and a player who does it over and over is removed from the room. |
| Teleporting | A position jumps straight to the finish | The server rejects any move longer than top speed × time since the last update. |
| Fake finish time | A player sends "I finished in 5 seconds" | The server times the race with **its own clock** and decides the order itself. A player cannot send a finish time. |
| Room code guessing | A stranger guesses a code and joins kids' races | 6 characters from 31 letters and numbers is about 887 million codes. Too many wrong guesses from one connection gets it blocked for a while. Rooms close after 30 minutes. The person who made the room can remove a player. Codes skip vowels so they never spell words. |
| Bad names | Rude player names | No typing names: each player picks from a preset list. |
| Flooding | A changed game sends 1,000 messages a second | More than 20 messages a second from one player gets the extra dropped. Repeat offenders are disconnected. |
| Fake rewards | Editing coins or levels | Private races pay no coins in version one. Real protection needs accounts (roadmap step 4, needs Joey's privacy review). |
| Lag "cheating" | A player with a slow connection appears to jump ahead | Ghost cars (no bumping between humans), and the server's clock decides the finish. |

## 6. Privacy and safety (players are 10 and up)

- Players aged 10 to 12 make online play a children's-privacy question (US law: COPPA), because the host sees IP addresses. Before private races go public, a privacy lawyer checks this plan (Joey decides and pays).

- No chat, no voice, no free-text names, no photos, no friend lists.
- The room server keeps rooms **in memory only** and keeps no record after a race.
- It stores no names, emails or accounts.
- Cloudflare (or any host) sees players' IP addresses to deliver messages, and may keep them in its own logs. A short
  privacy note in the game should say so before it goes public. **Joey reviews this step.**
- Room codes travel outside the game, so friends share them like a phone number. A short note on the join screen
  explains this.

## 7. Steps to build it, after Joey approves

Each step would be one small pull request, as AGENTS.md says.

1. **Room server** in a new `server/` folder: create/join/leave, 6-character codes, countdown, position relay,
   speed and teleport checks, and results. Tested on this machine with Cloudflare's local test server and no account.
2. **Game side, behind a switch**: a network module, ghost cars for other players, the Create/Join buttons, the letter pad,
   and the results board. Tested with two browser tabs in Playwright, and with a fake cheating client that the server
   must reject.
3. **Joey creates the Cloudflare account** and runs the deploy command with Claude's help. Only Joey's account and payment
   method are used.
4. **Family test on Quests**: two headsets in the same house, then one in another house.
5. Bumping between human cars, more tracks for rooms, and a "rematch" button come later.

Rough size: steps 1 and 2 are each about as big as the v11 three-track update.

## 8. Joey's decisions (Dec 28, 2026)

1. Server: **option A**, Cloudflare Workers + Durable Objects.
2. Room limit: **4 players** to start.
3. Prizes: **XP only** in version one. Coins may come later, once secure accounts exist, and need their own approval.
4. **Ghost cars first**: no bumping between human cars.
5. The Cloudflare account is created **only when step 3 is reached**, starting on the free plan.

These approve the design only. Paid services, going live, collecting player data and creating accounts each still need
Joey's approval. Building starts with local testing, in separate pull requests.

## Sources (checked Dec 28, 2026)

- Cloudflare Durable Objects pricing: https://developers.cloudflare.com/durable-objects/platform/pricing/
- Cloudflare Workers pricing ($5 minimum): https://developers.cloudflare.com/workers/platform/pricing/
- Durable Objects on the free plan: https://developers.cloudflare.com/changelog/2025-04-07-durable-objects-free-tier
- WebSocket Hibernation API: https://developers.cloudflare.com/durable-objects/api/websockets
- Colyseus Cloud pricing: https://colyseus.io/pricing and https://docs.colyseus.io/cloud/pricing-billing
- Fly.io pricing: https://fly.io/pricing and https://fly.io/pricing-update/
- Supabase Realtime limits and pricing: https://supabase.com/docs/guides/realtime/limits and https://supabase.com/docs/guides/realtime/pricing
- Photon pricing: https://doc.photonengine.com/photon/current/pricing (paid figures are from a third-party price list,
  https://toolradar.com/tools/photon-engine/pricing, and were not confirmed on Photon's own page)
