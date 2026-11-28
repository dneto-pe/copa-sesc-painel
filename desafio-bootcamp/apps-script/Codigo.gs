/**
 * DESAFIO BOOTCAMP – Sesc Ler Araripina
 * Recebe as inscrições do app e grava na planilha.
 *
 * Como instalar: veja o arquivo COMO-PUBLICAR.md (passo a passo).
 * Resumo: Planilha > Extensões > Apps Script > cole este código >
 *         rode "configurar" uma vez > Implantar > App da Web
 *         (Executar como: Eu · Quem pode acessar: Qualquer pessoa).
 */

const CFG = {
  ABA_INSCRICOES: 'Inscrições',
  ABA_RESUMO: 'Resumo',
  PRAZO: new Date('2026-12-05T12:00:00-03:00'), // fim das inscrições
  DATA_EVENTO: [2026, 12, 5],
  FUSO: 'America/Recife',
  PREFIXO: 'DB-',
  IDADE_MIN: 18,
  IDADE_MAX: 59,
  NIVEIS: ['Iniciante', 'Intermediário', 'Avançado'],
  SEXOS: ['Feminino', 'Masculino'],
  FAIXAS: [[18, 29], [30, 39], [40, 49], [50, 59]],
  PERGUNTAS_PARQ: 7,
};

const CABECALHO = [
  'Nº inscrição', 'Data/hora da inscrição', 'Nome completo', 'CPF', 'Nascimento', 'Idade no evento',
  'Naipe', 'Categoria', 'Nível', 'WhatsApp', 'E-mail', 'Contato de emergência', 'Telefone de emergência',
  'PAR-Q 1', 'PAR-Q 2', 'PAR-Q 3', 'PAR-Q 4', 'PAR-Q 5', 'PAR-Q 6', 'PAR-Q 7',
  'Atestado médico', 'Assinatura eletrônica', 'Data/hora da assinatura', 'LGPD',
  'Navegador', 'Check-in (dia)', 'Alimento entregue', 'Observações',
];
const COL_CPF = 4; // coluna D

/* ------------------------------------------------------------------ */
/* Rode UMA VEZ pelo editor (botão ▶ Executar) para preparar a planilha */
/* ------------------------------------------------------------------ */
function configurar() {
  const aba = abaInscricoes_();
  montarResumo_();
  SpreadsheetApp.getActive().setActiveSheet(aba);
  SpreadsheetApp.getActive().toast('Planilha pronta! Agora faça a implantação como App da Web.', 'Desafio Bootcamp', 8);
}

/* ------------------------------ entrada ------------------------------ */
function doGet() {
  return json_({ ok: true, servico: 'Desafio Bootcamp – inscrições', aberto: new Date() < CFG.PRAZO });
}

function doPost(e) {
  let d;
  try {
    d = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ ok: false, erro: 'invalido', mensagem: 'Requisição inválida.' });
  }
  try {
    if (d.acao === 'verificar') return json_(verificar_(d));
    if (d.acao === 'inscrever') return json_(inscrever_(d));
    return json_({ ok: false, erro: 'invalido', mensagem: 'Ação desconhecida.' });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, erro: 'servidor', mensagem: 'Erro no servidor. Tente novamente em instantes.' });
  }
}

/* ------------------------------ ações ------------------------------ */
function verificar_(d) {
  if (new Date() >= CFG.PRAZO) return { ok: false, erro: 'encerrado' };
  const cpf = soDig_(d.cpf);
  if (!cpfValido_(cpf)) return { ok: false, erro: 'invalido', mensagem: 'CPF inválido.' };
  const achado = buscarCpf_(abaInscricoes_(), cpf);
  return { ok: true, existe: !!achado, numero: achado || undefined };
}

