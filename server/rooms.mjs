// Room logic for private races. No network code here: race-server.mjs feeds it
// messages and a clock, and sends what it returns. Nothing is stored on disk and
// nothing about a player is kept beyond their slot, car and paint while the room lives.

export const MAX_PLAYERS = 4;
export const COUNTDOWN_MS = 5000;
// Letters that are hard to mix up when read aloud or typed (no I, L, O, 0, 1).
export const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ";
// Track lengths and hills must match TRACKS in index.html (hills give downhill speed).
export const TRACK_DATA = {
  sprint: { len: 900, hills: [[80,100,.03],[220,100,-.05],[400,100,.045],[560,100,-.045],[720,100,.02]] },
  desert: { len: 1500, hills: [[60,120,.045],[240,120,-.09],[420,120,.045],[600,100,-.04],[740,120,.085],[900,120,-.045],[1060,100,.05],[1200,120,-.09],[1340,100,.04]] },
  mesa:   { len: 2400, hills: [[60,140,.05],[280,140,-.1],[480,120,.05],[660,120,.055],[860,160,-.11],[1080,120,.055],[1280,120,-.05],[1460,140,.1],[1660,120,-.05],[1840,120,.05],[2020,140,-.1],[2220,120,.05]] },
};
export const TRACKS = Object.fromEntries(Object.entries(TRACK_DATA).map(([k, v]) => [k, v.len]));
// Car feel from CAR_SPECS in index.html: top speed bonus and how fast it picks up speed.
export const CARS = { kustom: { top: 0, accel: 1 }, sedan: { top: 1.5, accel: .65 }, pickup: { top: -1.5, accel: 1.25 }, hotrod: { top: 2.5, accel: 1.4 } };
export const CAR_TOP = Object.fromEntries(Object.entries(CARS).map(([k, v]) => [k, v.top]));
export const PAINTS = 8;            // paint index 0..7 (PAINTS in index.html) is all a player shares
export const LAG_MS = 300;          // a report may run this far ahead of the fastest legal drive (network jitter)
export const SLACK_M = 2;           // rounding
export const IMPOSSIBLE_M = 30;     // a claim this far past the fastest legal drive is not jitter: the car is removed
export const SILENT_MS = 10000;     // a racer with no report for this long is out ("no signal")
export const BANK_S = 6;            // unused driving time a car may carry between reports (a network stall)

const TAU = Math.PI * 2;
// Same maths as sumBends in index.html: [height, slope, curvature] at distance s.
export function sumBends(list, s) { let p = 0, k = 0, b = 0;
  for (const e of list) { const u = (s - e[0]) / e[1]; if (u <= 0) continue;
    if (u >= 1) { p += e[2] * (e[1] / 2 + s - e[0] - e[1]); k += e[2]; continue; }
    p += e[2] * e[1] * (u * u / 2 + (Math.cos(TAU * u) - 1) / (TAU * TAU)); k += e[2] * (u - Math.sin(TAU * u) / TAU); b += e[2] / e[1] * (1 - Math.cos(TAU * u)); }
  return [p, k, b]; }
export function hillPull(trackId, s) { return Math.max(0, -sumBends(TRACK_DATA[trackId].hills, s)[1] * 30); }

// The fastest drive the game allows online, frame by frame at 60 fps: full gas from a standing
// start with the headset pedals (the quicker of the game's two throttle models: target 40 + car top
// + downhill pull, pick-up .75 x car accel), no decal boosts, no slipstream. No real page can be ahead of it.
const FAST = new Map();
export function fastest(car, trackId) {
  const key = car + "/" + trackId; if (FAST.has(key)) return FAST.get(key);
  const c = CARS[car], dt = 1 / 60, len = TRACK_DATA[trackId].len, limit = len / 10;
  const dist = [0]; let v = 0, d = 0, tMin = null;
  for (let i = 1; i <= limit * 60 + 60; i++) {
    const want = 40 + c.top + hillPull(trackId, d);
    v += (want - v) * Math.min(1, dt * .75 * c.accel); d += v * dt; dist.push(d);
    if (tMin == null && d >= len) tMin = i * dt * 1000;
  }
  const out = { dist, tMin: Math.floor(tMin), top: 40 + c.top + 1.8 };
  FAST.set(key, out); return out;
}
export function legalDist(car, trackId, ms) { const f = fastest(car, trackId); const i = Math.max(0, ms) * 60 / 1000;
  const a = Math.min(f.dist.length - 1, Math.floor(i)), b = Math.min(f.dist.length - 1, a + 1); return f.dist[a] + (f.dist[b] - f.dist[a]) * (i - a); }
