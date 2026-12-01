(() => {
  "use strict";
  const CFG = window.SETLIST_CONFIG;
  const $ = (id) => document.getElementById(id);
  const LS = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  };

  const state = {
    sourceIdx: LS.get("sourceIdx") ?? 0,
    headers: [],
    rows: [],          // [{cells: {...}, title, subtitle, highlights:[[k,v]], search}]
    filtered: [],
    current: 0,        // índice em rows
    mode: LS.get("mode") || "list",
  };

  // ---------- CSV ----------
  function parseCSV(text) {
    const rows = []; let row = []; let cell = ""; let q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += c;
      } else if (c === '"') q = true;
      else if (c === ",") { row.push(cell); cell = ""; }
      else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
      else if (c !== "\r") cell += c;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }

  const norm = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

  function buildModel(csvText) {
    const raw = parseCSV(csvText).filter((r) => r.some((c) => c.trim() !== ""));
    if (!raw.length) return { headers: [], rows: [] };
    const headers = raw[0].map((h, i) => h.trim() || `Coluna ${i + 1}`);
    const nh = headers.map(norm);
    const find = (re) => nh.findIndex((h) => re.test(h));
    const ni = CFG.columns.number ? find(CFG.columns.number) : -1;
    let ti = find(CFG.columns.title); if (ti < 0) ti = ni === 0 ? 1 : 0;
    const si = find(CFG.columns.subtitle);
    const hi = nh.map((h, i) => (CFG.columns.highlight.test(h) && ![ti, si, ni].includes(i) ? i : -1)).filter((i) => i >= 0);
    const sep = CFG.lineSeparator;
    const mi = CFG.modeColumn ? find(CFG.modeColumn) : -1;
    const modeOf = (v) => {
      const n = norm(v);
      const key = Object.keys(CFG.modes || {}).find((k) => n.startsWith(k));
      return key ? CFG.modes[key] : null;
    };

    const rows = raw.slice(1).map((r, idx) => {
      const get = (i) => (i >= 0 ? (r[i] || "").replace(/[​-‍﻿]/g, "").trim() : "");
      const title = get(ti);
      if (!title) return null;
      const fields = headers
        .map((h, i) => [h, sep ? get(i).split(sep).join("\n") : get(i), i])
        .filter(([, v, i]) => v && ![ti, si, ni].includes(i) && !hi.includes(i));
      const numRaw = get(ni);
      return {
        num: numRaw ? numRaw.replace(/\.0+$/, "") : String(idx + 1),
        title,
        subtitle: get(si),
        highlights: hi.map((i) => [headers[i], get(i), i === mi]).filter(([, v]) => v),
        mode: modeOf(get(mi)),
        fields,
        search: norm(title),
      };
    }).filter(Boolean);
    return { headers, rows };
  }

  // ---------- Dados ----------
  const cacheKey = () => `csv:${CFG.sources[state.sourceIdx]?.url}`;

  function apply(csvText) {
    const m = buildModel(csvText);
    state.headers = m.headers;
    state.rows = m.rows;
    state.current = Math.min(LS.get(cacheKey() + ":cur") ?? 0, Math.max(0, m.rows.length - 1));
    filter();
    render();
  }

  function setStatus(msg, warn) {
    const el = $("status"); el.textContent = msg; el.classList.toggle("warn", !!warn);
  }

  function fmtDate(ts) {
    return new Date(ts).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  }

  function loadCached() {
    const c = LS.get(cacheKey());
    if (c) { apply(c.text); setStatus(`Salvo no aparelho · atualizado em ${fmtDate(c.ts)}`); return true; }
    return false;
  }

  async function sync() {
    const src = CFG.sources[state.sourceIdx];
    const isLocal = ["localhost", "127.0.0.1"].includes(location.hostname);
    // Sem URL configurada e rodando local: usa o sample.csv da pasta (para testes).
    const url = src && /^https?:/.test(src.url) ? src.url : isLocal ? "sample.csv" : null;
    if (!url) { setStatus("Configure a URL do CSV em config.js", true); return; }
    const btn = $("sync"); btn.classList.add("spinning");
    try {
      const res = await fetch(url + (url.includes("?") ? "&" : "?") + "_=" + Date.now(), { cache: "no-store" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const text = await res.text();
      if (/^\s*</.test(text)) throw new Error("A URL não retornou CSV (a planilha está publicada?)");
      const ts = Date.now();
      LS.set(cacheKey(), { text, ts });
      apply(text);
      setStatus(`Sincronizado · ${fmtDate(ts)} · ${state.rows.length} músicas`);
    } catch (e) {
      const c = LS.get(cacheKey());
      setStatus(c ? `Offline · usando cópia de ${fmtDate(c.ts)}` : `Sem dados: ${e.message}`, true);
    } finally {
      btn.classList.remove("spinning");
    }
  }

  // ---------- Render ----------
  function esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function linkify(s) {
    return esc(s).replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}" target="_blank" rel="noopener">${u}</a>`);
  }

  function filter() {
    const q = norm($("search").value);
    state.filtered = state.rows.map((r, i) => i).filter((i) => !q || q.split(/\s+/).every((t) => state.rows[i].search.includes(t)));
  }

  function renderList() {
    const ol = $("list");
    ol.innerHTML = state.filtered.map((i) => {
      const r = state.rows[i];
      const h = r.highlights[0] ? r.highlights[0][1] : "";
      return `<li data-i="${i}"${modeStyle(r)}><span class="num">${esc(r.num)}</span><span class="txt"><div class="t">${esc(r.title)}</div>${r.subtitle ? `<div class="s">${esc(r.subtitle)}</div>` : ""}</span>${h ? `<span class="h">${esc(h)}</span>` : ""}</li>`;
    }).join("");
    const empty = $("empty");
    empty.hidden = state.filtered.length > 0;
    ol.hidden = !empty.hidden;
    empty.textContent = state.rows.length ? "Nenhuma música encontrada." : "Nenhum dado ainda. Toque em ⟳ para sincronizar.";
  }

  // Variáveis CSS com a cor do modo da ToneX (vazio se não houver modo).
  function modeStyle(r) {
    return r.mode ? ` style="--mode:${esc(r.mode.color)};--mode-text:${esc(r.mode.text)}"` : "";
  }

  // Destaques grandes (TOM) numa linha; os menores (SOLO, TIMBRE, MODO) na linha de baixo.
  const isBig = (k) => !!CFG.columns.bigHighlight && CFG.columns.bigHighlight.test(norm(k));
  function chipRow(r, items, cls) {
    if (!items.length) return "";
    return `<div class="chips">${items.map(([k, v, isMode]) =>
      `<div class="chip${cls}${isMode && r.mode ? " modechip" : ""}"><span class="k">${esc(k)}</span><span class="v">${esc(v)}</span></div>`).join("")}</div>`;
  }

  function renderStage() {
    const r = state.rows[state.current];
    const stage = $("stage");
    stage.style.setProperty("--mode", r && r.mode ? r.mode.color : "transparent");
    stage.style.setProperty("--mode-text", r && r.mode ? r.mode.text : "inherit");
    if (!r) { stage.innerHTML = `<p class="empty">Nenhuma música.</p>`; $("counter").textContent = ""; return; }
    stage.innerHTML =
      `<div class="numtag">#${esc(r.num)}</div><h2>${esc(r.title)}</h2>` +
      (r.subtitle ? `<div class="sub">${esc(r.subtitle)}</div>` : "") +
      chipRow(r, r.highlights.filter(([k]) => isBig(k)), "") +
      chipRow(r, r.highlights.filter(([k]) => !isBig(k)), " small") +
      r.fields.map(([k, v]) => `<div class="field"><div class="k">${esc(k)}</div><div class="v">${linkify(v)}</div></div>`).join("");
    stage.scrollTop = 0;
    $("counter").textContent = `${state.current + 1} / ${state.rows.length}`;
    $("prev").disabled = state.current <= 0;
    $("next").disabled = state.current >= state.rows.length - 1;
    LS.set(cacheKey() + ":cur", state.current);
  }

  function render() {
    const stageMode = state.mode === "stage";
    $("listView").hidden = stageMode;
    $("stageView").hidden = !stageMode;
    $("toggle").textContent = stageMode ? "Lista" : "Palco";
    stageMode ? renderStage() : renderList();
  }

  function setMode(m) { state.mode = m; LS.set("mode", m); render(); }
  function go(delta) {
    const n = state.current + delta;
    if (n >= 0 && n < state.rows.length) { state.current = n; renderStage(); }
  }

  // ---------- Eventos ----------
  $("toggle").onclick = () => setMode(state.mode === "stage" ? "list" : "stage");
  $("sync").onclick = sync;
  $("search").oninput = () => { filter(); renderList(); };
  $("search").onkeydown = (e) => {
    if (e.key === "Enter" && state.filtered.length) { state.current = state.filtered[0]; $("search").blur(); setMode("stage"); }
  };
  $("list").onclick = (e) => {
    const li = e.target.closest("li[data-i]");
    if (li) { state.current = +li.dataset.i; setMode("stage"); }
  };
  // Zoom (A− / A+): escala lista e palco, salvo no aparelho.
  let zoom = LS.get("zoom") || 1;
  function setZoom(z) {
    zoom = Math.round(Math.min(2.5, Math.max(0.6, z)) * 10) / 10;
    document.documentElement.style.setProperty("--zoom", zoom);
    LS.set("zoom", zoom);
    $("zoomOut").disabled = zoom <= 0.6;
    $("zoomIn").disabled = zoom >= 2.5;
  }
  setZoom(zoom);
  $("zoomOut").onclick = () => setZoom(zoom - 0.1);
  $("zoomIn").onclick = () => setZoom(zoom + 0.1);

  $("prev").onclick = () => go(-1);
  $("next").onclick = () => go(1);
  document.addEventListener("keydown", (e) => {
    if (state.mode !== "stage") return;
    if (["ArrowRight", "PageDown", " "].includes(e.key)) { e.preventDefault(); go(1); }   // compatível com pedal Bluetooth
    if (["ArrowLeft", "PageUp"].includes(e.key)) { e.preventDefault(); go(-1); }
  });

  // Swipe no palco
  let sx = 0, sy = 0;
  const stage = $("stage");
  stage.addEventListener("touchstart", (e) => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
  stage.addEventListener("touchend", (e) => {
    const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
  }, { passive: true });

  // Seletor de setlists (se houver mais de um)
  const sel = $("source");
  if (CFG.sources.length > 1) {
    sel.hidden = false; $("appName").hidden = true;
    sel.innerHTML = CFG.sources.map((s, i) => `<option value="${i}">${esc(s.name)}</option>`).join("");
    if (state.sourceIdx >= CFG.sources.length) state.sourceIdx = 0;
    sel.value = state.sourceIdx;
    sel.onchange = () => { state.sourceIdx = +sel.value; LS.set("sourceIdx", state.sourceIdx); $("search").value = ""; if (!loadCached()) apply(""); sync(); };
  } else {
    state.sourceIdx = 0;
  }
  $("appName").textContent = CFG.appName;
  document.title = CFG.appName;

  // ---------- Início ----------
  if (!loadCached()) { apply(""); setStatus("Carregando…"); }
  render();
  sync();
  window.addEventListener("online", sync);

  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