function inscrever_(d) {
  const agora = new Date();
  if (agora >= CFG.PRAZO) return { ok: false, erro: 'encerrado' };

  // ---- validação (não confia no navegador) ----
  const nome = String(d.nome || '').trim().replace(/\s+/g, ' ').slice(0, 90);
  if (nome.split(' ').filter(function (p) { return p.length > 1; }).length < 2) return invalido_('Informe o nome completo.');
  const cpf = soDig_(d.cpf);
  if (!cpfValido_(cpf)) return invalido_('CPF inválido.');
  const nasc = lerData_(d.nascimento);
  if (!nasc) return invalido_('Data de nascimento inválida.');
  const idade = idadeEm_(nasc, CFG.DATA_EVENTO);
  const faixa = CFG.FAIXAS.filter(function (f) { return idade >= f[0] && idade <= f[1]; })[0];
  if (!faixa) return invalido_('O desafio é para atletas de 18 a 59 anos na data do evento.');
  if (CFG.SEXOS.indexOf(d.sexo) < 0) return invalido_('Naipe inválido.');
  if (CFG.NIVEIS.indexOf(d.nivel) < 0) return invalido_('Nível inválido.');
  if (soDig_(d.whatsapp).length < 10) return invalido_('WhatsApp inválido.');
  if (!Array.isArray(d.parq) || d.parq.length !== CFG.PERGUNTAS_PARQ ||
      d.parq.some(function (x) { return typeof x !== 'boolean'; })) return invalido_('Responda todo o PAR-Q.');
  if (d.aceite !== true || d.lgpd !== true) return invalido_('É preciso aceitar o termo.');

  const algumSim = d.parq.some(function (x) { return x; });
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const aba = abaInscricoes_();
    const existente = buscarCpf_(aba, cpf);
    if (existente) return { ok: false, erro: 'duplicado', numero: existente };

    const linha = aba.getLastRow() + 1;
    const numero = CFG.PREFIXO + ('000' + (linha - 1)).slice(-4);
    const quando = Utilities.formatDate(agora, CFG.FUSO, 'dd/MM/yyyy HH:mm:ss');
    const valores = [
      numero, quando, txt_(nome, 90), fmtCpf_(cpf), d.nascimento, idade,
      d.sexo, faixa[0] + ' a ' + faixa[1] + ' anos', d.nivel,
      txt_(d.whatsapp, 20), txt_(d.email, 90), txt_(d.emergNome, 60), txt_(d.emergTel, 20),
    ].concat(d.parq.map(function (x) { return x ? 'SIM' : 'NÃO'; })).concat([
      algumSim ? 'OBRIGATÓRIO – apresentar no dia' : 'Não necessário',
      'Aceito por clique – ' + nome,
      quando,
      'Autorizado',
      txt_(d.navegador, 200),
      '', '', '',
    ]);
    aba.getRange(linha, 1, 1, valores.length).setNumberFormat('@').setValues([valores.map(String)]);
    if (algumSim) aba.getRange(linha, 21).setBackground('#FFE8A3').setFontWeight('bold');
    SpreadsheetApp.flush();
    return { ok: true, numero: numero, dataHora: Utilities.formatDate(agora, CFG.FUSO, "dd/MM/yyyy 'às' HH:mm") };
  } finally {
    lock.releaseLock();
  }
}