export function speedCap(car) { return fastest(car, "desert").top; }
export function timeLimitMs(trackId) { return (TRACKS[trackId] / 10) * 1000; }

export class Rooms {
  constructor({ random = Math.random } = {}) { this.rooms = new Map(); this.random = random; }

  newCode() {
    for (let tries = 0; tries < 1000; tries++) {
      let c = ""; for (let i = 0; i < 4; i++) c += CODE_CHARS[Math.floor(this.random() * CODE_CHARS.length)];
      if (!this.rooms.has(c)) return c;
    }
    throw new Error("no free room code");
  }

  // Only plain strings and numbers are read from a page; anything else becomes the default.
  static cleanCar(car) { return typeof car === "string" && Object.hasOwn(CARS, car) ? car : "kustom"; }
  static cleanPaint(p) { return typeof p === "number" && Number.isInteger(p) && p >= 0 && p < PAINTS ? p : 0; }
  static cleanTrack(t) { return typeof t === "string" && Object.hasOwn(TRACKS, t) ? t : "desert"; }

  create(id, { car, paint, track } = {}) {
    if (this.roomOf(id)) return { error: "already in a room" };
    const code = this.newCode();
    const room = { code, track: Rooms.cleanTrack(track), state: "lobby", host: id, players: new Map(), startAt: 0, results: null, round: 0 };
    this.rooms.set(code, room);
    this.addPlayer(room, id, car, paint);
    return { room };
  }

  join(id, code, { car, paint } = {}) {
    code = typeof code === "string" ? code.slice(0, 16).toUpperCase().replace(/[^A-Z]/g, "") : "";
    const room = this.rooms.get(code);
    if (this.roomOf(id)) return { error: "already in a room" };
    if (!room) return { error: "No room with that code" };
    if (room.state !== "lobby") return { error: "That race has already started" };
    if (this.connected(room).length >= MAX_PLAYERS) return { error: "That room is full (4 players)" };
    this.addPlayer(room, id, car, paint);
    return { room };
  }

  addPlayer(room, id, car, paint) {
    // drop leftovers from a finished race before reusing slots
    for (const [pid, p] of room.players) if (!p.on) room.players.delete(pid);
    const used = new Set([...room.players.values()].map(p => p.slot));
    let slot = 1; while (used.has(slot)) slot++;
    room.players.set(id, { slot, car: Rooms.cleanCar(car), paint: Rooms.cleanPaint(paint), on: true, d: 0, x: 0, v: 0, t: 0, fin: null, out: null });
  }

  roomOf(id) { for (const r of this.rooms.values()) if (r.players.has(id) && r.players.get(id).on) return r; return null; }
  connected(room) { return [...room.players.values()].filter(p => p.on); }

  start(id, now) {
    const room = this.roomOf(id);
    if (!room) return { error: "not in a room" };
    if (room.host !== id) return { error: "Only the player who made the room can start" };
    if (room.state !== "lobby") return { error: "already started" };
    if (this.connected(room).length < 2) return { error: "Need at least 2 players" };
    room.state = "countdown"; room.startAt = now + COUNTDOWN_MS; room.results = null; room.round++;
    for (const p of room.players.values()) Object.assign(p, { d: 0, x: 0, v: 0, t: room.startAt, fin: null, out: null, bank: 0 });
    return { room };
  }

  // Called by the server loop. Moves countdown to racing and racing to done.
  tick(room, now) {
    if (room.state === "countdown" && now >= room.startAt) room.state = "racing";
    if (room.state === "racing") {
      const on = this.connected(room);
      for (const p of on) if (p.fin == null && !p.out && now - p.t > SILENT_MS) p.out = "no signal";
      const allDone = on.length === 0 || on.every(p => p.fin != null || p.out);
      if (allDone || now - room.startAt >= timeLimitMs(room.track)) return this.finishRace(room);
    }
    return null;
  }

