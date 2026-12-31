// node --test (from server/). The real server over real WebSockets: it survives bad messages and bursts.
import test from "node:test";
import assert from "node:assert/strict";
import WebSocket from "ws";
import { startServer } from "./race-server.mjs";

const open = port => new Promise((res, rej) => { const ws = new WebSocket(`ws://127.0.0.1:${port}`); ws.on("open", () => res(ws)); ws.on("error", rej); });
const next = (ws, t) => new Promise(res => { const f = raw => { const m = JSON.parse(raw); if (!t || m.t === t) { ws.off("message", f); res(m); } }; ws.on("message", f); });

test("bad messages never stop the server; a burst of 300 position messages is dropped, not punished", async () => {
  const s = startServer({ port: 0 }); await new Promise(r => s.wss.on("listening", r)); const port = s.wss.address().port;
  try {
    const a = await open(port);
    const evil = { toString: 1, valueOf: 1 };
    for (const m of [{ t: "create", car: evil }, { t: "create", paint: evil, track: evil }, { t: "join", code: evil }, { t: "pos", d: evil }, { t: "ping", c: evil }, [1, 2], "x", null, 5])
      a.send(typeof m === "string" ? m : JSON.stringify(m));
    a.send("{not json");
    const b = await open(port); b.send(JSON.stringify({ t: "create", car: "kustom" }));
    const lobby = await next(b, "lobby"); assert.match(lobby.code, /^[A-Z]{4}$/, "server still answers after the bad messages");
    let closed = false; b.on("close", () => { closed = true; });
    for (let i = 0; i < 300; i++) b.send(JSON.stringify({ t: "pos", d: i, x: 0, v: 1 }));
    await new Promise(r => setTimeout(r, 300));
    b.send(JSON.stringify({ t: "ping", c: 1 })); await new Promise(r => setTimeout(r, 1000)); b.send(JSON.stringify({ t: "ping", c: 2 }));
    const pong = await next(b, "pong"); assert.ok(pong && !closed, "still connected after the burst");
    a.close(); b.close();
  } finally { await s.close(); }
});

test("broken frames, oversized messages and bad text close only that connection, never the server", async () => {
  const net = await import("node:net");
  const s = startServer({ port: 0 }); await new Promise(r => s.wss.on("listening", r)); const port = s.wss.address().port;
  try {
    const big = await open(port); big.send("x".repeat(600)); await new Promise(r => big.on("close", r));
    // raw sockets: a handshake, then an unmasked frame / a bad opcode / invalid UTF-8
    const raw = frame => new Promise(res => { const c = net.connect(port, "127.0.0.1", () => {
      c.write("GET / HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n");
      setTimeout(() => { c.write(frame); setTimeout(() => { c.destroy(); res(); }, 200); }, 100); }); c.on("error", () => res()); });
    await raw(Buffer.from([0x81, 0x02, 0x68, 0x69]));                         // unmasked text frame
    await raw(Buffer.from([0x83, 0x80, 1, 2, 3, 4]));                         // reserved opcode
    await raw(Buffer.from([0x81, 0x82, 0, 0, 0, 0, 0xc3, 0x28]));             // invalid UTF-8
    const ok = await open(port); ok.send(JSON.stringify({ t: "create" }));
    assert.match((await next(ok, "lobby")).code, /^[A-Z]{4}$/, "still serving after every bad frame"); ok.close();
  } finally { await s.close(); }
});
