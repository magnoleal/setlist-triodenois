(() => {
  "use strict";
  const CFG = window.SETLIST_CONFIG;
  const $ = (id) => document.getElementById(id);
  const LS = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  };
  const norm = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

  // Perfil: ?perfil=bateria na URL tem prioridade e fica salvo.
  const urlProfile = new URLSearchParams(location.search).get("perfil");
  if (urlProfile && CFG.profiles[norm(urlProfile)]) LS.set("profile", norm(urlProfile));

  const state = {
    sourceIdx: LS.get("sourceIdx") ?? 0,
    rows: [],          // [{num, title, search, cells: {colunaNormalizada: {k, v}}, video, mode}]
    filtered: [],
    current: 0,        // índice em rows
    mode: LS.get("mode") || "list",
    profile: CFG.profiles[LS.get("profile")] ? LS.get("profile") : CFG.defaultProfile,
    pulse: false,      // metrônomo (perfil bateria)
    sound: LS.get("sound") ?? true,   // click sonoro do metrônomo
    tapped: {},        // BPM medido no TAP por música (só nesta sessão, neste aparelho)
    sax: { soprano: "tenor", baritono: "alto" }[LS.get("sax")] || LS.get("sax") || "alto",   // tipo de sax (perfil sax)
  };
  const P = () => CFG.profiles[state.profile];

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

  function modeOf(v) {
    const n = norm(v);
    const key = Object.keys(CFG.modes || {}).find((k) => n.startsWith(k));
    return key ? CFG.modes[key] : null;
  }

  function buildModel(csvText) {
    const raw = parseCSV(csvText).filter((r) => r.some((c) => c.trim() !== ""));
    if (!raw.length) return [];
    const headers = raw[0].map((h, i) => h.trim() || `Coluna ${i + 1}`);
    const nh = headers.map(norm);
    const find = (re) => nh.findIndex((h) => re.test(h));
    const ni = find(CFG.columns.number);
    let ti = find(CFG.columns.title); if (ti < 0) ti = ni === 0 ? 1 : 0;
    const vi = find(CFG.columns.video);
    const sep = CFG.lineSeparator;

    return raw.slice(1).map((r, idx) => {
      const get = (i) => (i >= 0 ? (r[i] || "").replace(/[​-‍﻿]/g, "").trim() : "");
      const title = get(ti);
      if (!title) return null;
      const cells = {};
      headers.forEach((h, i) => {
        if (i === ti || i === ni || i === vi) return;
        const v = get(i);
        if (v) cells[nh[i]] = { k: h, v: sep ? v.split(sep).join("\n") : v };
      });
      const numRaw = get(ni);
      return {
        num: numRaw ? numRaw.replace(/\.0+$/, "") : String(idx + 1),
        title,
        search: norm(title),
        cells,
        video: videoUrl(get(vi)),
        mode: cells[CFG.modeColumn] ? modeOf(cells[CFG.modeColumn].v) : null,
      };
    }).filter(Boolean);
  }

  function videoUrl(v) {
    if (!v) return "";
    if (/^https?:\/\//.test(v)) return v;
    if (/^[\w-]{11}$/.test(v)) return `https://www.youtube.com/watch?v=${v}`;
    return "";
  }

  // ---------- Dados ----------
  const cacheKey = () => `csv:${CFG.sources[state.sourceIdx]?.url}`;

  function apply(csvText) {
    state.rows = applyOverrides(buildModel(csvText));
    state.current = Math.min(LS.get(cacheKey() + ":cur") ?? 0, Math.max(0, state.rows.length - 1));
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
      setStatus(notice || `Sincronizado · ${fmtDate(ts)} · ${state.rows.length} músicas`, notice.startsWith("⚠"));
      notice = "";
      flush();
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

  // Campos do perfil atual que existem na música: [{key, k, v}]
  const pick = (r, keys) => (keys || []).filter((key) => r.cells[key]).map((key) => ({ key, ...r.cells[key] }));
  const tonex = (r) => (P().tonex && r.mode ? r.mode : null);
  const sheetBpm = (r) => { const c = r.cells.bpm; const n = c && parseFloat(c.v.replace(",", ".")); return n > 20 && n < 400 ? n : 0; };
  const tappedOf = (r) => state.tapped[`${r.num}|${norm(r.title)}`] || 0;
  const bpmOf = (r) => tappedOf(r) || sheetBpm(r);   // o TAP tem prioridade sobre a planilha
  // ---------- Transposição (perfil sax) ----------
  const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  const MAJ = ["C", "Db", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];   // grafia mais comum de tonalidades
  const MIN = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "G#", "A", "Bb", "B"];
  // Transpõe cada nota do texto ("F#m / Bm" → "D#m / G#m"...). Palavras que não são notas ficam iguais.
  function transpose(s, n) {
    return s.replace(/\b([A-G])([#b♯♭]?)(m?)(?![a-zA-Z])/g, (_, l, acc, m) => {
      const pc = (PC[l] + (/[#♯]/.test(acc) ? 1 : /[b♭]/.test(acc) ? -1 : 0) + n + 24) % 12;
      return (m ? MIN : MAJ)[pc] + m;
    });
  }
  const saxType = () => CFG.saxTypes.find((t) => t.id === state.sax) || CFG.saxTypes[0];

  // Cópia da música para exibição: BPM do TAP no lugar do da planilha e, no perfil sax, tom transposto.
  function viewOf(r) {
    const t = tappedOf(r);
    let cells = t ? { ...r.cells, bpm: { k: "BPM (TAP)", v: String(t) } } : r.cells;
    if (P().transpose && r.cells.tom) {
      const s = saxType();
      cells = { ...cells, tom: { k: "Tom do sax", v: transpose(r.cells.tom.v, s.shift) },
        "tom real": { k: "Tom real", v: r.cells.tom.v } };
    }
    return cells === r.cells ? r : { ...r, cells };
  }

  function saxPicker() {
    return `<div class="saxsel">${CFG.saxTypes.map((t) =>
      `<button data-sax="${t.id}"${t.id === saxType().id ? ` class="on"` : ""}>${esc(t.label)}</button>`).join("")}</div>`;
  }

  function filter() {
    const q = norm($("search").value);
    state.filtered = state.rows.map((r, i) => i).filter((i) => !q || q.split(/\s+/).every((t) => state.rows[i].search.includes(t)));
  }

  // Variáveis CSS com a cor do modo da ToneX (vazio se não houver modo ou perfil sem tonex).
  function modeStyle(r) {
    const m = tonex(r);
    return m ? ` style="--mode:${esc(m.color)};--mode-text:${esc(m.text)}"` : "";
  }

  function renderList() {
    const ol = $("list");
    ol.innerHTML = state.filtered.map((i) => {
      const r = state.rows[i];
      const h = pick(viewOf(r), P().big)[0];
      return `<li data-i="${i}"${modeStyle(r)}><span class="num">${esc(r.num)}</span><span class="txt"><div class="t">${esc(r.title)}</div></span>${h ? `<span class="h">${esc(h.v)}</span>` : ""}</li>`;
    }).join("");
    const empty = $("empty");
    empty.hidden = state.filtered.length > 0;
    ol.hidden = !empty.hidden;
    empty.textContent = state.rows.length ? "Nenhuma música encontrada." : "Nenhum dado ainda. Toque em ⟳ para sincronizar.";
  }

  function chipRow(r, items, cls) {
    if (!items.length) return "";
    return `<div class="chips">${items.map(({ key, k, v }) => {
      const isMode = key === CFG.modeColumn && tonex(r);
      const isBpm = key === "bpm" && P().tap && bpmOf(r);
      return `<div class="chip${cls}${isMode ? " modechip" : ""}${isBpm ? " bpmchip" : ""}${key === "tom real" ? " mutedchip" : ""}"${isBpm ? ` id="bpmChip" role="button" aria-label="Ligar/desligar pulso"` : ""}>` +
        `<span class="k"${isBpm ? ` id="bpmLbl"` : ""}>${esc(k)}${isBpm ? (state.pulse ? " · metrônomo ON" : " · toque p/ metrônomo") : ""}</span>` +
        `<span class="v"${isBpm ? ` id="bpmVal"` : ""}>${esc(v)}</span></div>`;
    }).join("")}</div>`;
  }

  function renderStage() {
    const r = state.rows[state.current];
    const stage = $("stage");
    const m = r && tonex(r);
    stage.style.setProperty("--mode", m ? m.color : "transparent");
    stage.style.setProperty("--mode-text", m ? m.text : "inherit");
    if (!r) { stage.innerHTML = `<p class="empty">Nenhuma música.</p>`; $("counter").textContent = ""; return; }
    const p = P();
    const bpm = bpmOf(r);
    stage.style.setProperty("--beat", bpm ? `${60 / bpm}s` : "1s");
    stage.innerHTML =
      `<div class="numtag">#${esc(r.num)}</div><h2>${esc(r.title)}</h2>` +
      chipRow(r, pick(viewOf(r), p.big), "") +
      chipRow(r, pick(viewOf(r), p.small), " small") +
      (p.transpose ? saxPicker() : "") +
      (p.tap ? `<div class="tapbox"><button id="tap" class="tapbtn">TAP</button><span id="tapv" class="tapv">${tapBpm ? `${tapBpm} BPM` : "toque no ritmo"}</span>` +
        revertBtn(r) + soundBtn() + `</div>` + editorBox() : "") +
      pick(r, p.body).map(({ key, k, v }) => (CFG.lyricsColumns || []).includes(key)
        ? `<div class="field lyrics"><div class="v">${esc(v)}</div></div>`
        : `<div class="field"><div class="k">${esc(k)}</div><div class="v">${linkify(v)}</div></div>`).join("") +
      (r.video ? `<a class="listen" href="${esc(r.video)}" target="_blank" rel="noopener">▶ Ouvir no YouTube</a>` : "");
    const on = !!(state.pulse && bpm && p.tap);
    stage.classList.toggle("pulsing", on);
    if (on) metroStart(bpm); else metroStop();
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
    if (!stageMode) metroStop();
    stageMode ? renderStage() : renderList();
    keepAwake();
  }

  function setMode(m) { state.mode = m; LS.set("mode", m); render(); }
  function go(delta) {
    const n = state.current + delta;
    if (n >= 0 && n < state.rows.length) { state.current = n; resetTap(); renderStage(); }
  }

  // ---------- Edição: salvar BPM na planilha (via Apps Script) ----------
  // A URL do script e a senha chegam pelo link de ativação (#ativar=...) e ficam só neste aparelho.
  const editor = () => LS.get("editor");
  const rowKey = (r) => `${r.num}|${norm(r.title)}`;
  const queue = () => LS.get("queue") || [];
  const overrides = () => LS.get("overrides") || {};   // valor salvo aguardando o CSV publicado atualizar

  function b64urlDecode(s) {
    s = s.replace(/-/g, "+").replace(/_/g, "/");
    while (s.length % 4) s += "=";
    return new TextDecoder().decode(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)));
  }

  // Erros: kind "offline" (sem internet) ou "script" (script não respondeu JSON:
  // implantação sem acesso "Qualquer pessoa", versão não implantada, erro no script…)
  async function api(body) {
    const ed = editor();
    let res;
    try {
      res = await fetch(ed.u, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },   // evita preflight CORS
        body: JSON.stringify({ ...body, key: ed.k }),
      });
    } catch {
      throw Object.assign(new Error("fetch"), { kind: navigator.onLine ? "script" : "offline" });
    }
    const txt = await res.text();
    try { return JSON.parse(txt); }
    catch { throw Object.assign(new Error(`HTTP ${res.status}`), { kind: "script" }); }
  }
  const scriptErr = () => "⚠ O script da planilha não respondeu. Tente de novo mais tarde";

  let notice = "";   // mensagem de ativação, mostrada no lugar do "Sincronizado"
  function activateFromHash() {
    const m = location.hash.match(/ativar=([\w-]+)/);
    if (!m) return Promise.resolve();
    history.replaceState(null, "", location.pathname + location.search);   // tira a senha da barra de endereço
    return activate(m[1]);
  }

  // Aceita o link completo ou só o token; usado pelo #ativar= e pelo "colar link".
  async function activate(token) {
    let cfg;
    try {
      cfg = JSON.parse(b64urlDecode(token));
      if (!/^https:\/\/script\.google(usercontent)?\.com\//.test(cfg.u) || !cfg.k) throw new Error();
    } catch { setStatus("Link de ativação inválido", true); return; }
    LS.set("editor", { u: cfg.u, k: cfg.k, name: "" });   // substitui qualquer URL/senha anterior
    try {
      const r = await api({ action: "check" });
      if (r.ok) { LS.set("editor", { u: cfg.u, k: cfg.k, name: r.name }); notice = `✎ Edição ativada para ${r.name}`; }
      else { LS.set("editor", null); notice = "⚠ Este acesso de edição está desativado"; }
    } catch (e) {
      notice = e.kind === "offline" ? "Edição salva · será confirmada quando houver internet" : scriptErr();
    }
    render();
  }

  function saveBpm(r, bpm) {
    const q = queue().filter((x) => x.key !== rowKey(r));
    q.push({ key: rowKey(r), num: r.num, title: r.title, bpm });
    LS.set("queue", q);
    LS.set("overrides", { ...overrides(), [rowKey(r)]: { bpm: String(bpm), ts: Date.now() } });
    r.cells.bpm = { k: (r.cells.bpm && r.cells.bpm.k) || "BPM", v: String(bpm) };
    delete state.tapped[rowKey(r)];   // agora é o valor da planilha
    renderStage();
    flush();
  }

  let flushing = false;
  async function flush() {
    if (flushing || !editor()) return;
    flushing = true;
    try {
      let q = queue();
      while (q.length) {
        const it = q[0];
        let r;
        try { r = await api({ action: "setBpm", num: it.num, title: it.title, bpm: it.bpm }); }
        catch (e) {
          setStatus(e.kind === "offline" ? `Sem internet · ${q.length} ajuste(s) aguardando envio` : `${scriptErr()} · ${q.length} na fila`, true);
          return;
        }
        if (r.denied) {
          LS.set("editor", null); LS.set("queue", []);
          setStatus("Acesso de edição desativado", true); render(); return;
        }
        setStatus(r.ok ? `✓ BPM ${r.bpm} salvo na planilha (#${it.num})` : `Erro ao salvar #${it.num}: ${r.error}`, !r.ok);
        q = queue().slice(1);
        LS.set("queue", q);
      }
    } finally {
      flushing = false;
      if (state.mode === "stage") renderStage();
    }
  }

  // Aplica BPMs salvos que o CSV publicado ainda não refletiu (cache do Google ~5 min).
  function applyOverrides(rows) {
    const ov = overrides(), keep = {};
    for (const r of rows) {
      const o = ov[rowKey(r)];
      if (!o) continue;
      const fresh = Date.now() - o.ts < 15 * 60 * 1000;
      if ((r.cells.bpm && r.cells.bpm.v) === o.bpm || !fresh) continue;   // CSV já atualizou ou expirou
      r.cells.bpm = { k: (r.cells.bpm && r.cells.bpm.k) || "BPM", v: o.bpm };
      keep[rowKey(r)] = o;
    }
    LS.set("overrides", keep);
    return rows;
  }

  // ---------- Metrônomo (perfil bateria) ----------
  // Agenda os clicks no relógio do Web Audio (preciso) com antecedência de ~120 ms;
  // o pisca visual é disparado no mesmo instante de cada click.
  const ACCENT_EVERY = 4;
  const metro = { ctx: null, timer: null, next: 0, beat: 0, bpm: 0 };
  let wakeLock = null, wakePending = false;

  function metroStart(bpm) {
    if (metro.timer && metro.bpm === bpm) return;   // já tocando neste andamento
    metroStop();
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    metro.ctx = metro.ctx || new AC();
    metro.ctx.resume();
    metro.bpm = bpm; metro.beat = 0;
    metro.next = metro.ctx.currentTime + 0.1;
    metro.timer = setInterval(metroSchedule, 25);
  }

  function metroStop() {
    if (metro.timer) clearInterval(metro.timer);
    metro.timer = null; metro.bpm = 0;
  }

  // ---------- Tela sempre acesa no modo palco ----------
  // O navegador solta o wake lock ao minimizar/trocar de app; ao voltar, pede de novo.
  function keepAwake() {
    const want = state.mode === "stage" && document.visibilityState === "visible";
    if (want && !wakeLock && !wakePending && navigator.wakeLock) {
      wakePending = true;
      navigator.wakeLock.request("screen").then((l) => {
        wakeLock = l;
        l.addEventListener("release", () => { if (wakeLock === l) wakeLock = null; });
        if (state.mode !== "stage") keepAwake();   // saiu do palco enquanto pedia
      }).catch(() => {}).finally(() => { wakePending = false; });
    } else if (!want && wakeLock) {
      try { wakeLock.release(); } catch {}
      wakeLock = null;
    }
  }

  function metroSchedule() {
    const c = metro.ctx, spb = 60 / metro.bpm;
    while (metro.next < c.currentTime + 0.12) {
      const accent = metro.beat % ACCENT_EVERY === 0, t = metro.next;
      if (state.sound) metroClick(t, accent);
      setTimeout(() => metroFlash(accent), Math.max(0, (t - c.currentTime) * 1000));
      metro.next += spb; metro.beat++;
    }
  }

  function metroClick(t, accent) {
    const c = metro.ctx, o = c.createOscillator(), g = c.createGain();
    o.frequency.value = accent ? 1760 : 1100;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(accent ? 1 : 0.6, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    o.connect(g).connect(c.destination);
    o.start(t); o.stop(t + 0.06);
  }

  function metroFlash(accent) {
    const s = $("stage");
    if (!metro.timer) return;
    s.classList.add("beat"); s.classList.toggle("accent", accent);
    setTimeout(() => s.classList.remove("beat", "accent"), 90);
  }

  document.addEventListener("visibilitychange", keepAwake);

  // ---------- Tap tempo (perfil bateria) ----------
  let taps = [], tapBpm = 0;
  function resetTap() { taps = []; tapBpm = 0; }   // cada música começa sem medição
  function tap() {
    const now = performance.now();
    if (taps.length && now - taps[taps.length - 1] > 2000) taps = [];   // pausa > 2s recomeça
    taps.push(now);
    if (taps.length > 8) taps.shift();
    if (taps.length >= 3) {
      const iv = taps.slice(1).map((t, i) => t - taps[i]);
      tapBpm = Math.round(60000 / (iv.reduce((a, b) => a + b, 0) / iv.length));
    }
    const el = $("tapv");
    if (el) el.textContent = tapBpm && taps.length >= 3 ? `${tapBpm} BPM` : "continue tocando…";
    if (!(tapBpm && taps.length >= 3)) return;

    // Aplica o BPM medido à música atual (sem recriar a tela, para não atrapalhar o TAP).
    const r = state.rows[state.current];
    if (!r) return;
    const hadChip = !!$("bpmVal");
    state.tapped[rowKey(r)] = tapBpm;
    if (!hadChip) { renderStage(); return; }   // planilha sem BPM: recria a tela uma vez
    $("bpmVal").textContent = tapBpm;
    $("bpmLbl").textContent = `BPM (TAP)${state.pulse ? " · metrônomo ON" : " · toque p/ metrônomo"}`;
    if (metro.timer) metro.bpm = tapBpm;        // metrônomo acompanha sem reiniciar
    const rv = $("revertBpm");
    if (rv) rv.outerHTML = revertBtn(r);
    const sv = $("saveBpm");
    if (sv) { sv.disabled = false; sv.textContent = `Salvar ${tapBpm} na planilha`; }
  }

  // Link para descartar o BPM do TAP e voltar ao da planilha (fica oculto quando não há ajuste).
  function revertBtn(r) {
    const t = tappedOf(r), s = sheetBpm(r);
    const show = t && t !== s;
    return `<button id="revertBpm" class="linkbtn"${show ? "" : " hidden"}>↺ voltar para o BPM da planilha${s ? ` (${s})` : ""}</button>`;
  }

  function soundBtn() {
    return `<button id="soundBtn" class="soundbtn${state.sound ? "" : " off"}" aria-label="Som do metrônomo">` +
      `${state.sound ? "🔊 Som do metrônomo ligado" : "🔇 Som do metrônomo desligado"}</button>`;
  }

  function editorBox() {
    const ed = editor();
    if (!ed) return `<div class="editbox"><button id="edPaste" class="linkbtn">✎ Ativar edição (colar link de ativação)</button></div>`;
    return `<div class="editbox">` +
      `<button id="saveBpm" class="savebtn"${tapBpm ? "" : " disabled"}>${tapBpm ? `Salvar ${tapBpm} na planilha` : "Use o TAP para medir"}</button>` +
      `<div class="edinfo">✎ edição: ${esc(ed.name || "ativando…")}${queue().length ? ` · ${queue().length} na fila` : ""}<br>` +
      `<button id="edPaste" class="linkbtn">colar novo link</button> · <button id="edOff" class="linkbtn">desativar neste celular</button></div>` +
      `</div>`;
  }

  // ---------- Eventos ----------
  $("toggle").onclick = () => setMode(state.mode === "stage" ? "list" : "stage");
  $("sync").onclick = sync;
  $("search").oninput = () => { filter(); renderList(); };
  $("search").onkeydown = (e) => {
    if (e.key === "Enter" && state.filtered.length) { state.current = state.filtered[0]; resetTap(); $("search").blur(); setMode("stage"); }
  };
  $("list").onclick = (e) => {
    const li = e.target.closest("li[data-i]");
    if (li) { state.current = +li.dataset.i; resetTap(); setMode("stage"); }
  };
  $("stage").addEventListener("click", (e) => {
    if (e.target.closest("#bpmChip")) { state.pulse = !state.pulse; renderStage(); }
    const sx = e.target.closest("[data-sax]");
    if (sx) { state.sax = sx.dataset.sax; LS.set("sax", state.sax); renderStage(); }
    if (e.target.closest("#revertBpm")) {
      const r = state.rows[state.current];
      if (r) { delete state.tapped[rowKey(r)]; resetTap(); renderStage(); }
    }
    if (e.target.closest("#soundBtn")) {
      state.sound = !state.sound; LS.set("sound", state.sound);
      $("soundBtn").outerHTML = soundBtn();
    }
    if (e.target.closest("#saveBpm") && tapBpm) {
      const r = state.rows[state.current];
      if (r && confirm(`Salvar BPM ${tapBpm} em "${r.title}"?`)) saveBpm(r, tapBpm);
    }
    if (e.target.closest("#edPaste")) {
      const s = prompt("Cole aqui o link de ativação recebido:");
      const m = s && s.match(/ativar=([\w-]+)/);
      if (m) activate(m[1]).then(() => { setStatus(notice || "Link aplicado"); notice = ""; flush(); });
      else if (s) setStatus("Isso não parece um link de ativação", true);
    }
    if (e.target.closest("#edOff") && confirm("Desativar a edição neste celular?")) {
      LS.set("editor", null); LS.set("queue", []); setStatus("Edição desativada neste celular"); renderStage();
    }
  });
  // Toque mais preciso no TAP (sem atraso do click em alguns celulares).
  $("stage").addEventListener("pointerdown", (e) => {
    if (e.target.closest("#tap")) { e.preventDefault(); tap(); }
  });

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

  // Seletor de perfil
  const prof = $("profile");
  prof.innerHTML = Object.entries(CFG.profiles).map(([id, p]) => `<option value="${id}">${esc(p.label)}</option>`).join("");
  prof.value = state.profile;
  prof.onchange = () => { state.profile = prof.value; LS.set("profile", state.profile); state.pulse = false; render(); };

  // Seletor de setlists (se houver mais de um)
  const sel = $("source");
  if (CFG.sources.length > 1) {
    sel.hidden = false;
    sel.innerHTML = CFG.sources.map((s, i) => `<option value="${i}">${esc(s.name)}</option>`).join("");
    if (state.sourceIdx >= CFG.sources.length) state.sourceIdx = 0;
    sel.value = state.sourceIdx;
    sel.onchange = () => { state.sourceIdx = +sel.value; LS.set("sourceIdx", state.sourceIdx); $("search").value = ""; if (!loadCached()) apply(""); sync(); };
  } else {
    state.sourceIdx = 0;
  }
  document.title = CFG.appName;

  // ---------- Início ----------
  if (!loadCached()) { apply(""); setStatus("Carregando…"); }
  render();
  activateFromHash().finally(sync);
  window.addEventListener("online", sync);
  // Link de ativação aberto com o app já aberto: só o # muda, sem recarregar.
  window.addEventListener("hashchange", () => {
    if (/ativar=/.test(location.hash)) activateFromHash().then(() => { setStatus(notice || "Link aplicado", notice.startsWith("⚠")); notice = ""; flush(); });
  });

  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
