# Friend races: local test server

Private races by room code for 2 to 4 players. This server is for testing on your own machine only.
It is not hosted anywhere, it stores nothing, and it logs no addresses. AGENTS.md says no real servers
until Joey approves that step (roadmap step 3).

## Run it on one computer
```bash
cd server && npm install
```
```bash
node server/race-server.mjs
```
Serve the game from the repo folder (`python3 -m http.server 8765`) and open
`http://127.0.0.1:8765/` in two or more browser windows. The **👥 Race friends** button appears only
on a page served from this machine. One window makes a room; the others type its 4-letter code.

## Another device on the same Wi-Fi (testing only)
Start the server with `HOST=0.0.0.0 node server/race-server.mjs`, then open the game page on the
other device with `?server=ws://<this computer's address>:8787`. The other device opens the
game from this computer too (`http://<this computer's address>:8765/?server=ws://<address>:8787`). The page
honours `?server=` only when the page is served from this machine or a home-network address, so a shared
link to the public site cannot point players at a stranger's server.

## What the server decides
The server keeps the clock and the official distance of every car. A car can never be ahead of the
fastest drive the game allows on that track (full gas with the headset pedals, no boosts), and no car
moves further between two reports than its top speed allows for the time between them (with up to 6 s
saved for a network stall). A page that reports a move outside either limit is removed from the race.
A racer the server has not heard from for 10 s is out of that race ("no signal"). Finish order and times come from the server,
and every player gets the same results.

**Limit:** the server checks positions, not steering and pedals. A modified page that reports exactly
the fastest legal drive ties a perfect driver, and can edge one by about its own network delay
(round 2 review measured 23.72 s against 23.79 s at an 80 ms delay). To stop that, the server would have to run the driving
itself from each player's inputs.

## Tests
`cd server && node --test`, then with the game served on 8765: `node tests/online-race.cjs` and `node tests/online-lobby.cjs`.
