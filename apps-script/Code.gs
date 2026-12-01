/**
 * Setlist — Apps Script da planilha.
 * Permite que o app salve o BPM medido no TAP, com senha por pessoa e log.
 *
 * Instalação: veja "Edição pelo app" no README.
 * Não há segredos neste arquivo: as senhas ficam na aba "Acessos" da planilha.
 */

// ====== CONFIGURE AQUI ======
const APP_URL = "https://SEU-USUARIO.github.io/setlist/"; // link do app (GitHub Pages)
const SHEET_REPERTORIO = "Repertório";                    // nome da aba das músicas
// ============================

const SHEET_ACESSOS = "Acessos";
const SHEET_LOG = "Log";
const BPM_MIN = 40, BPM_MAX = 250;

// ---------- Menu na planilha ----------
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("Setlist")
    .addItem("Novo acesso…", "novoAcesso")
    .addItem("Ver link de ativação de um acesso…", "verLink")
    .addSeparator()
    .addItem("Configurar URL do App da Web…", "configurarUrl")
    .addToUi();
}

// A URL /exec da implantação fica nas propriedades do script (não no código).
// Motivo: ScriptApp.getService().getUrl() pode devolver a URL /dev (só para editores logados).
function configurarUrl() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.prompt("URL do App da Web",
    "Cole a URL da implantação (Implantar → Gerenciar implantações → URL do app da Web).\nEla termina em /exec.",
    ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const url = r.getResponseText().trim();
  if (!/^https:\/\/script\.google\.com\/(a\/macros\/[^/]+|macros)\/s\/[\w-]+\/exec$/.test(url)) {
    return ui.alert("URL inválida. Ela deve começar com https://script.google.com/ e terminar em /exec.");
  }
  PropertiesService.getScriptProperties().setProperty("API_URL", url);
  ui.alert("URL salva. Gere de novo os links de ativação (Setlist → Ver link de ativação) e reenvie.");
}

function apiUrl_() {
  const saved = PropertiesService.getScriptProperties().getProperty("API_URL");
  if (saved) return saved;
  const u = ScriptApp.getService().getUrl();
  return u && /\/exec$/.test(u) ? u : null;
}

function novoAcesso() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.prompt("Novo acesso", "Nome da pessoa (aparece no log):", ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK || !r.getResponseText().trim()) return;
  const nome = r.getResponseText().trim();
  const senha = gerarSenha_();
  acessos_().appendRow([nome, senha, "SIM"]);
  mostrarLink_(nome, senha);
}

function verLink() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.prompt("Link de ativação", "Nome da pessoa (como está na aba Acessos):", ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  const nome = r.getResponseText().trim().toLowerCase();
  const row = acessos_().getDataRange().getValues().slice(1).find((x) => String(x[0]).trim().toLowerCase() === nome);
  if (!row) return ui.alert("Nome não encontrado na aba Acessos.");
  mostrarLink_(row[0], row[1]);
}

function mostrarLink_(nome, senha) {
  const api = apiUrl_();
  if (!api) {
    return SpreadsheetApp.getUi().alert(
      "Configure antes a URL da implantação: Setlist → Configurar URL do App da Web… (a URL termina em /exec).");
  }
  const token = Utilities.base64EncodeWebSafe(JSON.stringify({ u: api, k: senha })).replace(/=+$/, "");
  const link = APP_URL + "#ativar=" + token;
  const html = HtmlService.createHtmlOutput(
    `<div style="font:14px sans-serif">
       <p>Envie este link <b>no privado</b> para <b>${escape_(nome)}</b>.<br>
       Ele deve abrir o link no celular <b>uma vez</b> para ativar a edição.</p>
       <textarea style="width:100%;height:90px" onclick="this.select()">${escape_(link)}</textarea>
       <p style="color:#666">Para tirar o acesso: na aba <b>Acessos</b>, mude ATIVO para NÃO.</p>
     </div>`).setWidth(460).setHeight(240);
  SpreadsheetApp.getUi().showModalDialog(html, "Link de ativação");
}

