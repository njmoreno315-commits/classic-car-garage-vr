// node --test (from server/). Room rules for private races.
import test from "node:test";
import assert from "node:assert/strict";
import { Rooms, MAX_PLAYERS, COUNTDOWN_MS, TRACKS, speedCap, SLACK_M, LAG_MS, timeLimitMs, CODE_CHARS, fastest, legalDist } from "./rooms.mjs";

function seeded(seed = 1) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647); }
function racing(n = 2, track = "sprint") {
  const R = new Rooms({ random: seeded(7) });
  const { room } = R.create(1, { car: "kustom", paint: 3, track });
  for (let i = 2; i <= n; i++) assert.ok(R.join(i, room.code, { car: "kustom" }).room);
  R.start(1, 0); R.tick(room, COUNTDOWN_MS);
  return { R, room, t0: room.startAt };
}
// honest driving: every player reports at 15 Hz, speeding up from the start like the game's keyboard model toward its own target speed
function drive(R, room, speeds, { until = 1e9, skip = () => false, cheat = {} } = {}) {
  let t = room.startAt, end = null;
  while (!end && t < room.startAt + until) {
    t += 66;
    for (const [id, p] of room.players) {
      if (!p.on || skip(id, t)) continue;
      const want = speeds[id - 1]; p.sv = (p.sv || 0) + (want - (p.sv || 0)) * Math.min(1, 0.066 * .5); p.sd = (p.sd || 0) + p.sv * 0.066;
      const claimed = cheat[id] ? cheat[id](t - room.startAt) : p.sd;
      R.report(id, { d: claimed, x: 0, v: p.sv }, t);
    }
    end = R.tick(room, t);
  }
  return end;
}

test("codes: 4 letters from the clear alphabet, unique among live rooms", () => {
  const R = new Rooms({ random: seeded(3) }), seen = new Set();
  for (let i = 1; i <= 300; i++) { const { room } = R.create(i, {}); assert.match(room.code, new RegExp(`^[${CODE_CHARS}]{4}$`)); assert.ok(!seen.has(room.code)); seen.add(room.code); }
  // a random that always repeats still never hands out a used code twice
  const S = new Rooms({ random: () => 0 }); S.create(1, {}); assert.throws(() => S.create(2, {}), /no free room code/);
});

test("join: up to 4, a 5th is refused, a started race is refused, bad codes are refused", () => {
  const R = new Rooms({ random: seeded(5) });
  const { room } = R.create(1, {});
  for (let i = 2; i <= MAX_PLAYERS; i++) assert.ok(R.join(i, room.code.toLowerCase(), {}).room, "codes are not case sensitive");
  assert.match(R.join(5, room.code, {}).error, /full/);
  assert.match(R.join(6, "ZZZZ", {}).error, /No room/);
  assert.deepEqual(R.lobbyView(room).players.map(p => p.slot), [1, 2, 3, 4]);
  R.start(1, 0);
  const B = new Rooms({ random: seeded(9) }); const b = B.create(1, {}).room; B.join(2, b.code, {}); B.start(1, 0);
  assert.match(B.join(3, b.code, {}).error, /already started/);
  assert.match(R.create(2, {}).error, /already in a room/);
});

test("start: only the host, only with 2+ players, countdown then racing", () => {
  const R = new Rooms({ random: seeded(2) });
  const { room } = R.create(1, {});
  assert.match(R.start(1, 0).error, /at least 2/);
  R.join(2, room.code, {});
  assert.match(R.start(2, 0).error, /Only the player/);
  assert.ok(R.start(1, 1000).room); assert.equal(room.state, "countdown"); assert.equal(room.startAt, 1000 + COUNTDOWN_MS);
  R.tick(room, 1000 + COUNTDOWN_MS - 1); assert.equal(room.state, "countdown");
  assert.equal(R.report(2, { d: 50, x: 0, v: 30 }, 1000 + COUNTDOWN_MS - 1).ignored, true, "no moving during the countdown");
  R.tick(room, 1000 + COUNTDOWN_MS); assert.equal(room.state, "racing");
});

