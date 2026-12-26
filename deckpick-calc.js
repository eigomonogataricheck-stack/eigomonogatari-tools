/* デッキ選びの計算の窓口。計算はすべてこの端末のブラウザの中で行い、外へは何も送らない。
 *   DeckpickCalc.fetch(path, opts) … /propose・/h10state・/stop・/dayavg・/dayavgstate・/cancel に答える
 *   DeckpickCalc.getStore = () => 今の記録(日程と補正を計算に渡す)
 * 中身は 03_仮想対戦/本体/web/deck_finder_pub/browser/local_calc.js と同じ流れ。計算の部品は deckpick/calc/
 * (03_仮想対戦/本体 の node tools/lab/w34_site_build.js <deckpick フォルダ> で作る物なので、直接直さない)。 */
(function () {
  "use strict";
  const VER = "20261223-dp15", BASE = new URL("deckpick/calc/", document.baseURI).href, at = (f) => `${BASE}${f}?v=${VER}`;
  const FILE = { "compat/vec_k16.chars.json": "chars_vec.json", "compat/vec_k16.chars.bin": "chars_vec.bin", "compat/roster_feat.json": "chars_feat.json", "compat/roster.json": "chars.json" };
  const HC = Math.max(1, Math.min(8, navigator.hardwareConcurrency || 4));
  const SRC = ["tools/env_deck_bench.js", "tools/vgen.js", "tools/vchar.js", "tools/deck_opt.js", "tools/spec/char_space_spec2.json",
    "web/deck_finder_pub/h10.js", "web/deck_finder_pub/dayavg.js", "web/decks.json", "web/roster.json",
    "compat/vec_k16.chars.json", "compat/vec_k16.chars.bin", "compat/roster_feat.json", "compat/roster.json"];
  const STOPF = "/v/tmp/h10_stop.flag", STORE = "/v/tools/out/deck_finder/store.json";
  const BASE_ENV = { PYTHON: "python", PYTHONUTF8: "1", SET_THREADS: String(HC), DF_COMPAT_DIR: "/v/compat", DF_ROSTER_JSON: "/v/compat/roster.json" };

  /* ---------- 読み込み(1回だけ) ---------- */
  let filesP = null, modelP = null;
  const loadFiles = () => filesP || (filesP = (async () => {
    const out = {};
    await Promise.all(SRC.map(async (rel) => {
      const r = await fetch(at(FILE[rel] || rel.split("/").pop())); if (!r.ok) throw new Error(`計算の部品を読めません(${r.status})`);
      out["/v/" + rel] = rel.endsWith(".bin") ? await r.arrayBuffer() : await r.text();
    }));
    if (DeckpickCalc.extra.length) addChars(out);
    const model = await loadModel();
    out["/v/model.onnx"] = `onnx ${model.byteLength}`;   // 貯めの鍵の目印だけ(本体は係が持つ)
    out["/v/policy_fix18.txt"] = "rsim_wasm w31 20261224";
    out["/v/tools/rsim_op/Cargo.toml"] = "browser";
    return out;
  })().catch((e) => { filesP = null; throw e; }));
  /* 図鑑の「新キャラ」(DeckpickCalc.extra = zukanToRoster の形)を、キャラの表の後ろに足す。
     数値の並び(chars_vec.bin)は battle-compat.js の CompatAI が同じ式で作る(元の表との差は 0.000004 以下)。
     貯めの鍵はファイルの大きさで決まるので、中身が変わったら使い回さないように、名簿の後ろの空白の数を中身で変える */
  function addChars(out) {
    const V = "/v/compat/vec_k16.chars", L = DeckpickCalc.extra, M = JSON.parse(out[V + ".json"]), feat = JSON.parse(out["/v/compat/roster_feat.json"]), ros = JSON.parse(out["/v/compat/roster.json"]);
    if (CompatAI.tag !== M.tag) throw new Error("相性AIの版が違います");
    const more = new Float32Array(L.length * 10 * (1 + 5 * M.k)); let at = 0, sum = 7;
    for (const r of L) {
      for (const s of CompatAI.vecs(r, false)) for (const v of s) { more.set(v, at); at += v.length; }
      M.chars.push({ id: r.id, n: r.n, cost: r.cost, leg: r.r === "伝", attrs: r.attrs });
      feat.push({ id: r.id, n: r.n, cost: r.cost, r: r.r, attrs: r.attrs, feat: [...CompatAI.featOf(r, false)] }); ros.push(r);
    }
    M.n = M.chars.length; for (const x of JSON.stringify(L)) sum = (sum * 31 + x.codePointAt(0)) % 4093;
    const old = new Uint8Array(out[V + ".bin"]), all = new Uint8Array(old.length + more.byteLength); all.set(old); all.set(new Uint8Array(more.buffer), old.length);
    out[V + ".json"] = JSON.stringify(M); out[V + ".bin"] = all.buffer; out["/v/compat/roster_feat.json"] = JSON.stringify(feat); out["/v/compat/roster.json"] = JSON.stringify(ros) + " ".repeat(sum);
  }
  const loadModel = () => modelP || (modelP = fetch(new URL(`deckpick-model.bin?v=${VER}`, document.baseURI)).then((r) => { if (!r.ok) throw new Error(`相性AIを読めません(${r.status})`); return r.arrayBuffer(); }).catch((e) => { modelP = null; throw e; }));

  /* ---------- 係(使い回す) ---------- */
  const pools = {};
  function pool(kind) {
    if (pools[kind]) return pools[kind];
    return (pools[kind] = (async () => {
      const init = kind === "score" ? { cmd: "init", model: await loadModel(), wasm: ["wasm/deckpick-fast.wasm", "wasm/deckpick.wasm"].map((f) => new URL(`${f}?v=${VER}`, document.baseURI).href) } : { cmd: "init", js: new URL("wasm/rsim_wasm.js?v=20261224-w31", document.baseURI).href, wasm: new URL("wasm/rsim_wasm_bg.wasm?v=20261224-w31", document.baseURI).href };
      const ws = Array.from({ length: HC }, () => (kind === "score" ? new Worker(`deckpick-score-worker.js?v=${VER}`) : new Worker(at("sim_worker.js"), { type: "module" })));
      await Promise.all(ws.map((w) => new Promise((res, rej) => { w.onmessage = (e) => (e.data.err ? rej(new Error(e.data.err)) : res()); w.onerror = (e) => rej(new Error(e.message || "係を起動できません")); w.postMessage(init); })));
      return ws;
    })().catch((e) => { delete pools[kind]; throw e; }));
  }

  /* ---------- 貯め(IndexedDB) ---------- */
  const DISK = new Map();
  let dbP = null;
  const db = () => dbP || (dbP = new Promise((res, rej) => {
    const r = indexedDB.open("eigoDeckpickCalc", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("disk");
    r.onsuccess = () => {
      const d = r.result, tx = d.transaction("disk", "readonly"), st = tx.objectStore("disk"), c = st.openCursor();
      c.onsuccess = () => { const cur = c.result; if (cur) { DISK.set(cur.key, cur.value); cur.continue(); } else res(d); };
      c.onerror = () => res(d);
    };
    r.onerror = () => rej(r.error);
  }).catch(() => null));
  async function saveDisk(ch) {
    const d = await db();
    for (const [k, v] of Object.entries(ch)) { if (v) DISK.set(k, v); else DISK.delete(k); }
    if (!d) return;
    try { const tx = d.transaction("disk", "readwrite"), st = tx.objectStore("disk"); for (const [k, v] of Object.entries(ch)) { if (v) st.put(v, k); else st.delete(k); } } catch (e) {}
  }

  /* ---------- 1回の計算 ---------- */
  async function run(script, stdin, env, kind, on, given) {
    const [files, ws] = await Promise.all([loadFiles(), pool(kind), db()]);
    const store = given || (DeckpickCalc.getStore ? DeckpickCalc.getStore() : null);
    const all = { ...files, [STORE]: JSON.stringify(store || {}) };
    const disk = {}; for (const [k, v] of DISK) disk[k] = v;
    const w = new Worker(at("conductor.js")), ports = ws.map((x) => { const ch = new MessageChannel(); x.postMessage({ cmd: "port" }, [ch.port2]); return ch.port1; });
    w.onmessage = (e) => { const m = e.data; if (m.disk) saveDisk(m.disk); else on(m); };
    w.onerror = (e) => { e.preventDefault(); on({ log: e.message || "計算が止まりました" }); on({ exit: true, code: 1 }); };
    w.postMessage({ cmd: "run", script, stdin, env: { ...BASE_ENV, ...env }, files: all, disk, hc: HC, score: kind === "score" ? ports.length : 0 }, ports);
    return w;
  }

  /* ---------- 相性AIで探す(h10.js) ---------- */
  const H = { gen: 0, w: null, last: null, running: false, stopped: false, err: "", t0: 0, sec: 0, log: "", timer: null };
  function h10Kill() { if (H.w) H.w.terminate(); H.w = null; clearTimeout(H.timer); if (H.running) { H.running = false; H.sec = (Date.now() - H.t0) / 1000; } }
  function h10Start(body) {
    h10Kill(); H.gen++;
    let limit = 300; try { limit = Math.min(900, Math.max(5, Math.floor(Number(JSON.parse(body).limit) || 10))); } catch (e) {}
    const gen = H.gen; Object.assign(H, { last: null, running: true, stopped: false, err: "", t0: Date.now(), log: "" });
    H.timer = setTimeout(() => { if (gen === H.gen) h10Kill(); }, (Math.max(limit, 600) + 30) * 1000);
    run("/v/web/deck_finder_pub/h10.js", body, { H10_LIMIT: String(limit), H10_STOP_FILE: STOPF, K17: "/v/model.onnx" }, "score", (m) => {
      if (gen !== H.gen) return;
      if (m.line) { try { const j = JSON.parse(m.line); H.last = j; if (j.done) end(0); } catch (e) {} }
      else if (m.log) H.log = (H.log + m.log).slice(-2000);
      else if (m.exit) end(m.code);
    }).then((w) => { if (gen === H.gen && H.running) H.w = w; else w.terminate(); }).catch((e) => { if (gen === H.gen) { H.log = String((e && e.message) || e); end(1); } });
    function end(code) {
      if (gen !== H.gen || !H.running) return;
      H.running = false; H.sec = (Date.now() - H.t0) / 1000; clearTimeout(H.timer);
      if (code !== 0 && !H.stopped) H.err = H.log.trim().slice(-300) || `計算が終了コード ${code} で終わりました`;
      if (H.w) { H.w.terminate(); H.w = null; }
    }
    return gen;
  }
  function h10Stop(job) {
    if (job !== H.gen || !H.running || H.stopped) return;
    H.stopped = true;
    if (H.w) H.w.postMessage({ cmd: "touch", path: STOPF });
    setTimeout(() => { if (job === H.gen && H.running) h10Kill(); }, 25000);
  }
  const h10State = () => ({ job: H.gen, running: H.running, stopped: H.stopped, err: H.err, sec: H.running ? (Date.now() - H.t0) / 1000 : H.sec, data: H.last });

  /* ---------- その日の平均(dayavg.js) ---------- */
  const D = { gen: 0, w: null, last: null, running: false, err: "", log: "" };
  function dayKill() { if (D.w) D.w.terminate(); D.w = null; D.running = false; }
  function dayStart(body) {
    dayKill(); D.gen++;
    if (body == null) return null;
    const gen = D.gen; Object.assign(D, { last: null, running: true, err: "", log: "" });
    run("/v/web/deck_finder_pub/dayavg.js", body, { DAYAVG_DIR: "/v/tools/out/deck_finder/dayavg_pub", RSIM_OP_POLICY: "/v/policy_fix18.txt" }, "sim", (m) => {
      if (gen !== D.gen) return;
      if (m.line) { try { const j = JSON.parse(m.line); D.last = j; if (j.done) end(0); } catch (e) {} }
      else if (m.log) D.log = (D.log + m.log).slice(-2000);
      else if (m.exit) end(m.code);
    }).then((w) => { if (gen === D.gen && D.running) D.w = w; else w.terminate(); }).catch((e) => { if (gen === D.gen) { D.log = String((e && e.message) || e); end(1); } });
    function end(code) {
      if (gen !== D.gen || !D.running) return;
      D.running = false; if (code !== 0) D.err = D.log.trim().slice(-300) || `計算が終了コード ${code} で終わりました`;
      if (D.w) { D.w.terminate(); D.w = null; }
    }
    return gen;
  }
  const dayState = () => ({ job: D.gen, running: D.running, err: D.err, data: D.last });

  /* ---------- 窓口 ---------- */
  const reply = (o, code = 200) => Promise.resolve({ ok: code === 200, status: code, json: async () => o, text: async () => (typeof o === "string" ? o : JSON.stringify(o)) });
  async function localFetch(url, opts = {}) {
    const p = String(url).split("?")[0], body = opts.body;
    try {
      if (p === "/propose") return reply({ job: h10Start(body) });
      if (p === "/h10state") return reply(h10State());
      if (p === "/stop") { h10Stop(Number(JSON.parse(body).job)); return reply("ok"); }
      if (p === "/dayavg") return reply({ job: dayStart(body) });
      if (p === "/dayavgstate") return reply(dayState());
      if (p === "/cancel") { h10Kill(); H.gen++; dayStart(null); return reply("ok"); }
    } catch (e) { return reply(`error: ${(e && e.message) || e}`, 400); }
    return reply("not found", 404);
  }
  /** 1回動かして全部の行を返す(デッキ選びの画面の状態は変えない。練習場の dojo-gen.js も使う。store = 渡す条件)。env で H10_NOCACHE などを足せる */
  function test(script, stdin, env, kind, store) {
    const t0 = performance.now(), lines = []; let log = "";
    return new Promise((res) => {
      let w = null, fin = false;
      const end = (code) => { if (fin) return; fin = true; if (w) w.terminate(); res({ lines, log, code, sec: (performance.now() - t0) / 1000 }); };
      run(script, stdin, env || {}, kind, (m) => { if (m.line) { lines.push(JSON.parse(m.line)); if (lines[lines.length - 1].done) end(0); } else if (m.log) log += m.log; else if (m.exit) end(m.code); }, store)
        .then((x) => { w = x; if (fin) x.terminate(); }).catch((e) => { log += String(e && e.stack || e); end(1); });
    });
  }
  /** 先に読み込みと係の起動を済ませる(画面を開いた時など) */
  const warm = () => Promise.all([loadFiles(), pool("score"), pool("sim"), db()]);
  window.DeckpickCalc = { fetch: localFetch, warm, test, getStore: null, extra: [], hc: HC, _H: H, _D: D };
})();