  // A position report from a player's page. The page's distance is only a claim:
  // the official distance moves toward it, never backward, never faster than the cap.
  report(id, { d, x, v } = {}, now) {
    const room = this.roomOf(id);
    if (!room || room.state !== "racing") return { ignored: true };
    const p = room.players.get(id);
    if (p.fin != null || p.out) return { ignored: true };
    if (typeof d !== "number" || typeof x !== "number" || typeof v !== "number" || !isFinite(d) || !isFinite(x) || !isFinite(v)) return { ignored: true };
    const len = TRACKS[room.track], cap = speedCap(p.car);
    const budget = legalDist(p.car, room.track, now - room.startAt + LAG_MS) + SLACK_M; // whole race so far
    const before = p.d, t0 = p.t;
    // no real page can be this far ahead of the fastest legal drive: that car is out of the race
    if (d > budget + IMPOSSIBLE_M) { p.out = "removed"; p.t = now; return { removed: { slot: p.slot } }; }
    // and no car moves further between reports than its top speed allows for the time that passed
    // (up to BANK_S seconds saved from a stall): parking and then jumping to the line is removed too
    const top = fastest(p.car, room.track).top;
    p.bank = Math.min(top * BANK_S, (p.bank || 0) + top * Math.max(0, now - p.t) / 1000);
    if (d - p.d > p.bank + IMPOSSIBLE_M) { p.out = "removed"; p.t = now; return { removed: { slot: p.slot } }; }
    const nd = Math.max(p.d, Math.min(d, budget));
    const clamped = nd < d - 1e-9;
    p.bank = Math.max(0, p.bank - Math.max(0, nd - before));
    p.d = nd; p.x = Math.max(-3.6, Math.min(3.6, x)); p.v = Math.max(0, Math.min(cap, v)); p.t = now;
    let finished = null;
    if (p.d >= len) {
      // the moment the official distance reached the line, between the last two reports
      const f = nd > before ? (len - before) / (nd - before) : 1;
      // never faster than the fastest legal drive, even if every report was at the limit
      p.fin = Math.max(fastest(p.car, room.track).tMin, Math.round(t0 + f * (now - t0) - room.startAt));
      finished = { slot: p.slot, time: p.fin };
    }
    return { clamped, finished };
  }

  // A closed connection. In a race the player is listed as not finished; the race goes on.
  leave(id) {
    const room = this.roomOf(id);
    if (!room) return null;
    const p = room.players.get(id);
    p.on = false;
    if (room.state === "lobby") room.players.delete(id);
    if (this.connected(room).length === 0) { this.rooms.delete(room.code); return { room, gone: true }; }
    if (room.host === id) room.host = [...room.players.entries()].find(([, q]) => q.on)[0];
    return { room, slot: p.slot };
  }

  finishRace(room) {
    const all = [...room.players.values()];
    const done = all.filter(p => p.fin != null).sort((a, b) => a.fin - b.fin || a.slot - b.slot);
    const rest = all.filter(p => p.fin == null).sort((a, b) => (a.out === "removed") - (b.out === "removed") || b.d - a.d || a.slot - b.slot);
    room.results = done.map((p, i) => ({ slot: p.slot, place: i + 1, time: p.fin, status: "finished" }))
      .concat(rest.map(p => ({ slot: p.slot, place: null, time: null, status: !p.on ? "dropped" : p.out || "out of time" })));
    room.state = "lobby";
    for (const [pid, p] of room.players) if (!p.on) room.players.delete(pid);
    return { room, results: room.results, round: room.round };
  }

  lobbyView(room) {
    return { code: room.code, track: room.track, state: room.state, hostSlot: room.players.get(room.host)?.slot ?? null,
      players: [...room.players.values()].filter(p => p.on).map(p => ({ slot: p.slot, car: p.car, paint: p.paint })).sort((a, b) => a.slot - b.slot) };
  }
  snapshot(room, now) {
    return { s: now, cars: [...room.players.values()].map(p => ({ slot: p.slot, d: +p.d.toFixed(2), x: +p.x.toFixed(2), v: +p.v.toFixed(1), fin: p.fin, on: p.on })) };
  }
}