test("finish: order and times come from the server clock; the faster car wins", () => {
  const { R, room } = racing(3);
  const end = drive(R, room, [38, 40, 35]);
  assert.deepEqual(end.results.map(r => r.slot), [2, 1, 3]);
  for (const r of end.results) { assert.equal(r.status, "finished"); const v = [38, 40, 35][r.slot - 1];
    assert.ok(r.time > TRACKS.sprint / v * 1000 && r.time < TRACKS.sprint / v * 1000 + 3000, `time ${r.time} near ${TRACKS.sprint / v * 1000} plus the start`); }
  assert.equal(room.state, "lobby", "back to the lobby for another race");
});

test("cheat: a jump the game cannot make removes that car; a paced cheat can at best tie a perfect legal drive", () => {
  const perfect = t => legalDist("kustom", "sprint", t);   // the fastest drive the game allows, reported exactly
  for (const cheat of [t => 900, t => t * 0.2, t => (t / 1000) * 80, t => legalDist("kustom", "sprint", t + 5000), t => 1e9]) {
    const { R, room } = racing(2);
    const end = drive(R, room, [37, 0], { cheat: { 2: cheat } });
    assert.deepEqual(end.results.map(r => [r.slot, r.status]), [[1, "finished"], [2, "removed"]], `${cheat}: ${JSON.stringify(end.results)}`);
  }
  // the honest limit of position reports: a page that stays exactly on the fastest legal drive ties a perfect driver
  const { R, room } = racing(2);
  const end = drive(R, room, [0, 0], { cheat: { 1: perfect, 2: t => legalDist("kustom", "sprint", t + 250) } });
  const honest = end.results.find(r => r.slot === 1), bad = end.results.find(r => r.slot === 2);
  assert.equal(bad.status, "finished"); assert.ok(bad.time >= honest.time && bad.time >= fastest("kustom", "sprint").tMin);
});

test("types: objects, arrays and strings where numbers belong never throw and are cleaned or ignored", () => {
  const evil = { toString: 1, valueOf: 1 };
  const R = new Rooms({ random: seeded(31) });
  const { room } = R.create(1, { car: evil, paint: evil, track: evil });
  assert.deepEqual([room.track, room.players.get(1).car, room.players.get(1).paint], ["desert", "kustom", 0]);
  assert.match(R.join(2, evil, { car: ["hotrod"], paint: "3" }).error, /No room/);
  R.join(2, room.code, { car: ["hotrod"], paint: "3" }); assert.deepEqual([room.players.get(2).car, room.players.get(2).paint], ["kustom", 0]);
  R.start(1, 0); R.tick(room, COUNTDOWN_MS);
  for (const bad of [{ d: evil, x: 0, v: 0 }, { d: "50", x: 0, v: 0 }, { d: [5], x: 0, v: 0 }, { d: 5, x: 0, v: "5" }, { d: 5, x: "0", v: 1 }]) assert.equal(R.report(1, bad, COUNTDOWN_MS + 100).ignored, true);
});

test("silent: a racer who sends nothing for 6 s is out with no signal, and the others get results right away", () => {
  const { R, room } = racing(3);
  const end = drive(R, room, [38, 38, 0], { skip: id => id === 3 });
  assert.deepEqual(end.results.map(r => r.status), ["finished", "finished", "no signal"]);
  assert.ok(R.report(3, { d: 10, x: 0, v: 5 }, room.startAt + 40000).ignored, "a racer who went silent stays out");
});

test("honest: a real driver's reports are never cut by the check", () => {
  const { R, room } = racing(2); let t = room.startAt, cut = 0;
  for (const p of room.players.values()) p.vv = 0;
  // a driver flat out on the game's keyboard model, with reports arriving up to 250 ms late
  let d = 0, v = 0; const rnd = seeded(13), queue = [];
  for (let f = 1; f <= 40 * 60 && room.state === "racing"; f++) {
    const want = 39 + Math.max(0, -0) ; v += (want - v) * Math.min(1, 1 / 60 * .5); d += v / 60;
    if (f % 4 === 0) queue.push({ at: room.startAt + f * 1000 / 60 + rnd() * 250, d, v });
    t = room.startAt + f * 1000 / 60;
    while (queue.length && queue[0].at <= t) { const q = queue.shift(); if (R.report(1, { d: q.d, x: 0, v: q.v }, t).clamped) cut++; }
    R.tick(room, t);
  }
  assert.equal(cut, 0);
});

