// parse_ffx_empregados.js
// Node 18+
// Gera arquivo UTF-8 com BOM: carga_funcionarios.sql

const fs = require("fs");
const src = process.argv[2] || "Listagem de Empregados FFX.html";

/** ===== Tabela/colunas (com espaço e acento, entre crases no SQL) ===== */
const TABLE = "funcionarios";
const COLS = {
  CPF: "CPF",
  NOME: "NOME",
  SALARIO: "SALARIO",
  FUNCAO: "FUNÇÃO",
  DATA_ADM: "DATA ADM",
  DATA_DESLIG: "DATA DESLIGAMENTO",
  DATA_AFAST: "DATA AFASTAMENTO",
  CC: "CENTRO DE CUSTO",
  SITU: "SITUAÇÃO",
};
/** ==================================================================== */

// Detectores
const isCC = (s) => /^\d{3}\s-\sFFX\s-\s/i.test(s);
const isCode = (s) => /^\d{6}$/.test(s);
const isDateBR = (s) => /^\d{2}\/\d{2}\/\d{4}$/.test(s);
const isCPF = (s) => /^\d{11}$/.test(s);
const isMoneyBR = (s) => /^\d{1,3}(\.\d{3})*,\d{2}$/.test(s);
const toISO = (d) => (isDateBR(d) ? d.split("/").reverse().join("-") : null);
const moneyToFloat = (v) => parseFloat(v.replace(/\./g, "").replace(",", "."));
const esc = (s) => (s == null ? "NULL" : `'${String(s).replace(/'/g, "''")}'`);

// Decoder de entidades (named + numéricas) e correção de &Eacute sem ';'
const named = {
  nbsp:" ", amp:"&", lt:"<", gt:">", quot:"\"", apos:"'",
  Aacute:"Á", aacute:"á", Eacute:"É", eacute:"é", Iacute:"Í", iacute:"í",
  Oacute:"Ó", oacute:"ó", Uacute:"Ú", uacute:"ú",
  Agrave:"À", agrave:"à", Egrave:"È", egrave:"è", Igrave:"Ì", igrave:"ì",
  Ograve:"Ò", ograve:"ò", Ugrave:"Ù", ugrave:"ù",
  Acirc:"Â", acirc:"â", Ecirc:"Ê", ecirc:"ê", Icirc:"Î", icirc:"î",
  Ocirc:"Ô", ocirc:"ô", Ucirc:"Û", ucirc:"û",
  Atilde:"Ã", atilde:"ã", Otilde:"Õ", otilde:"õ",
  Ccedil:"Ç", ccedil:"ç",
  Ntilde:"Ñ", ntilde:"ñ",
  Uuml:"Ü", uuml:"ü", Yuml:"Ÿ", yuml:"ÿ"
};
function decodeEntities(str) {
  if (!str) return str;
  // completa entidades sem ';'
  str = str.replace(/&([A-Za-z]+)(?![A-Za-z0-9];)/g, "&$1;");
  return str
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h,16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d,10)))
    .replace(/&([A-Za-z]+);/g, (_, n) => (n in named ? named[n] : `&${n};`));
}

// Lê HTML e captura textos dos <font class="f1">
const html = fs.readFileSync(src, "utf8");
const fonts = [];
const re = /<font[^>]*class="f1"[^>]*>([\s\S]*?)<\/font>/gim;
let m;
while ((m = re.exec(html))) {
  const raw = m[1].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
  fonts.push(decodeEntities(raw));
}

// Parse
let currentCC = null;
const rows = [];
for (let i = 0; i < fonts.length; i++) {
  const t = fonts[i];
  if (isCC(t)) { currentCC = t; continue; }
  if (!isCode(t)) continue;

  const codigo = t;
  const nome = fonts[++i] || "";

  while (i + 1 < fonts.length && !isDateBR(fonts[i + 1])) i++;
  const adm = fonts[++i] || "";

  const cargo = fonts[++i] || "";
  const cpf = fonts[++i] || "";
  const possResc = fonts[++i] || "";
  const rescisao = isDateBR(possResc) ? possResc : null;

  const lotacaoLinha = fonts[++i] || "";
  const _sexo = fonts[++i] || "";
  const salarioStr = fonts[++i] || "";

  const centroCusto = isCC(lotacaoLinha) ? lotacaoLinha : currentCC;
  const salario = isMoneyBR(salarioStr) ? moneyToFloat(salarioStr) : null;
  const situacao = rescisao ? "INATIVO" : "ATIVO";

  rows.push({ nome, cpf, salario, cargo, adm, rescisao, centroCusto, situacao });
}

// Monta SQL (com cabeçalho de charset)
let sql = "";
sql += "SET NAMES utf8mb4;\n";
sql += "SET character_set_client = utf8mb4;\n";
sql += "SET character_set_connection = utf8mb4;\n";
sql += "SET character_set_results = utf8mb4;\n\n";

for (const r of rows) {
  const cols = [
    `\`${COLS.CPF}\``,
    `\`${COLS.NOME}\``,
    `\`${COLS.SALARIO}\``,
    `\`${COLS.FUNCAO}\``,
    `\`${COLS.DATA_ADM}\``,
    `\`${COLS.DATA_DESLIG}\``,
    `\`${COLS.DATA_AFAST}\``,
    `\`${COLS.CC}\``,
    `\`${COLS.SITU}\``,
  ];
  const vals = [
    esc(isCPF(r.cpf) ? r.cpf : (r.cpf || null)),
    esc(r.nome || null),
    r.salario == null ? "NULL" : r.salario.toFixed(2),
    esc(r.cargo || null),
    esc(toISO(r.adm) || null),
    esc(r.rescisao ? toISO(r.rescisao) : null),
    "NULL",
    esc(r.centroCusto || null),
    esc(r.situacao),
  ];
  sql += `INSERT INTO \`${TABLE}\` (${cols.join(", ")}) VALUES (${vals.join(", ")});\n`;
}

// Grava em UTF-8 com BOM para evitar mojibake em editores/Windows
fs.writeFileSync("carga_funcionarios.sql", "\uFEFF" + sql, { encoding: "utf8" });

console.log("OK! Gerado: carga_funcionarios.sql (UTF-8 c/ BOM e SET NAMES utf8mb4).");