// ---------- API usada pelo app ----------
// Teste rápido: abra a URL do App da Web numa janela anônima.
// Se aparecer {"ok":true,"app":"setlist"}, a implantação está acessível.
function doGet() {
  return json_({ ok: true, app: "setlist" });
}

// O app envia POST com corpo JSON (text/plain): {action, key, ...}
function doPost(e) {
  let req;
  try { req = JSON.parse(e.postData.contents); } catch (err) { return json_({ ok: false, error: "pedido inválido" }); }

  const pessoa = validar_(req.key);
  if (!pessoa) return json_({ ok: false, error: "acesso negado", denied: true });

  if (req.action === "check") return json_({ ok: true, name: pessoa });

  if (req.action === "setBpm") {
    const bpm = Math.round(Number(req.bpm));
    if (!(bpm >= BPM_MIN && bpm <= BPM_MAX)) return json_({ ok: false, error: "BPM fora da faixa" });

    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const sh = SpreadsheetApp.getActive().getSheetByName(SHEET_REPERTORIO);
      if (!sh) return json_({ ok: false, error: "aba " + SHEET_REPERTORIO + " não encontrada" });
      const data = sh.getDataRange().getDisplayValues();
      const head = data[0].map(norm_);
      const cNum = head.indexOf("#"), cMus = head.indexOf("musica"), cBpm = head.indexOf("bpm");
      if (cBpm < 0) return json_({ ok: false, error: "coluna BPM não encontrada" });

      // Procura pelo número da música; se não achar (ou # vazio), pelo título.
      let row = -1;
      const num = String(req.num || "").trim();
      if (num && cNum >= 0) {
        const hits = data.map((r, i) => (i > 0 && String(r[cNum]).trim() === num ? i : -1)).filter((i) => i > 0);
        if (hits.length === 1) row = hits[0];
      }
      if (row < 0 && req.title && cMus >= 0) {
        const t = norm_(req.title);
        row = data.findIndex((r, i) => i > 0 && norm_(r[cMus]) === t);
      }
      if (row < 1) return json_({ ok: false, error: "música não encontrada" });

      const antes = data[row][cBpm];
      sh.getRange(row + 1, cBpm + 1).setValue(bpm);
      log_(pessoa, data[row][cNum] || "", cMus >= 0 ? data[row][cMus] : "", antes, bpm);
      return json_({ ok: true, name: pessoa, before: antes, bpm: bpm });
    } finally {
      lock.releaseLock();
    }
  }
  return json_({ ok: false, error: "ação desconhecida" });
}

// ---------- Auxiliares ----------
function validar_(key) {
  if (!key) return null;
  const rows = acessos_().getDataRange().getValues().slice(1);
  const r = rows.find((x) => String(x[1]).trim() === String(key).trim() && norm_(x[2]) === "sim");
  return r ? String(r[0]).trim() : null;
}

function acessos_() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(SHEET_ACESSOS);
  if (!sh) {
    sh = ss.insertSheet(SHEET_ACESSOS);
    sh.appendRow(["NOME", "SENHA", "ATIVO"]);
    sh.setFrozenRows(1);
  }
  return sh;
}

function log_(quem, num, musica, antes, depois) {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(SHEET_LOG);
  if (!sh) {
    sh = ss.insertSheet(SHEET_LOG);
    sh.appendRow(["DATA", "QUEM", "#", "MÚSICA", "BPM ANTES", "BPM DEPOIS"]);
    sh.setFrozenRows(1);
  }
  sh.appendRow([new Date(), quem, num, musica, antes, depois]);
}

function gerarSenha_() {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Date.now());
  let s = "";
  for (let i = 0; i < 12; i++) s += abc[(bytes[i] + 256) % abc.length] + (i % 4 === 3 && i < 11 ? "-" : "");
  return s;
}

function norm_(s) {
  return String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}
function escape_(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
}
function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