test("budget: an official distance never goes down and never passes cap*time+slack", () => {
  const { R, room } = racing(2, "mesa"); const rnd = seeded(11); let t = room.startAt, prev = 0;
  for (let i = 0; i < 2000 && room.state === "racing"; i++) {
    t += 10 + Math.floor(rnd() * 200);
    R.report(2, { d: rnd() < .3 ? rnd() * 5000 : rnd() * 100, x: rnd() * 20 - 10, v: rnd() * 999 }, t);
    const p = room.players.get(2);
    assert.ok(p.d >= prev - 1e-9, "never backward"); prev = p.d;
    assert.ok(p.d <= legalDist("kustom", "mesa", t - room.startAt + LAG_MS) + SLACK_M + 1e-6, "never past the fastest legal drive");
    assert.ok(Math.abs(p.x) <= 3.6 && p.v <= speedCap("kustom"));
    R.tick(room, t);
  }
});

test("drop: the race goes on, the dropped player is listed as dropped, and a lone player still finishes", () => {
  const { R, room } = racing(3);
  const end = drive(R, room, [38, 40, 35], { skip: (id, t) => { if (id === 2 && t > room.startAt + 5000) { if (room.players.get(2).on) R.leave(2); return true; } return false; } });
  assert.deepEqual(end.results.map(r => [r.slot, r.status]), [[1, "finished"], [3, "finished"], [2, "dropped"]]);
  assert.ok(!room.players.has(2), "the dropped player's slot is freed after the race");
  // everyone else drops: the race still ends
  const b = racing(2); b.R.leave(2);
  const end2 = drive(b.R, b.room, [38, 0]);
  assert.deepEqual(end2.results.map(r => r.status), ["finished", "dropped"]);
});

test("time limit: a race with a parked player ends at the limit with that player out of time", () => {
  const { R, room } = racing(2);
  const end = drive(R, room, [38, 0]);   // the parked player keeps reporting, so it is out of time, not silent
  assert.ok(end, "race ended");
  assert.deepEqual(end.results.map(r => [r.slot, r.status]), [[1, "finished"], [2, "out of time"]]);
});

test("host leaves the lobby: the next player becomes host; last one out removes the room", () => {
  const R = new Rooms({ random: seeded(4) }); const { room } = R.create(1, {}); R.join(2, room.code, {}); R.join(3, room.code, {});
  R.leave(1); assert.equal(R.lobbyView(room).hostSlot, 2);
  R.join(4, room.code, {}); assert.equal(room.players.get(4).slot, 1, "the free slot is reused");
  R.leave(2); R.leave(3); assert.ok(R.rooms.has(room.code)); R.leave(4); assert.ok(!R.rooms.has(room.code));
});

test("inputs: unknown car, paint and track are cleaned; garbage reports are ignored", () => {
  const R = new Rooms({ random: seeded(8) });
  const { room } = R.create(1, { car: "rocket", paint: 999, track: "moon" });
  assert.deepEqual([room.track, room.players.get(1).car, room.players.get(1).paint], ["desert", "kustom", 0]);
  R.join(2, room.code, { car: "__proto__", paint: -1 }); assert.equal(room.players.get(2).car, "kustom");
  R.start(1, 0); R.tick(room, COUNTDOWN_MS);
  for (const bad of [{}, { d: "x" }, { d: NaN, x: 0, v: 0 }, { d: Infinity, x: 0, v: 0 }]) assert.equal(R.report(1, bad, COUNTDOWN_MS + 100).ignored, true);
  assert.equal(timeLimitMs("sprint"), 90000);
});