/* ------------------------------ planilha ------------------------------ */
function abaInscricoes_() {
  const ss = SpreadsheetApp.getActive();
  let aba = ss.getSheetByName(CFG.ABA_INSCRICOES);
  if (!aba) {
    aba = ss.insertSheet(CFG.ABA_INSCRICOES, 0);
    aba.getRange(1, 1, 1, CABECALHO.length).setValues([CABECALHO])
      .setFontWeight('bold').setBackground('#E38E3C').setFontColor('#0B0B0B').setWrap(true);
    aba.setFrozenRows(1);
    aba.setFrozenColumns(3);
    aba.setColumnWidth(3, 260);
    aba.getRange('A:AB').setNumberFormat('@');
    const def = ss.getSheetByName('Página1') || ss.getSheetByName('Sheet1');
    if (def && def.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(def);
  }
  return aba;
}

function buscarCpf_(aba, cpfDig) {
  const n = aba.getLastRow() - 1;
  if (n < 1) return null;
  const cpfs = aba.getRange(2, COL_CPF, n, 1).getValues();
  const nums = aba.getRange(2, 1, n, 1).getValues();
  for (let i = 0; i < n; i++) if (soDig_(cpfs[i][0]) === cpfDig) return String(nums[i][0]);
  return null;
}

function montarResumo_() {
  const ss = SpreadsheetApp.getActive();
  let r = ss.getSheetByName(CFG.ABA_RESUMO);
  if (r) r.clear(); else r = ss.insertSheet(CFG.ABA_RESUMO);
  const I = "'" + CFG.ABA_INSCRICOES + "'!";
  const faixas = CFG.FAIXAS.map(function (f) { return f[0] + ' a ' + f[1] + ' anos'; });

  r.getRange('A1').setValue('DESAFIO BOOTCAMP – RESUMO DAS INSCRIÇÕES').setFontWeight('bold').setFontSize(14);
  r.getRange('A2').setValue('Atualiza sozinho a cada nova inscrição.').setFontColor('#777');

  r.getRange('A4:D4').setValues([['Categoria', 'Feminino', 'Masculino', 'Total']]);
  faixas.forEach(function (fx, i) {
    const l = 5 + i;
    r.getRange(l, 1).setValue(fx);
    r.getRange(l, 2).setFormula('=COUNTIFS(' + I + 'H:H,A' + l + ',' + I + 'G:G,"Feminino")');
    r.getRange(l, 3).setFormula('=COUNTIFS(' + I + 'H:H,A' + l + ',' + I + 'G:G,"Masculino")');
    r.getRange(l, 4).setFormula('=B' + l + '+C' + l);
  });
  r.getRange('A9').setValue('TOTAL');
  r.getRange('B9').setFormula('=SUM(B5:B8)');
  r.getRange('C9').setFormula('=SUM(C5:C8)');
  r.getRange('D9').setFormula('=SUM(D5:D8)');

  r.getRange('A11:D11').setValues([['Nível', 'Feminino', 'Masculino', 'Total']]);
  CFG.NIVEIS.forEach(function (nv, i) {
    const l = 12 + i;
    r.getRange(l, 1).setValue(nv);
    r.getRange(l, 2).setFormula('=COUNTIFS(' + I + 'I:I,A' + l + ',' + I + 'G:G,"Feminino")');
    r.getRange(l, 3).setFormula('=COUNTIFS(' + I + 'I:I,A' + l + ',' + I + 'G:G,"Masculino")');
    r.getRange(l, 4).setFormula('=B' + l + '+C' + l);
  });

  r.getRange('A16').setValue('Atestados médicos a conferir no dia');
  r.getRange('D16').setFormula('=COUNTIF(' + I + 'U:U,"OBRIGATÓRIO*")');
  r.getRange('A17').setValue('Alimentos esperados (kg)');
  r.getRange('D17').setFormula('=D9');

  [r.getRange('A4:D4'), r.getRange('A11:D11')].forEach(function (g) {
    g.setFontWeight('bold').setBackground('#E38E3C').setFontColor('#0B0B0B');
  });
  r.getRange('A9:D9').setFontWeight('bold').setBackground('#EEEEEE');
  r.getRange('A16:D17').setFontWeight('bold');
  r.setColumnWidth(1, 260);
}

/* ------------------------------ utilidades ------------------------------ */
function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
function invalido_(m) { return { ok: false, erro: 'invalido', mensagem: m }; }
function soDig_(s) { return String(s || '').replace(/\D/g, ''); }
function txt_(s, max) { return String(s || '').trim().slice(0, max).replace(/^[=+\-@]/, "'$&"); }
function fmtCpf_(c) { return c.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4'); }
function cpfValido_(c) {
  if (c.length !== 11 || /^(\d)\1{10}$/.test(c)) return false;
  for (let t = 9; t < 11; t++) {
    let s = 0;
    for (let i = 0; i < t; i++) s += Number(c[i]) * (t + 1 - i);
    if (((s * 10) % 11) % 10 !== Number(c[t])) return false;
  }
  return true;
}
function lerData_(s) {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(s || ''));
  if (!m) return null;
  const d = +m[1], mo = +m[2], a = +m[3];
  const dt = new Date(a, mo - 1, d);
  if (dt.getFullYear() !== a || dt.getMonth() !== mo - 1 || dt.getDate() !== d || a < 1900) return null;
  return [a, mo, d];
}
function idadeEm_(n, ref) {
  let i = ref[0] - n[0];
  if (ref[1] < n[1] || (ref[1] === n[1] && ref[2] < n[2])) i--;
  return i;
}
