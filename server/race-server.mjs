// Local test server for private races: node server/race-server.mjs (PORT=8787 by default).
// It keeps rooms in memory only, logs no addresses or identifiers, and stores nothing.
// Messages are JSON. Players never send text to each other: there is no chat and no names.
import { WebSocketServer } from "ws";
import { Rooms } from "./rooms.mjs";

const SNAP_MS = 66;          // ~15 snapshots a second
const MAX_MSG = 512;         // bytes; every legal message is far smaller
const BURST = 150;           // messages a connection may send at once (a network stall delivers many together)
const REFILL = 40;           // messages per second added back; extra messages are dropped, not punished
const FLOOD = 1000;          // dropped messages in a row before the connection is closed

export function startServer({ port = 8787, host = "127.0.0.1", now = () => Date.now(), random = Math.random } = {}) {
  const rooms = new Rooms({ random });
  const wss = new WebSocketServer({ port, host, maxPayload: MAX_MSG });
  wss.on("error", e => console.error("race server error:", e.code || e.message));
  const sockets = new Map();   // id -> ws
  let nextId = 1;

  const send = (ws, msg) => { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); };
  const toRoom = (room, msg) => { for (const [pid, p] of room.players) if (p.on) send(sockets.get(pid), msg); };
  const lobby = room => toRoom(room, { t: "lobby", ...rooms.lobbyView(room) });
  const you = (id, room) => send(sockets.get(id), { t: "you", slot: room.players.get(id).slot });

  wss.on("connection", ws => {
    const id = nextId++; sockets.set(id, ws);
    ws.on("error", () => ws.terminate());   // a broken frame or oversized message closes that one connection, never the server
    let tokens = BURST, last = now(), dropped = 0;
    ws.on("message", raw => {
      const t = now(); tokens = Math.min(BURST, tokens + (t - last) / 1000 * REFILL); last = t;
      if (tokens < 1) { if (++dropped > FLOOD) ws.close(1008, "too many messages"); return; }
      tokens--; dropped = 0;
      try { handle(raw); } catch { /* a malformed message is ignored; it never stops the server */ }
    });
    function handle(raw) {
      let m; try { m = JSON.parse(String(raw)); } catch { return; }
      if (!m || typeof m !== "object" || Array.isArray(m)) return;
      let r;
      switch (m.t) {
        case "ping": if (typeof m.c === "number") send(ws, { t: "pong", c: m.c, s: now() }); return;
        case "create": r = rooms.create(id, m); if (r.error) return send(ws, { t: "error", why: r.error });
          you(id, r.room); return lobby(r.room);
        case "join": r = rooms.join(id, m.code, m); if (r.error) return send(ws, { t: "error", why: r.error });
          you(id, r.room); return lobby(r.room);
        case "start": r = rooms.start(id, now()); if (r.error) return send(ws, { t: "error", why: r.error });
          return toRoom(r.room, { t: "countdown", startAt: r.room.startAt, track: r.room.track, round: r.room.round, ...rooms.lobbyView(r.room) });
        case "pos": r = rooms.report(id, m, now());
          if (r.finished) { const room = rooms.roomOf(id); toRoom(room, { t: "finish", ...r.finished }); }
          if (r.removed) { const room = rooms.roomOf(id); toRoom(room, { t: "removed", ...r.removed }); }
          return;
        case "leave": return drop(id);
      }
    }
    ws.on("close", () => { drop(id); sockets.delete(id); });
  });

  function drop(id) {
    const r = rooms.leave(id); if (!r || r.gone) return;
    toRoom(r.room, { t: "dropped", slot: r.slot }); lobby(r.room);
  }

  const loop = setInterval(() => {
    const t = now();
    for (const room of rooms.rooms.values()) {
      const end = rooms.tick(room, t);
      if (end) { toRoom(room, { t: "results", list: end.results, round: end.round, track: room.track }); lobby(room); continue; }
      if (room.state === "racing" || room.state === "countdown") toRoom(room, { t: "snap", ...rooms.snapshot(room, t) });
    }
  }, SNAP_MS);

  return { wss, rooms, close: () => new Promise(res => { clearInterval(loop); for (const ws of wss.clients) ws.terminate(); wss.close(() => res()); }) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const port = Number(process.env.PORT) || 8787;
  const host = process.env.HOST || "127.0.0.1";
  startServer({ port, host });
  console.log(`race server on ws://${host}:${port} (local test only)`);
}