// The game's own numbers, read from index.html, so the server can never drift from the game.
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { TRACK_DATA, CARS, PAINTS, hillPull } from "./rooms.mjs";
function gameData() {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  const grab = (start, endRe) => { const i = html.indexOf(start); assert.ok(i >= 0, start); const rest = html.slice(i); const m = rest.match(endRe); return rest.slice(0, m.index + m[0].length); };
  const src = [grab("var TRACKS=[", /\n\];/), grab("function sumBends(", /return \[p,k,b\]; \}/), grab("var CAR_SPECS={", /\n\};/), grab("var PAINTS=[", /\];/)].join("\n");
  const ctx = { TAU: Math.PI * 2, Math }; vm.runInNewContext(src + "\nthis.out={TRACKS,sumBends,CAR_SPECS,PAINTS};", ctx);
  const plain = o => JSON.parse(JSON.stringify(o)); // values made in the sandbox fail deepEqual on their prototypes
  return { TRACKS: plain(ctx.out.TRACKS), CAR_SPECS: plain(ctx.out.CAR_SPECS), PAINTS: plain(ctx.out.PAINTS), sumBends: (l, s) => Array.from(ctx.out.sumBends(l, s)) };
}

test("game data: tracks, hills, cars and paints match index.html", () => {
  const g = gameData();
  assert.deepEqual(Object.keys(TRACK_DATA), g.TRACKS.map(t => t.id));
  for (const t of g.TRACKS) { assert.equal(TRACK_DATA[t.id].len, t.len); assert.deepEqual(TRACK_DATA[t.id].hills, t.hills);
    for (let s = 0; s <= t.len; s += 7) assert.ok(Math.abs(hillPull(t.id, s) - Math.max(0, -g.sumBends(t.hills, s)[1] * 30)) < 1e-12, `hill pull at ${t.id} ${s}`); }
  assert.deepEqual(Object.keys(CARS).sort(), Object.keys(g.CAR_SPECS).sort());
  for (const k in CARS) assert.deepEqual([CARS[k].top, CARS[k].accel], [g.CAR_SPECS[k].feel.top, g.CAR_SPECS[k].feel.accel]);
  assert.equal(PAINTS, g.PAINTS.length);
  const R = new Rooms({ random: seeded(1) }); const { room } = R.create(1, { paint: g.PAINTS.length }); assert.equal(room.players.get(1).paint, 0);
});

test("fastest: the server's fastest drive is the game's two throttle models at their best, frame by frame", () => {
  const g = gameData();
  for (const t of g.TRACKS) for (const k in g.CAR_SPECS) {
    const f = g.CAR_SPECS[k].feel, sim = (target, rate) => { let v = 0, d = 0; for (let i = 1; i < 60 * 200; i++) {
      v += (target + f.top + Math.max(0, -g.sumBends(t.hills, d)[1] * 30) - v) * Math.min(1, 1 / 60 * rate * f.accel); d += v / 60; if (d >= t.len) return i * 1000 / 60; } };
    const pedals = sim(40, .75), keyboard = sim(39, .5), fast = fastest(k, t.id).tMin;
    assert.ok(Math.abs(fast - pedals) <= 17, `${k} ${t.id}: server ${fast} vs headset pedals flat out ${pedals}`);
    assert.ok(keyboard > fast, `keyboard flat out (${keyboard}) is never faster than the server's limit (${fast})`);
  }
});

test("left: a player who dropped is out of the room, can join another, and their old reports are ignored", () => {
  const { R, room } = racing(3);
  R.leave(2);
  assert.equal(R.report(2, { d: 50, x: 0, v: 30 }, room.startAt + 2000).ignored, true);
  const other = R.create(2, {}); assert.ok(other.room, "free to make a new room");
  for (const bad of [{ d: 10, x: NaN, v: 1 }, { d: 10, x: 0, v: NaN }]) assert.equal(R.report(1, bad, room.startAt + 2000).ignored, true);
});

test("limit timing: a race with a parked player ends exactly at the time limit, not before", () => {
  const R = new Rooms({ random: seeded(21) }); const { room } = R.create(1, { track: "sprint" }); R.join(2, room.code, {});
  R.start(1, 123456); let t = room.startAt, end = null;
  while (!end) { t += 50; R.report(1, { d: 0, x: 0, v: 0 }, t); R.report(2, { d: 0, x: 0, v: 0 }, t); end = R.tick(room, t); }
  assert.ok(t - room.startAt >= timeLimitMs("sprint") && t - room.startAt < timeLimitMs("sprint") + 60, `ended at ${t - room.startAt}`);
});

