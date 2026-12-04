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
    accentOn: LS.get("accentOn") ?? true,   // acento no 1º tempo do compasso (metrônomo)
    clickType: CFG.clickTypes.some((c) => c.id === LS.get("clickType")) ? LS.get("clickType") : CFG.defaultClickType,
    tapped: {},        // BPM medido no TAP por música (só nesta sessão, neste aparelho)
    sax: { soprano: "tenor", baritono: "alto" }[LS.get("sax")] || LS.get("sax") || "alto",   // tipo de sax (perfil sax)
    focus: LS.get("voiceFocus") || "todos",   // perfil voz: cantor destacado na letra
    full: false,       // tela cheia no palco (não fica salvo)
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
        video: videoOf(get(vi)),
        mode: cells[CFG.modeColumn] ? modeOf(cells[CFG.modeColumn].v) : null,
      };
    }).filter(Boolean);
  }

  // Coluna VIDEO: ID do YouTube ou link (watch?v=, youtu.be, shorts). "&t=15" / "?t=1m5s" = começar em 15 s / 65 s.
  // → {id, start, url}; link que não é do YouTube fica só com url (abre fora do app).
  function videoOf(v) {
    if (!v) return null;
    if (/^[\w-]{11}$/.test(v)) return { id: v, start: 0, url: `https://www.youtube.com/watch?v=${v}` };
    if (!/^https?:\/\//.test(v)) return null;
    let id = "", start = 0;
    try {
      const u = new URL(v);
      if (/(^|\.)youtu\.be$/.test(u.hostname)) id = u.pathname.slice(1, 12);
      else if (/(^|\.)youtube(-nocookie)?\.com$/.test(u.hostname))
        id = u.searchParams.get("v") || (u.pathname.match(/\/(?:shorts|embed|live)\/([\w-]{11})/) || [])[1] || "";
      const t = (u.searchParams.get("t") || u.searchParams.get("start") || "").match(/^(?:(\d+)m)?(\d+)?s?$/);
      if (t) start = (+t[1] || 0) * 60 + (+t[2] || 0);
    } catch { return null; }
    if (!/^[\w-]{11}$/.test(id)) id = "";
    return { id, start, url: id ? `https://www.youtube.com/watch?v=${id}${start ? `&t=${start}` : ""}` : v };
  }

  // ---------- Dados ----------
  const cacheKey = () => `csv:${CFG.sources[state.sourceIdx]?.url}`;

  function apply(csvText) {
    state.rows = applyOverrides(mergeLyrics(buildModel(csvText)));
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
      syncLyrics(text);
    } catch (e) {
      const c = LS.get(cacheKey());
      setStatus(c ? `Offline · usando cópia de ${fmtDate(c.ts)}` : `Sem dados: ${e.message}`, true);
    } finally {
      btn.classList.remove("spinning");
    }
  }

  // ---------- Letras (aba separada) ----------
  const lyricsKey = () => `csv:${CFG.lyricsCsv}`;

  // Junta a letra em cells.letra de cada música, pelo nome (ou pelo #, se o nome não bater).
  // O nome vem primeiro para a letra não trocar de música quando o repertório é renumerado.
  function mergeLyrics(rows) {
    const c = CFG.lyricsCsv && LS.get(lyricsKey());
    if (!c) return rows;
    const byNum = {}, byTitle = {};
    for (const l of buildModel(c.text)) {
      const v = l.cells.letra;
      if (!v) continue;
      byNum[l.num] = v; byTitle[l.search] = v;
    }
    for (const r of rows) {
      const v = byTitle[r.search] || byNum[r.num];
      if (v) r.cells.letra = { k: "Letra", v: v.v };
    }
    return rows;
  }

  // Falha nas letras não atrapalha o repertório: fica com a cópia salva.
  async function syncLyrics(repertorio) {
    if (!CFG.lyricsCsv) return;
    try {
      const res = await fetch(CFG.lyricsCsv + (CFG.lyricsCsv.includes("?") ? "&" : "?") + "_=" + Date.now(), { cache: "no-store" });
      if (!res.ok) return;
      const text = await res.text();
      if (/^\s*</.test(text)) return;
      const old = LS.get(lyricsKey());
      LS.set(lyricsKey(), { text, ts: Date.now() });
      if (!old || old.text !== text) apply(repertorio);   // mantém a música atual (salva no aparelho)
    } catch {}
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

  // ---------- Letra (perfil voz) ----------
  // [Nil] / [Cantor] / [Todos] numa linha: quem canta daqui em diante. Outro [Texto] sozinho: rótulo de parte.
  const TAG = /^\s*\[([^\]]+)\]\s*(.*)$/;
  const voiceOf = (tag) => Object.keys(CFG.voices || {}).find((id) => id === norm(tag) || norm(CFG.voices[id].label) === norm(tag));
  const hasVoices = (t) => t.split("\n").some((l) => { const m = l.match(TAG); return m && voiceOf(m[1]); });

  function renderLyrics(text) {
    const V = CFG.voices || {};
    let out = "", open = false;
    const start = (id) => {
      if (open) out += "</div>";
      const v = id && V[id];
      const dim = state.focus !== "todos" && id && id !== state.focus && id !== "todos";
      out += `<div class="voice${v ? "" : " novoice"}${dim ? " dim" : ""}"${v ? ` style="--vc:${esc(v.color)}"` : ""}>` +
        (v ? `<span class="who">${esc(v.label)}</span>` : "");
      open = true;
    };
    for (const line of text.trim().split("\n")) {
      const m = line.match(TAG);
      const vid = m && voiceOf(m[1]);
      if (vid) { start(vid); if (m[2].trim()) out += `<div class="ln">${esc(m[2])}</div>`; continue; }
      if (!open) start(null);
      if (m && !m[2].trim()) out += `<div class="part">${esc(m[1])}</div>`;
      else out += line.trim() ? `<div class="ln">${esc(line)}</div>` : `<div class="gap"></div>`;
    }
    return out + (open ? "</div>" : "");
  }

  function voicePicker() {
    const opts = [["todos", "Todos"], ...Object.entries(CFG.voices || {}).filter(([, v]) => v.pick).map(([id, v]) => [id, v.label])];
    return `<div class="saxsel voicesel"><span class="lbl">Destacar</span>${opts.map(([id, l]) =>
      `<button data-focus="${id}"${state.focus === id ? ` class="on"` : ""}>${esc(l)}</button>`).join("")}</div>`;
  }

  // ---------- Rolagem automática da letra ----------
  // Velocidade base: percorre a letra em ~3 min; o ajuste (−/+) fica salvo por música neste aparelho.
  const scroll = { on: false, raf: 0, last: 0, pos: 0, base: 0, mul: 1 };
  const speedOf = (r) => (LS.get("scrollSpeed") || {})[rowKey(r)] || 1;

  function scrollBar(r) {
    return `<button id="scSlow" aria-label="Mais devagar">−</button>` +
      `<button id="scPlay" class="play">${scroll.on ? "⏸ Pausar" : "▶ Rolar letra"}</button>` +
      `<button id="scFast" aria-label="Mais rápido">+</button><span id="scSpeed">${speedOf(r).toFixed(1)}x</span>`;
  }

  function scrollStart() {
    const s = $("stage"), r = state.rows[state.current], lyr = s.querySelector(".field.lyrics");
    if (!r || !lyr) return;
    // Com a música tocando no player, a letra leva a duração real dela (em vez de ~3 min).
    scroll.base = Math.max(200, lyr.offsetHeight) / (songSeconds(r) || 180);
    scroll.mul = speedOf(r);
    scroll.on = true; scroll.pos = s.scrollTop; scroll.last = 0;
    const step = (t) => {
      if (!scroll.on) return;
      if (scroll.last) {
        scroll.pos += scroll.base * scroll.mul * Math.min(100, t - scroll.last) / 1000;
        s.scrollTop = scroll.pos;
        if (s.scrollTop + s.clientHeight >= s.scrollHeight - 1) { scrollStop(); return; }   // chegou ao fim
      }
      scroll.last = t;
      scroll.raf = requestAnimationFrame(step);
    };
    scroll.raf = requestAnimationFrame(step);
    scrollLabel();
  }
  function scrollStop() { scroll.on = false; cancelAnimationFrame(scroll.raf); scrollLabel(); }
  function scrollLabel() { const b = $("scPlay"); if (b) b.textContent = scroll.on ? "⏸ Pausar" : "▶ Rolar letra"; }
  function scrollSpeed(delta) {
    const r = state.rows[state.current];
    if (!r) return;
    const all = LS.get("scrollSpeed") || {};
    scroll.mul = Math.min(3, Math.max(0.3, Math.round((speedOf(r) + delta) * 10) / 10));
    all[rowKey(r)] = scroll.mul; LS.set("scrollSpeed", all);
    $("scSpeed").textContent = `${scroll.mul.toFixed(1)}x`;
  }

  // Tela cheia para a letra: passou do título, mostra só a faixa compacta no topo.
  function compactCheck() {
    const s = $("stage"), h = s.querySelector("h2");
    $("mini").classList.toggle("on", !!(P().lyrics && h && s.scrollTop > h.offsetTop + h.offsetHeight));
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

  // Rótulo do botão do metrônomo (chip do BPM): curto, para o chip ficar estreito.
  const metroLbl = () => (state.pulse ? "metrônomo ON" : "toque p/ ouvir");

  function chipRow(r, items, cls) {
    if (!items.length) return "";
    return `<div class="chips">${items.map(({ key, k, v }) => {
      const isMode = key === CFG.modeColumn && tonex(r);
      const isBpm = key === "bpm" && P().tap && bpmOf(r);
      const adj = (d, l) => isBpm ? `<button class="bpmadj" data-bpm="${d}" aria-label="${d > 0 ? "Aumentar" : "Diminuir"} BPM">${l}</button>` : "";
      return adj(-1, "−") + `<div class="chip${cls}${isMode ? " modechip" : ""}${isBpm ? " bpmchip" : ""}${key === "tom real" ? " mutedchip" : ""}"${isBpm ? ` id="bpmChip" role="button" aria-label="Ligar/desligar pulso"` : ""}>` +
        `<span class="k"${isBpm ? ` id="bpmLbl"` : ""}>${isBpm ? metroLbl() : esc(k)}</span>` +
        `<span class="v"${isBpm ? ` id="bpmVal"` : ""}>${esc(v)}</span></div>` + adj(1, "+");
    }).join("")}</div>`;
  }

  function renderStage() {
    const r = state.rows[state.current];
    const stage = $("stage");
    const m = r && tonex(r);
    stage.style.setProperty("--mode", m ? m.color : "transparent");
    stage.style.setProperty("--mode-text", m ? m.text : "inherit");    if (!r) { stage.innerHTML = `<p class="empty">Nenhuma música.</p>`; $("counter").textContent = ""; return; }
    const p = P();
    const bpm = bpmOf(r);
    stage.style.setProperty("--beat", bpm ? `${60 / bpm}s` : "1s");
    const lyr = p.lyrics && r.cells.letra;
    stage.classList.toggle("lyricsmode", !!p.lyrics);
    const sameSong = stage.dataset.key === rowKey(r) + "|" + state.profile;
    const keepScroll = sameSong ? stage.scrollTop : 0;
    if (!sameSong) { scrollStop(); state.pulse = false; }   // música nova: rolagem e metrônomo começam parados
    const tom = pick(viewOf(r), p.big)[0];
    $("mini").innerHTML = `<b>#${esc(r.num)}</b> ${esc(r.title)}${tom ? ` · <span>${esc(tom.v)}</span>` : ""}`;
    stage.innerHTML =
      `<div class="numtag">#${esc(r.num)}</div><h2>${esc(r.title)}</h2>` +
      chipRow(r, pick(viewOf(r), p.big), "") +
      chipRow(r, pick(viewOf(r), p.small), " small") +
      (p.transpose ? saxPicker() : "") +
      (p.tap ? `<div class="tapbox"><button id="tap" class="tapbtn">TAP</button><span id="tapv" class="tapv">${tapBpm ? `${tapBpm} BPM` : "toque no ritmo"}</span>` +
        revertBtn(r) + metroRow(r) + `</div>` + editorBox() : "") +
      (lyr && hasVoices(lyr.v) ? voicePicker() : "") +
      pick(r, p.body).map(({ key, k, v }) => (CFG.lyricsColumns || []).includes(key)
        ? `<div class="field lyrics">${renderLyrics(v)}</div>`
        : `<div class="field"><div class="k">${esc(k)}</div><div class="v">${linkify(v)}</div></div>`).join("") +
      (p.lyrics && !lyr ? `<p class="nolyrics">Letra ainda não cadastrada.</p>` : "");
    if (!sameSong) playerSong(r);   // player aberto: prepara a nova música, pausada
    listenUpdate();
    // Controles da rolagem: barra fixa logo acima da navegação (fora da área que rola).
    const bar = $("lyricsbar");
    bar.hidden = !lyr;
    bar.innerHTML = lyr ? scrollBar(r) : "";
    const on = !!(state.pulse && bpm && p.tap);
    stage.classList.toggle("pulsing", on);
    if (on) metroStart(bpm); else metroStop();
    stage.dataset.key = rowKey(r) + "|" + state.profile;
    stage.scrollTop = keepScroll;   // mesma música (ex.: trocou o destaque): não volta ao topo
    compactCheck();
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
    if (!stageMode) { metroStop(); scrollStop(); playerPause(); if (state.full) setFull(false); }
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

  // ---------- Compasso (perfil bateria, por música, só neste aparelho) ----------
  // Só faz diferença com a acentuação ligada (é ela que define onde cai o acento). Sem acentuação,
  // o seletor desta linha vira a subdivisão (ver abaixo) — ver metroRow().
  const compassoOf = (r) => (LS.get("compasso") || {})[rowKey(r)] || CFG.defaultCompasso;
  const compassoDef = (id) => CFG.compassos.find((c) => c.id === id) || CFG.compassos[0];
  function setCompasso(r, id) {
    const all = LS.get("compasso") || {};
    all[rowKey(r)] = id;
    LS.set("compasso", all);
  }
  function compassoPicker(r) {
    return `<div class="saxsel metropicker"><span class="lbl">Compasso</span>${CFG.compassos.map((c) =>
      `<button data-compasso="${c.id}"${c.id === compassoOf(r) ? ` class="on"` : ""}>${esc(c.label)}</button>`).join("")}</div>`;
  }

  // ---------- Subdivisão (perfil bateria, por música, só neste aparelho) ----------
  // Só usada com a acentuação desligada: dobra o click (2x) em vez de marcar o compasso.
  const subdivisaoOf = (r) => (LS.get("subdivisao") || {})[rowKey(r)] || CFG.defaultSubdivisao;
  const subdivisaoDef = (id) => CFG.subdivisoes.find((s) => s.id === id) || CFG.subdivisoes[0];
  function setSubdivisao(r, id) {
    const all = LS.get("subdivisao") || {};
    all[rowKey(r)] = id;
    LS.set("subdivisao", all);
  }
  function subdivisaoPicker(r) {
    return `<div class="saxsel metropicker"><span class="lbl">Subdivisão</span>${CFG.subdivisoes.map((s) =>
      `<button data-subdivisao="${s.id}"${s.id === subdivisaoOf(r) ? ` class="on"` : ""}>${esc(s.label)}</button>`).join("")}</div>`;
  }

  // ---------- Metrônomo (perfil bateria) ----------
  // Agenda os clicks no relógio do Web Audio (preciso) com antecedência de ~120 ms;
  // o pisca visual é disparado no mesmo instante de cada click.
  const metro = { ctx: null, timer: null, next: 0, beat: 0, bpm: 0 };
  let wakeLock = null, wakePending = false;

  // Acento a cada N tempos: vem do compasso da música atual (padrão 4/4 = 4).
  function accentEvery() {
    const r = state.rows[state.current];
    return r ? compassoDef(compassoOf(r)).beats : 4;
  }

  // Sem acentuação o compasso não faz diferença no som: nesse caso quem manda é a subdivisão
  // (1x = click normal, 2x = dobra o click). Com acentuação ligada, sempre 1x (o compasso cuida disso).
  function clickMultiplier() {
    if (state.accentOn) return 1;
    const r = state.rows[state.current];
    return r ? subdivisaoDef(subdivisaoOf(r)).mult : 1;
  }

  function metroStart(bpm) {
    if (metro.timer && metro.bpm === bpm) return;   // já tocando neste andamento
    metroStop();
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    metro.ctx = metro.ctx || new AC();
    metro.ctx.resume();
    loadMecanico(metro.ctx);
    metro.bpm = bpm; metro.beat = 0;
    metro.next = metro.ctx.currentTime + 0.1;
    metro.timer = setInterval(metroSchedule, 25);
  }

  // TAP com o metrônomo ligado: o próximo click cai um tempo depois do toque (alinha com a música).
  // O acento segue a contagem do TAP: comece tocando no tempo 1.
  function metroAlign(tapMs, bpm) {
    const c = metro.ctx, spb = 60 / bpm;
    metro.bpm = bpm;
    if (!c) return;
    let next = c.currentTime - (performance.now() - tapMs) / 1000 + spb, beat = tapCount;
    while (next < c.currentTime + 0.03) { next += spb; beat++; }
    metro.next = next; metro.beat = beat;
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
    const c = metro.ctx, spb = 60 / metro.bpm / clickMultiplier(), every = accentEvery();
    while (metro.next < c.currentTime + 0.12) {
      const accent = state.accentOn && metro.beat % every === 0, t = metro.next;
      if (state.sound) metroClick(t, accent);
      setTimeout(() => metroFlash(accent), Math.max(0, (t - c.currentTime) * 1000));
      metro.next += spb; metro.beat++;
    }
  }

  function metroClick(t, accent) {
    if (state.clickType === "mecanico") metroClickMecanico(t, accent);
    else metroClickEletronico(t, accent);
  }

  function metroClickEletronico(t, accent) {
    const c = metro.ctx, o = c.createOscillator(), g = c.createGain();
    o.frequency.value = accent ? 1760 : 1100;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(accent ? 1 : 0.6, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    o.connect(g).connect(c.destination);
    o.start(t); o.stop(t + 0.06);
  }

  // Amostra real (click-mecanico.wav): uma única batida cortada de uma gravação de referência de
  // metrônomo mecânico, carregada uma vez e reaproveitada em todo click. Como a gravação não tem um
  // som de acento separado, o tempo acentuado usa a mesma amostra mais aguda (playbackRate) e mais
  // alta (gain) para se diferenciar dos outros tempos.
  const mecanico = { buffer: null, loading: null };
  function loadMecanico(c) {
    if (mecanico.buffer || mecanico.loading) return;
    mecanico.loading = fetch("click-mecanico.wav")
      .then((r) => r.arrayBuffer())
      .then((buf) => c.decodeAudioData(buf))
      .then((decoded) => { mecanico.buffer = decoded; })
      .catch(() => { mecanico.loading = null; });   // sem a amostra: o clique "mecânico" fica mudo até conseguir carregar
  }

  function metroClickMecanico(t, accent) {
    if (!mecanico.buffer) return;   // ainda carregando (só no instante em que o metrônomo liga pela 1ª vez)
    const c = metro.ctx, src = c.createBufferSource(), g = c.createGain();
    src.buffer = mecanico.buffer;
    src.playbackRate.value = accent ? 1.18 : 1;
    g.gain.value = accent ? 1.3 : 0.9;
    src.connect(g).connect(c.destination);
    src.start(t);
  }

  function metroFlash(accent) {
    const s = $("stage");
    if (!metro.timer) return;
    s.classList.add("beat"); s.classList.toggle("accent", accent);
    setTimeout(() => s.classList.remove("beat", "accent"), 90);
  }

  document.addEventListener("visibilitychange", keepAwake);

  // ---------- Tap tempo (perfil bateria) ----------
  let taps = [], tapBpm = 0, tapCount = 0;   // tapCount: toques desde o início da sequência (o 1º = tempo 1)
  function resetTap() { taps = []; tapBpm = 0; tapCount = 0; }   // cada música começa sem medição
  function tap() {
    const now = performance.now();
    if (taps.length && now - taps[taps.length - 1] > 2000) { taps = []; tapCount = 0; }   // pausa > 2s recomeça
    taps.push(now); tapCount++;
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
    $("bpmLbl").textContent = metroLbl();
    if (metro.timer) metroAlign(now, tapBpm);   // metrônomo acompanha sem reiniciar e encaixa no toque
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
    return `<button id="soundBtn" class="soundbtn${state.sound ? "" : " off"}" aria-label="${state.sound ? "Desligar som do metrônomo" : "Ligar som do metrônomo"}">` +
      `${state.sound ? "🔊 Som" : "🔇 Som"}</button>`;
  }

  // Linha compacta do metrônomo (som + compasso), para não empilhar vários controles na tela da música.
  function metroRow(r) {
    return `<div class="metarow"><button id="settingsBtn" class="iconbtn" aria-label="Configurações do metrônomo">⚙</button>` +
      soundBtn() + (state.accentOn ? compassoPicker(r) : subdivisaoPicker(r)) + `</div>`;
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

  // ---------- Configurações do metrônomo (acento + som do clique; globais, só neste aparelho) ----------
  function accentBtn() {
    return `<button id="accentBtn" class="soundbtn${state.accentOn ? "" : " off"}">` +
      `${state.accentOn ? "✓ Acento no 1º tempo" : "Acento desligado"}</button>`;
  }
  function clickTypePicker() {
    return `<div class="saxsel">${CFG.clickTypes.map((c) =>
      `<button data-click="${c.id}"${c.id === state.clickType ? ` class="on"` : ""}>${esc(c.label)}</button>`).join("")}</div>`;
  }
  function settingsPanelRender() {
    $("settingsPanel").innerHTML = `<div class="settingspanel" role="dialog" aria-modal="true" aria-label="Configurações do metrônomo">` +
      `<div class="settingshead"><h3>⚙ Metrônomo</h3><button id="settingsClose" class="iconbtn" aria-label="Fechar">✕</button></div>` +
      `<div class="settingsrow"><span class="lbl">Acentuação</span>${accentBtn()}</div>` +
      `<div class="settingsrow"><span class="lbl">Som do clique</span>${clickTypePicker()}</div>` +
      `</div>`;
  }
  function settingsOpen() { settingsPanelRender(); $("settingsPanel").hidden = false; }
  function settingsClose() { $("settingsPanel").hidden = true; }

  // ---------- Player: ouvir a música sem sair do app (YouTube, só áudio) ----------
  // O iframe fica minúsculo e transparente; o 📺 mostra o vídeo (útil se algum aparelho exigir tocar no vídeo).
  // Trocar de música com o player aberto carrega a nova PAUSADA (o pedal nunca dispara som sem querer).
  const YTS = { ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3 };
  const player = { yt: null, ready: false, open: false, id: "", start: 0, url: "", playing: false,
    autoplay: false, resume: false, hint: false, rate: 1, video: !!LS.get("playerVideo"), err: "", note: "", timer: 0, seeking: false, api: null };

  function loadYtApi() {
    if (window.YT && window.YT.Player) return Promise.resolve();
    if (player.api) return player.api;
    player.api = new Promise((ok, fail) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { if (prev) prev(); ok(); };
      const s = document.createElement("script");
      s.src = "https://www.youtube.com/iframe_api";
      s.onerror = () => { player.api = null; s.remove(); fail(new Error("api")); };
      document.head.appendChild(s);
    });
    return player.api;
  }

  const fmtT = (s) => { s = Math.max(0, Math.floor(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
  const ytCall = (fn, ...a) => { try { return player.ready && player.yt[fn](...a); } catch { return undefined; } };

  // Duração real (em segundos de relógio) da música atual quando ela está tocando no player; 0 se não.
  function songSeconds(r) {
    if (!player.playing || !r || !r.video || r.video.id !== player.id) return 0;
    const d = ytCall("getDuration");
    return d > 30 ? d / player.rate : 0;
  }

  function listenUpdate() {
    const b = $("listenBtn"), r = state.rows[state.current];
    b.hidden = !(r && r.video) && !player.open;
    b.disabled = !navigator.onLine && !player.open;
    b.classList.toggle("on", player.open);
  }

  function pctlRender() {
    const el = $("pctl");
    $("ytHost").classList.toggle("video", player.video && !player.err);
    if (player.err) {
      el.innerHTML = `<span class="pmsg">${esc(player.err)}</span>` +
        (player.url ? `<a href="${esc(player.url)}" target="_blank" rel="noopener" aria-label="Abrir no YouTube">↗ YouTube</a>` : "");
      return;
    }
    el.innerHTML =   // uma linha: ▶  ━━●── posição  tempo  1x  📺
      `<button data-p="play" class="pplay" aria-label="Tocar/pausar">${player.playing ? "⏸" : "▶"}</button>` +
      (player.hint
        ? `<span class="pmsg">${player.video ? "Toque no vídeo para começar" : "Toque no 📺 e no vídeo"}</span>`
        : `<input id="pSeek" class="pseek" type="range" min="0" max="1" step="1" value="0" aria-label="Posição">` +
          `<span id="pTime" class="ptime"></span>`) +
      `<button data-p="rate"${player.rate < 1 ? ` class="pon"` : ""} aria-label="Velocidade">${player.rate}x</button>` +
      `<button data-p="video" class="${player.video ? "pon" : ""}${player.hint && !player.video ? " phint" : ""}" aria-label="Mostrar vídeo">📺</button>`;   // fechar: o próprio 🎧
    pTick();
  }

  // Atualiza a barra de posição e o tempo (setInterval enquanto toca; não usa rAF).
  function pTick() {
    const seek = $("pSeek"), t = $("pTime");
    if (!seek || !t) return;
    if (player.note) { t.textContent = player.note; return; }
    const d = ytCall("getDuration") || 0, c = ytCall("getCurrentTime") || 0;
    if (!player.seeking) { seek.max = Math.max(1, Math.floor(d)); seek.value = Math.floor(c); }
    t.textContent = d ? `${fmtT(player.seeking ? +seek.value : c)} / ${fmtT(d)}` : "";
  }

  function pTimer(on) {
    clearInterval(player.timer); player.timer = 0;
    if (on) player.timer = setInterval(pTick, 500);
  }

  // Abre a barra e toca a música atual.
  function playerOpen() {
    const r = state.rows[state.current];
    if (!r || !r.video) return;
    if (!r.video.id) { window.open(r.video.url, "_blank", "noopener"); return; }   // link que não é do YouTube
    player.open = true; player.err = "";
    $("player").hidden = false;
    listenUpdate();
    if (!navigator.onLine) { player.url = r.video.url; player.err = "Sem internet para ouvir a música"; pctlRender(); return; }
    const fresh = r.video.id !== player.id;
    player.id = r.video.id; player.start = r.video.start; player.url = r.video.url;
    player.autoplay = true;
    if (player.ready) {
      if (fresh) ytCall("loadVideoById", { videoId: player.id, startSeconds: player.start });
      else ytCall("playVideo");
      pctlRender(); iosHint();
      return;
    }
    player.note = "carregando…";
    pctlRender();
    loadYtApi().then(playerCreate).catch(() => { player.err = "Não foi possível carregar o YouTube"; player.note = ""; pctlRender(); });
  }

  function playerCreate() {
    if (player.yt) return;
    player.yt = new YT.Player("yt", {
      host: "https://www.youtube-nocookie.com",
      videoId: player.id,
      playerVars: { playsinline: 1, controls: 0, rel: 0, disablekb: 1, fs: 0, iv_load_policy: 3, start: player.start },
      events: {
        onReady() {
          player.ready = true;
          if (player.open && player.autoplay) { ytCall("playVideo"); iosHint(); }
          pctlRender();
        },
        onStateChange: (e) => playerState(e.data),
        onError(e) {
          player.playing = false; player.note = ""; pTimer(false);
          player.err = [101, 150].includes(e.data) ? "Este vídeo não toca dentro do app" : "Vídeo indisponível";
          pctlRender(); voiceSync();
        },
      },
    });
  }

  // Alguns aparelhos (iPhone) só deixam começar com um toque no próprio vídeo.
  // O aviso curto ocupa o lugar da barra de posição (inútil antes de tocar) e o 📺 fica destacado.
  function iosHint() {
    setTimeout(() => {
      if (player.open && player.autoplay && !player.playing && !player.err && !player.hint) {
        player.hint = true; player.note = ""; pctlRender();
      }
    }, 3000);
  }

  function playerState(s) {
    const was = player.playing;
    if (s === YTS.PLAYING) {
      player.playing = true; player.note = ""; player.autoplay = false; player.hint = false;
      if (ytCall("getPlaybackRate") !== player.rate) ytCall("setPlaybackRate", player.rate);
    } else if (s === YTS.PAUSED || s === YTS.ENDED || s === 5 || s === -1) {
      player.playing = false;
      if (s !== -1) player.note = "";
    } else if (s === YTS.BUFFERING) {
      player.note = player.playing ? "" : "carregando…";
    }
    pTimer(player.playing);
    if (was !== player.playing || s === YTS.BUFFERING) pctlRender();
    voiceSync();
  }

  // Perfil Voz: a rolagem da letra acompanha o ▶/⏸ da música.
  function voiceSync() {
    if (!P().lyrics || state.mode !== "stage") return;
    if (player.playing && !scroll.on && $("stage").querySelector(".field.lyrics")) scrollStart();
    else if (!player.playing && scroll.on) scrollStop();
  }

  function playerPause() {
    player.autoplay = false; player.resume = false; player.hint = false;
    if (player.playing) ytCall("pauseVideo");
  }

  function playerClose() {
    playerPause();
    player.open = false; player.err = ""; player.note = "";
    $("player").hidden = true;
    listenUpdate();
  }

  // Trocou de música com o player aberto: carrega a nova. Se estava tocando, a nova já toca; se não, fica pausada.
  // resume: passou por uma música sem vídeo enquanto tocava; a próxima com vídeo volta a tocar.
  function playerSong(r) {
    if (!player.open) return;
    const v = r && r.video;
    const go = player.playing || player.autoplay || player.resume;
    if (!v || !v.id) {
      playerPause(); player.resume = go;
      player.url = v ? v.url : ""; player.err = "Sem vídeo para esta música"; pctlRender(); return;
    }
    player.err = ""; player.note = ""; player.resume = false; player.autoplay = go; player.hint = false;
    if (v.id !== player.id) {
      player.id = v.id; player.start = v.start; player.url = v.url; player.playing = false;
      if (go) player.note = "carregando…";
      if (player.ready) ytCall(go ? "loadVideoById" : "cueVideoById", { videoId: v.id, startSeconds: v.start });
    } else if (go && !player.playing) ytCall("playVideo");
    pctlRender();
    if (go) iosHint();
  }

  // ---------- Eventos ----------
  $("toggle").onclick = () => setMode(state.mode === "stage" ? "list" : "stage");
  $("sync").onclick = sync;
  $("settingsPanel").addEventListener("click", (e) => {
    if (e.target === $("settingsPanel") || e.target.closest("#settingsClose")) { settingsClose(); return; }
    if (e.target.closest("#accentBtn")) {
      state.accentOn = !state.accentOn; LS.set("accentOn", state.accentOn);
      $("accentBtn").outerHTML = accentBtn();
      renderStage();   // troca o seletor da tela da música (compasso ↔ subdivisão)
    }
    const ct = e.target.closest("[data-click]");
    if (ct) { state.clickType = ct.dataset.click; LS.set("clickType", state.clickType); settingsPanelRender(); }
  });
  $("search").oninput = () => { filter(); renderList(); };
  $("search").onkeydown = (e) => {
    if (e.key === "Enter" && state.filtered.length) { state.current = state.filtered[0]; resetTap(); $("search").blur(); setMode("stage"); }
  };
  $("list").onclick = (e) => {
    const li = e.target.closest("li[data-i]");
    if (li) { state.current = +li.dataset.i; resetTap(); setMode("stage"); }
  };
  $("stage").addEventListener("click", (e) => {
    if (e.target.closest("#settingsBtn")) settingsOpen();
    if (e.target.closest("#bpmChip")) { state.pulse = !state.pulse; renderStage(); }
    const adj = e.target.closest("[data-bpm]");
    if (adj) {   // −/+ 1 BPM: mesmo caminho do TAP (vale para "Salvar na planilha" e "voltar para o BPM da planilha")
      const r = state.rows[state.current];
      const nb = r && Math.min(250, Math.max(40, Math.round(bpmOf(r)) + +adj.dataset.bpm));
      if (nb) {
        taps = []; tapCount = 0; tapBpm = nb;
        state.tapped[rowKey(r)] = nb;
        if (metro.timer) metro.bpm = nb;
        renderStage();
      }
    }
    const sx = e.target.closest("[data-sax]");
    if (sx) { state.sax = sx.dataset.sax; LS.set("sax", state.sax); renderStage(); }
    const fc = e.target.closest("[data-focus]");
    if (fc) { state.focus = fc.dataset.focus; LS.set("voiceFocus", state.focus); renderStage(); }
    const cp = e.target.closest("[data-compasso]");
    if (cp) {
      const r = state.rows[state.current];
      if (r) { setCompasso(r, cp.dataset.compasso); if (metro.timer) metro.beat = 0; renderStage(); }
    }
    const sd = e.target.closest("[data-subdivisao]");
    if (sd) {
      const r = state.rows[state.current];
      if (r) { setSubdivisao(r, sd.dataset.subdivisao); renderStage(); }
    }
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
    dt.down = { x: e.clientX, y: e.clientY, scrolling: scroll.on };
    if (scroll.on) scrollStop();   // tocar na letra pausa a rolagem
  });
  // Duplo toque no palco (fora dos controles) liga/desliga a tela cheia. Feito com pointerup porque o
  // dblclick por toque não é confiável no iPhone; o touch-action: pan-y do palco evita o zoom do navegador.
  const dt = { down: null, last: null };
  $("stage").addEventListener("pointerup", (e) => {
    const d = dt.down; dt.down = null;
    if (!d || e.target.closest("button, a, input, select, label, [role=button]") ||
      Math.hypot(e.clientX - d.x, e.clientY - d.y) > 30) { dt.last = null; return; }   // controle ou arrastou
    const now = performance.now(), l = dt.last;
    if (l && now - l.t < 300 && Math.hypot(e.clientX - l.x, e.clientY - l.y) < 30) {
      dt.last = null;
      toggleFull();
      if (l.scrolling) scrollStart();   // o 1º toque pausou a rolagem: retoma
    } else dt.last = { t: now, x: e.clientX, y: e.clientY, scrolling: d.scrolling };
  });

  // ---------- Tela cheia ----------
  // Some a barra de cima, a navegação e o rodapé; ficam a música, o player (se aberto) e a barra da letra.
  // Onde existir (Android), usa também a tela cheia do sistema; o "voltar" do Android sai dela.
  let sysFull = false;
  function setFull(on) {
    on = !!on && state.mode === "stage";
    if (on === state.full) return;
    state.full = on;
    document.body.classList.toggle("full", on);
    const b = $("fullBtn");
    b.classList.toggle("on", on);
    b.setAttribute("aria-label", on ? "Sair da tela cheia" : "Tela cheia");
    const el = document.documentElement, fsEl = document.fullscreenElement || document.webkitFullscreenElement;
    try {
      if (on && !fsEl) {
        const req = el.requestFullscreen ? el.requestFullscreen({ navigationUI: "hide" }) : el.webkitRequestFullscreen && el.webkitRequestFullscreen();
        sysFull = !!req || !!el.webkitRequestFullscreen;
        if (req && req.catch) req.catch(() => { sysFull = false; });
      } else if (!on && fsEl && sysFull) {
        sysFull = false;
        const ex = document.exitFullscreen ? document.exitFullscreen() : document.webkitExitFullscreen && document.webkitExitFullscreen();
        if (ex && ex.catch) ex.catch(() => {});
      }
    } catch { sysFull = false; }
    compactCheck();
  }
  const toggleFull = () => setFull(!state.full);
  $("fullBtn").onclick = toggleFull;
  const onFsChange = () => {
    if (!(document.fullscreenElement || document.webkitFullscreenElement) && sysFull) { sysFull = false; setFull(false); }
  };
  document.addEventListener("fullscreenchange", onFsChange);
  document.addEventListener("webkitfullscreenchange", onFsChange);
  $("lyricsbar").addEventListener("click", (e) => {
    if (e.target.closest("#scPlay")) scroll.on ? scrollStop() : scrollStart();
    if (e.target.closest("#scSlow")) scrollSpeed(-0.1);
    if (e.target.closest("#scFast")) scrollSpeed(0.1);
  });
  $("listenBtn").onclick = () => (player.open ? playerClose() : playerOpen());
  $("pctl").addEventListener("click", (e) => {
    const b = e.target.closest("[data-p]");
    if (!b) return;
    const a = b.dataset.p;
    if (a === "video") { player.video = !player.video; LS.set("playerVideo", player.video); pctlRender(); return; }
    if (a === "rate") { player.rate = player.rate < 1 ? 1 : 0.75; ytCall("setPlaybackRate", player.rate); pctlRender(); if (scroll.on) { scrollStop(); scrollStart(); } return; }
    if (!player.ready) return;
    if (a === "play") {
      if (player.playing) playerPause(); else { player.autoplay = true; ytCall("playVideo"); iosHint(); }
    }
  });
  $("pctl").addEventListener("input", (e) => { if (e.target.id === "pSeek") { player.seeking = true; pTick(); } });
  $("pctl").addEventListener("change", (e) => {
    if (e.target.id !== "pSeek") return;
    player.seeking = false;
    ytCall("seekTo", +e.target.value, true);
    setTimeout(pTick, 150);
  });
  window.addEventListener("offline", listenUpdate);
  window.addEventListener("online", listenUpdate);
  $("stage").addEventListener("wheel",() => { if (scroll.on) scrollStop(); }, { passive: true });
  $("stage").addEventListener("scroll", compactCheck, { passive: true });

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
    if (e.key === "Escape" && !$("settingsPanel").hidden) { settingsClose(); return; }
    if (state.mode !== "stage") return;
    if (e.key === "Escape" && state.full) { setFull(false); return; }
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
