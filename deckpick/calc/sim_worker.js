let wasm = null, ready = null;
onmessage = async (e) => {
  const m = e.data;
  if (m.cmd === "init") {
    ready = (async () => { wasm = await import(m.js); await wasm.default(m.wasm); wasm.warm_calc(); })();
    try { await ready; postMessage({ ready: true }); } catch (err) { postMessage({ err: String((err && err.message) || err) }); }
    return;
  }
  if (m.cmd === "port") {
    const port = e.ports[0];
    port.onmessage = async (ev) => {
      const q = ev.data;
      try { await ready; port.postMessage({ id: q.id, out: wasm.play_batch(q.lines) }); }
      catch (err) { port.postMessage({ id: q.id, err: String((err && err.message) || err) }); }
    };
  }
};