test("after the line: a finished car's later reports never change its time; real cars and paints are kept", () => {
  const R = new Rooms({ random: seeded(41) }); const { room } = R.create(1, { car: "hotrod", paint: 5, track: "sprint" });
  R.join(2, room.code, { car: "sedan", paint: 7 });
  assert.deepEqual([...room.players.values()].map(p => [p.car, p.paint]), [["hotrod", 5], ["sedan", 7]]);
  R.start(1, 0); R.tick(room, COUNTDOWN_MS);
  let t = room.startAt; while (room.players.get(1).fin == null) { t += 66; R.report(1, { d: legalDist("hotrod", "sprint", t - room.startAt), x: 0, v: 40 }, t); R.report(2, { d: 0, x: 0, v: 0 }, t); }
  const fin = room.players.get(1).fin;
  assert.equal(R.report(1, { d: 905, x: 0, v: 5 }, t + 5000).ignored, true); assert.equal(room.players.get(1).fin, fin);
  assert.equal(R.report(1, { d: 5, x: 0, v: "5" }, t + 100).ignored, true, "a string speed is ignored");
});

test("table: the fastest-drive table reaches the line at the fastest time, and a perfect driver with little lag is never trimmed", () => {
  for (const car of Object.keys(CARS)) for (const tr of Object.keys(TRACKS)) {
    assert.ok(Math.abs(legalDist(car, tr, fastest(car, tr).tMin) - TRACKS[tr]) < 1, `${car} ${tr}`); }
  const { R, room } = racing(2); let cut = 0;
  for (let t = room.startAt + 66; t < room.startAt + 20000; t += 66) if (R.report(1, { d: legalDist("kustom", "sprint", t - 50 - room.startAt), x: 0, v: 40 }, t).clamped) cut++;
  assert.equal(cut, 0);
});

test("order: cars that did not finish are listed by distance, removed cars last", () => {
  const R = new Rooms({ random: seeded(43) }); const { room } = R.create(1, { track: "sprint" });
  for (const id of [2, 3, 4]) R.join(id, room.code, {});
  R.start(1, 0); let t = COUNTDOWN_MS; R.tick(room, t);
  t += 2000; R.report(4, { d: 1e6, x: 0, v: 0 }, t);                    // removed
  R.report(2, { d: 20, x: 0, v: 10 }, t); R.report(3, { d: 40, x: 0, v: 10 }, t); R.report(1, { d: 30, x: 0, v: 10 }, t);
  const end = R.finishRace(room);
  assert.deepEqual(end.results.map(r => [r.slot, r.status]), [[3, "out of time"], [1, "out of time"], [2, "out of time"], [4, "removed"]]);
});

test("jump: parking and then jumping to the line is removed; an honest 4 s network stall is not", () => {
  const { R, room } = racing(2);
  let t = room.startAt, end = null;
  while (!end) { t += 66; const e = t - room.startAt;
    R.report(1, { d: legalDist("kustom", "sprint", e) * 0.95, x: 0, v: 38 }, t);
    R.report(2, { d: e < 23800 ? 0 : 900, x: 0, v: 0 }, t); end = R.tick(room, t); }
  assert.deepEqual(end.results.map(r => [r.slot, r.status]), [[1, "finished"], [2, "removed"]]);
  // honest: 4 s of reports held up by the network, then all 60 arrive at once, in order
  const b = racing(2); let tt = b.room.startAt, held = [], removed = false;
  for (let f = 1; f <= 300; f++) { tt = b.room.startAt + f * 66; const rep = { d: legalDist("kustom", "sprint", f * 66) * 0.97, x: 0, v: 37 };
    if (f > 100 && f <= 160) { held.push(rep); continue; }
    for (const h of held.splice(0)) if (b.R.report(1, h, tt).removed) removed = true;
    if (b.R.report(1, rep, tt).removed) removed = true; b.R.report(2, { d: 0, x: 0, v: 0 }, tt); }
  assert.equal(removed, false);
});
