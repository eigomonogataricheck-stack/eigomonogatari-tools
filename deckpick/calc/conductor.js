"use strict";
let VFS = new Map();
const DIRTY = new Set(), DISK_ROOT = "/v/tools/out/";
let ENV = {}, HC = 4, SCORE = [], SIM = [], ended = false;
class ExitSignal extends Error { constructor(code) { super(`exit ${code}`); this.code = code; } }
self.addEventListener("unhandledrejection", (e) => { if (e.reason instanceof ExitSignal) e.preventDefault(); else { e.preventDefault(); fail(e.reason); } });
self.addEventListener("error", (e) => { if (e.error instanceof ExitSignal) e.preventDefault(); });
function fail(err) { if (ended) return; postMessage({ log: String((err && err.stack) || err).slice(0, 2000) }); finish(1); }
function flushDisk() {
  if (!DIRTY.size) return;
  const out = {}; for (const p of DIRTY) { const v = VFS.get(p); out[p] = v ? { d: v.d, m: v.m } : null; }
  DIRTY.clear(); postMessage({ disk: out });
}
function finish(code) { if (ended) return; ended = true; flushDisk(); postMessage({ exit: true, code }); }
class EE {
  constructor() { this._h = new Map(); }
  on(ev, f) { if (!this._h.has(ev)) this._h.set(ev, []); this._h.get(ev).push(f); return this; }
  once(ev, f) { const g = (...a) => { this.off(ev, g); f(...a); }; return this.on(ev, g); }
  off(ev, f) { const a = this._h.get(ev); if (a) { const i = a.indexOf(f); if (i >= 0) a.splice(i, 1); } return this; }
  removeListener(ev, f) { return this.off(ev, f); }
  emit(ev, ...args) { const a = this._h.get(ev); if (!a || !a.length) return false; for (const f of a.slice()) f(...args); return true; }
}
const td = new TextDecoder(), te = new TextEncoder();
function b64enc(u8) { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
function b64dec(s) { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
function sha1hex(str) {
  const m = te.encode(str), ml = m.length, nb = (((ml + 8) >> 6) + 1) << 6, b = new Uint8Array(nb);
  b.set(m); b[ml] = 0x80; const dv = new DataView(b.buffer); dv.setUint32(nb - 4, ml * 8 >>> 0); dv.setUint32(nb - 8, Math.floor(ml / 0x20000000));
  let h0 = 0x67452301, h1 = 0xEFCDAB89, h2 = 0x98BADCFE, h3 = 0x10325476, h4 = 0xC3D2E1F0; const w = new Int32Array(80);
  for (let o = 0; o < nb; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getInt32(o + i * 4);
    for (let i = 16; i < 80; i++) { const x = w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16]; w[i] = (x << 1) | (x >>> 31); }
    let a = h0, bb = h1, c = h2, d = h3, e = h4;
    for (let i = 0; i < 80; i++) {
      const f = i < 20 ? (bb & c) | (~bb & d) : i < 40 ? bb ^ c ^ d : i < 60 ? (bb & c) | (bb & d) | (c & d) : bb ^ c ^ d;
      const k = i < 20 ? 0x5A827999 : i < 40 ? 0x6ED9EBA1 : i < 60 ? 0x8F1BBCDC : 0xCA62C1D6;
      const t = (((a << 5) | (a >>> 27)) + f + e + k + w[i]) | 0; e = d; d = c; c = (bb << 30) | (bb >>> 2); bb = a; a = t;
    }
    h0 = (h0 + a) | 0; h1 = (h1 + bb) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0; h4 = (h4 + e) | 0;
  }
  return [h0, h1, h2, h3, h4].map((x) => (x >>> 0).toString(16).padStart(8, "0")).join("");
}
function normalize(p) {
  const abs = p.startsWith("/"), out = [];
  for (const s of p.split("/")) { if (!s || s === ".") continue; if (s === "..") { if (out.length && out[out.length - 1] !== "..") out.pop(); else if (!abs) out.push(".."); } else out.push(s); }
  return (abs ? "/" : "") + out.join("/") || (abs ? "/" : ".");
}
const pathMod = {
  sep: "/", delimiter: ":",
  normalize, join: (...a) => normalize(a.filter((x) => x !== "").join("/")),
  resolve: (...a) => { let r = ""; for (let i = a.length - 1; i >= 0 && !r.startsWith("/"); i--) r = a[i] + (r ? "/" + r : ""); return normalize(r.startsWith("/") ? r : "/v/" + r); },
  dirname: (p) => { const n = normalize(p), i = n.lastIndexOf("/"); return i <= 0 ? (n.startsWith("/") ? "/" : ".") : n.slice(0, i); },
  basename: (p, ext) => { let b = normalize(p).split("/").pop(); if (ext && b.endsWith(ext)) b = b.slice(0, -ext.length); return b; },
  extname: (p) => { const b = normalize(p).split("/").pop(), i = b.lastIndexOf("."); return i > 0 ? b.slice(i) : ""; },
  relative: (a, b) => { const x = normalize(a).split("/").filter(Boolean), y = normalize(b).split("/").filter(Boolean); let i = 0; while (i < x.length && x[i] === y[i]) i++; return [...x.slice(i).map(() => ".."), ...y.slice(i)].join("/"); },
  isAbsolute: (p) => p.startsWith("/"),
};
pathMod.posix = pathMod;
const enoent = (p) => Object.assign(new Error(`ENOENT: no such file '${p}'`), { code: "ENOENT" });
const keyOf = (p) => normalize(String(p));
function touch(p, d) { const k = keyOf(p); VFS.set(k, { d, m: Date.now() }); if (k.startsWith(DISK_ROOT)) DIRTY.add(k); }
const fsMod = {
  readFileSync(p, enc) {
    if (p === 0) return STDIN;
    const v = VFS.get(keyOf(p)); if (!v) throw enoent(p);
    const e = typeof enc === "string" ? enc : enc && enc.encoding;
    if (e) return typeof v.d === "string" ? v.d : td.decode(v.d);
    return typeof v.d === "string" ? te.encode(v.d) : v.d;
  },
  existsSync: (p) => VFS.has(keyOf(p)) || [...VFS.keys()].some((k) => k.startsWith(keyOf(p) + "/")),
  statSync(p) { const v = VFS.get(keyOf(p)); if (!v) throw enoent(p); return { size: typeof v.d === "string" ? v.d.length : v.d.byteLength, mtimeMs: v.m, isFile: () => true, isDirectory: () => false }; },
  writeFileSync(p, d) { touch(p, typeof d === "string" ? d : d instanceof Uint8Array ? d.slice() : String(d)); },
  renameSync(a, b) { const v = VFS.get(keyOf(a)); if (!v) throw enoent(a); fsMod.unlinkSync(a); touch(b, v.d); },
  unlinkSync(p) { const k = keyOf(p); if (!VFS.delete(k)) throw enoent(p); if (k.startsWith(DISK_ROOT)) DIRTY.add(k); },
  mkdirSync() {},
  readdirSync(dir) { const d = keyOf(dir) + "/", out = new Set(); for (const k of VFS.keys()) if (k.startsWith(d)) out.add(k.slice(d.length).split("/")[0]); return [...out]; },
};
let reqN = 0;
function call(port, msg, transfer) {
  return new Promise((res, rej) => {
    const id = ++reqN, f = (e) => { if (e.data.id !== id) return; port.removeEventListener("message", f); e.data.err ? rej(new Error(e.data.err)) : res(e.data); };
    port.addEventListener("message", f); port.start(); port.postMessage({ ...msg, id }, transfer || []);
  });
}
function fakeProc(onLine, onEnd) {
  const proc = new EE(), out = new EE();
  proc.stdout = out; proc.stderr = new EE(); proc.pid = 0; proc.kill = () => {};
  let buf = "";
  proc.stdin = { write(s) { buf += s; let i; while ((i = buf.indexOf("\n")) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (l.trim()) onLine(l, proc); } return true; }, end() { if (onEnd) onEnd(proc); }, on() {}, once() {} };
  proc._emitLine = (l) => out.emit("__line", l);
  return proc;
}
function setServe() {
  let chain = Promise.resolve();
  return fakeProc((line, proc) => {
    chain = chain.then(async () => {
      const q = JSON.parse(line), n = q.n, x = new Int16Array(b64dec(q.x).buffer), me = q.me;
      const ctx = new Float32Array(n * 8);
      if (Array.isArray(q.ctx && q.ctx[0])) ctx.set(q.ctx.flat()); else if (q.ctx) for (let i = 0; i < n; i++) ctx.set(q.ctx, i * 8);
      const k = Math.max(1, Math.min(SCORE.length, Math.ceil(n / 16))), per = Math.ceil(n / k), parts = [];
      for (let w = 0; w < k; w++) {
        const a = w * per, b = Math.min(n, a + per); if (a >= b) break;
        const xs = x.slice(a * 650, b * 650), cs = ctx.slice(a * 8, b * 8);
        parts.push(call(SCORE[w], { n: b - a, x: xs, ctx: cs, me: me.slice(a, b) }, [xs.buffer, cs.buffer]));
      }
      const got = await Promise.all(parts), all = [];
      for (const g of got) for (const v of g.s) all.push(v);
      proc._emitLine(JSON.stringify(all));
    }).catch(fail);
  });
}
function rsimOp() {
  const jobs = [];
  return fakeProc((line) => { jobs.push(line); }, (proc) => {
    (async () => {
      const k = Math.max(1, Math.min(SIM.length, jobs.length)), per = Math.ceil(jobs.length / k), parts = [];
      for (let w = 0; w < k; w++) { const a = w * per; if (a >= jobs.length) break; parts.push(call(SIM[w], { lines: jobs.slice(a, a + per).join("\n") })); }
      const got = await Promise.all(parts);
      for (const g of got) for (const l of g.out.split("\n")) if (l.trim()) proc._emitLine(l);
      setTimeout(() => { proc.emit("close", 0); proc.emit("exit", 0); }, 0);
    })().catch(fail);
  });
}
const cpMod = {
  spawn(cmd, args) {
    const a = args || [];
    if (a.some((x) => String(x).endsWith("set_serve.py"))) return setServe();
    if (cmd === "rsim_op") return rsimOp();
    throw new Error(`ブラウザでは起動できません: ${cmd} ${a.join(" ")}`);
  },
  execFileSync() { throw new Error("ブラウザでは execFileSync を使えません"); },
};
const rlMod = { createInterface({ input }) { const rl = new EE(); input.on("__line", (l) => rl.emit("line", l)); rl.close = () => {}; return rl; } };
const eventsMod = { EventEmitter: EE, once: (em, ev) => new Promise((res) => em.once(ev, (...a) => res(a))) };
eventsMod.EventEmitter.EventEmitter = EE;
const osMod = { cpus: () => Array.from({ length: HC }, () => ({ model: "browser" })), hostname: () => "browser", platform: () => "browser", tmpdir: () => "/v/tmp", EOL: "\n" };
const netMod = { connect() { throw new Error("ブラウザでは常駐の相性AIにつなげません"); } };
const cryptoMod = { createHash: () => { let s = ""; const h = { update: (x) => { s += typeof x === "string" ? x : td.decode(x); return h; }, digest: () => sha1hex(s) }; return h; } };
const machineMod = () => ({ op: () => ["rsim_op", ["stream"]], python: "python", simThreads: HC, torchThreads: 1, nCpu: HC, host: "browser", cpu: "browser", node: "node", opPolicy: ENV.RSIM_OP_POLICY || "", opPrio: "off" });
class BufferShim {
  constructor(u8) { this.u8 = u8; }
  static from(x) { return new BufferShim(x instanceof ArrayBuffer ? new Uint8Array(x) : x instanceof Uint8Array ? x : te.encode(String(x))); }
  toString(enc) { return enc === "base64" ? b64enc(this.u8) : td.decode(this.u8); }
}
let STDIN = "", outBuf = "";
const processShim = {
  env: ENV, argv: ["node", "-"], execPath: "node", platform: "browser", pid: 1,
  cwd: () => "/v", nextTick: (f, ...a) => queueMicrotask(() => f(...a)), hrtime: Object.assign(() => [0, 0], { bigint: () => BigInt(Math.round(performance.now() * 1e6)) }),
  stdout: { write(s) { outBuf += s; let i; while ((i = outBuf.indexOf("\n")) >= 0) { const l = outBuf.slice(0, i); outBuf = outBuf.slice(i + 1); if (l.trim()) onStdout(l); } return true; }, on() {}, once() {} },
  stderr: { write(s) { postMessage({ log: String(s) }); return true; }, on() {} },
  exit(code) { finish(code || 0); throw new ExitSignal(code || 0); },
  on() {}, once() {},
};
function onStdout(l) { let done = false; try { done = JSON.parse(l).done === true; } catch (e) {} if (done) flushDisk(); postMessage({ line: l }); }
const CACHE = new Map();
function makeRequire(dir) {
  const req = (name) => {
    switch (name) {
      case "fs": return fsMod; case "path": return pathMod; case "crypto": return cryptoMod; case "child_process": return cpMod;
      case "readline": return rlMod; case "events": return eventsMod; case "os": return osMod; case "net": return netMod;
    }
    let p = name.startsWith("/") ? normalize(name) : pathMod.resolve(dir, name);
    if (!VFS.has(p) && VFS.has(p + ".js")) p += ".js";
    if (p.endsWith("/machine.js")) return machineMod();
    return load(p);
  };
  return req;
}
function load(p) {
  if (CACHE.has(p)) return CACHE.get(p).exports;
  const v = VFS.get(p); if (!v) throw enoent(p);
  const src = typeof v.d === "string" ? v.d : td.decode(v.d);
  const module = { exports: {}, filename: p, id: p };
  CACHE.set(p, module);
  if (p.endsWith(".json")) { module.exports = JSON.parse(src); return module.exports; }
  const req = makeRequire(pathMod.dirname(p)); req.main = MAIN;
  const fn = new Function("exports", "require", "module", "__filename", "__dirname", "process", "Buffer", src + `\n//# sourceURL=${p}`);
  fn.call(module.exports, module.exports, req, module, p, pathMod.dirname(p), processShim, BufferShim);
  return module.exports;
}
let MAIN = null;
onmessage = (e) => {
  const m = e.data;
  if (m.cmd === "touch") { touch(m.path, ""); return; }
  if (m.cmd !== "run") return;
  try {
    HC = m.hc || 4; SCORE = m.score ? e.ports.slice(0, m.score) : []; SIM = e.ports.slice(SCORE.length);
    Object.assign(ENV, m.env || {});
    for (const [k, v] of Object.entries(m.files)) VFS.set(keyOf(k), { d: typeof v === "string" ? v : new Uint8Array(v), m: 0 });
    for (const [k, v] of Object.entries(m.disk || {})) VFS.set(keyOf(k), { d: v.d, m: v.m });
    STDIN = m.stdin;
    const p = normalize(m.script);
    MAIN = { exports: {}, filename: p };
    processShim.argv = ["node", p];
    const v = VFS.get(p); if (!v) throw enoent(p);
    CACHE.set(p, MAIN);
    const req = makeRequire(pathMod.dirname(p)); req.main = MAIN;
    const fn = new Function("exports", "require", "module", "__filename", "__dirname", "process", "Buffer", (typeof v.d === "string" ? v.d : td.decode(v.d)) + `\n//# sourceURL=${p}`);
    fn.call(MAIN.exports, MAIN.exports, req, MAIN, p, pathMod.dirname(p), processShim, BufferShim);
  } catch (err) { if (!(err instanceof ExitSignal)) fail(err); }
};
