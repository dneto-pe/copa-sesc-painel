/**
 * DESAFIO BOOTCAMP – Sesc Ler Araripina
 * Recebe as inscrições do app e grava na planilha.
 *
 * Como instalar: veja o arquivo COMO-PUBLICAR.md (passo a passo).
 * Resumo: Planilha > Extensões > Apps Script > cole este código >
 *         rode "configurar" uma vez > Implantar > App da Web
 *         (Executar como: Eu · Quem pode acessar: Qualquer pessoa).
 *
 * ATUALIZANDO uma versão anterior? Cole o código, rode "configurar" e depois
 * Implantar > Gerenciar implantações > ✏️ Editar > Versão: Nova versão > Implantar.
 * (NÃO use "Nova implantação", senão o endereço /exec muda.)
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

/* Meta de tempo em minutos: [Iniciante, Intermediário, Avançado] */
const META = {
  Feminino:  { '18 a 29 anos': [16, 13, 10], '30 a 39 anos': [17, 14, 11],
               '40 a 49 anos': [18, 15, 12], '50 a 59 anos': [20, 16, 13] },
  Masculino: { '18 a 29 anos': [14, 12, 9],  '30 a 39 anos': [15, 13, 10],
               '40 a 49 anos': [16, 14, 11], '50 a 59 anos': [18, 15, 12] },
};

const CABECALHO = [
  'Nº inscrição', 'Data/hora da inscrição', 'Nome completo', 'CPF', 'Nascimento', 'Idade no evento',
  'Naipe', 'Categoria', 'Nível', 'Meta de tempo (min)', 'Tempo realizado (mm:ss)',
  'WhatsApp', 'E-mail', 'Contato de emergência', 'Telefone de emergência',
  'PAR-Q 1', 'PAR-Q 2', 'PAR-Q 3', 'PAR-Q 4', 'PAR-Q 5', 'PAR-Q 6', 'PAR-Q 7',
  'Atestado médico', 'Assinatura eletrônica', 'Data/hora da assinatura', 'LGPD',
  'Navegador', 'Check-in (dia)', 'Alimento entregue', 'Observações',
];
const COL_CPF = 4;        // D
const COL_NIVEL = 9;      // I
const COL_META = 10;      // J
const COL_TEMPO = 11;     // K
const COL_ATESTADO = 23;  // W

/* ------------------------------------------------------------------ */
/* Rode pelo editor (botão ▶ Executar) para preparar/atualizar a planilha */
/* ------------------------------------------------------------------ */
function configurar() {
  const aba = abaInscricoes_();
  recalcularMetas_(aba);
  formatarTempo_(aba);
  montarResumo_();
  SpreadsheetApp.getActive().setActiveSheet(aba);
  SpreadsheetApp.getActive().toast('Planilha pronta! Se for atualização, publique uma nova versão da implantação.', 'Desafio Bootcamp', 8);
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

  const categoria = faixa[0] + ' a ' + faixa[1] + ' anos';
  const meta = metaDe_(d.sexo, categoria, d.nivel);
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
      d.sexo, categoria, d.nivel, meta, '',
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
    if (algumSim) aba.getRange(linha, COL_ATESTADO).setBackground('#FFE8A3').setFontWeight('bold');
    SpreadsheetApp.flush();
    return { ok: true, numero: numero, meta: meta, dataHora: Utilities.formatDate(agora, CFG.FUSO, "dd/MM/yyyy 'às' HH:mm") };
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
    aba.getRange(1, 1, aba.getMaxRows(), CABECALHO.length).setNumberFormat('@');
    const def = ss.getSheetByName('Página1') || ss.getSheetByName('Sheet1');
    if (def && def.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(def);
    formatarTempo_(aba);
  } else if (String(aba.getRange(1, COL_META).getValue()) !== CABECALHO[COL_META - 1]) {
    migrarColunasTempo_(aba);
  }
  return aba;
}

/* Planilha criada pela versão anterior: insere Meta/Tempo depois de "Nível"
   e preenche a meta das inscrições que já existem. */
function migrarColunasTempo_(aba) {
  aba.insertColumnsAfter(COL_NIVEL, 2);
  aba.getRange(1, COL_META, 1, 2).setValues([[CABECALHO[COL_META - 1], CABECALHO[COL_TEMPO - 1]]])
    .setFontWeight('bold').setBackground('#E38E3C').setFontColor('#0B0B0B').setWrap(true);
  aba.getRange(1, COL_META, aba.getMaxRows(), 2).setNumberFormat('@');
  const n = aba.getLastRow() - 1;
  if (n > 0) {
    const base = aba.getRange(2, 7, n, 3).getValues(); // Naipe, Categoria, Nível
    aba.getRange(2, COL_META, n, 1).setValues(base.map(function (r) {
      const m = metaDe_(String(r[0]), String(r[1]), String(r[2]));
      return [m === '' ? '' : String(m)];
    }));
  }
  formatarTempo_(aba);
}

/* Atualiza a meta de tempo de todas as inscrições já feitas (usa a tabela META atual). */
function recalcularMetas_(aba) {
  const n = aba.getLastRow() - 1;
  if (n < 1) return;
  const base = aba.getRange(2, 7, n, 3).getValues(); // Naipe, Categoria, Nível
  aba.getRange(2, COL_META, n, 1).setNumberFormat('@').setValues(base.map(function (r) {
    const m = metaDe_(String(r[0]), String(r[1]), String(r[2]));
    return [m === '' ? '' : String(m)];
  }));
}

/* Destaques da coluna "Tempo realizado": verde = bateu a meta, vermelho = passou. */
function formatarTempo_(aba) {
  aba.setColumnWidth(COL_META, 110);
  aba.setColumnWidth(COL_TEMPO, 130);
  const faixa = aba.getRange(2, COL_TEMPO, aba.getMaxRows() - 1, 1);
  const k = 'K2', j = 'J2';
  const min = minutosFormula_(k);
  const regras = aba.getConditionalFormatRules().filter(function (r) {
    return !r.getRanges().some(function (g) { return g.getColumn() === COL_TEMPO; });
  });
  regras.push(SpreadsheetApp.newConditionalFormatRule()
    .whenFormulaSatisfied(fx_('=AND(' + k + '<>"",' + min + '<=VALUE(' + j + '))'))
    .setBackground('#C8F0D2').setFontColor('#11612A').setBold(true).setRanges([faixa]).build());
  regras.push(SpreadsheetApp.newConditionalFormatRule()
    .whenFormulaSatisfied(fx_('=AND(' + k + '<>"",' + min + '>VALUE(' + j + '))'))
    .setBackground('#FFD9D3').setFontColor('#9B2A1C').setRanges([faixa]).build());
  aba.setConditionalFormatRules(regras);
  faixa.setDataValidation(SpreadsheetApp.newDataValidation()
    .requireFormulaSatisfied(fx_('=REGEXMATCH(TO_TEXT(' + k + '),"^[0-9]+:[0-9][0-9]$")'))
    .setAllowInvalid(true)
    .setHelpText('Digite o tempo no formato minutos:segundos, ex.: 12:45')
    .build());
}

/* Converte "12:45" (ou "12") em minutos decimais, dentro de uma fórmula. */
function minutosFormula_(c) {
  return 'IFERROR(IF(ISNUMBER(FIND(":",' + c + ')),VALUE(LEFT(' + c + ',FIND(":",' + c + ')-1))+VALUE(MID(' + c +
         ',FIND(":",' + c + ')+1,2))/60,VALUE(' + c + ')),9999)';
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
    r.getRange(l, 2).setFormula(fx_('=COUNTIFS(' + I + 'H:H,A' + l + ',' + I + 'G:G,"Feminino")'));
    r.getRange(l, 3).setFormula(fx_('=COUNTIFS(' + I + 'H:H,A' + l + ',' + I + 'G:G,"Masculino")'));
    r.getRange(l, 4).setFormula(fx_('=B' + l + '+C' + l));
  });
  r.getRange('A9').setValue('TOTAL');
  r.getRange('B9').setFormula(fx_('=SUM(B5:B8)'));
  r.getRange('C9').setFormula(fx_('=SUM(C5:C8)'));
  r.getRange('D9').setFormula(fx_('=SUM(D5:D8)'));

  r.getRange('A11:D11').setValues([['Nível', 'Feminino', 'Masculino', 'Total']]);
  CFG.NIVEIS.forEach(function (nv, i) {
    const l = 12 + i;
    r.getRange(l, 1).setValue(nv);
    r.getRange(l, 2).setFormula(fx_('=COUNTIFS(' + I + 'I:I,A' + l + ',' + I + 'G:G,"Feminino")'));
    r.getRange(l, 3).setFormula(fx_('=COUNTIFS(' + I + 'I:I,A' + l + ',' + I + 'G:G,"Masculino")'));
    r.getRange(l, 4).setFormula(fx_('=B' + l + '+C' + l));
  });

  const K = I + 'K2:K', J = I + 'J2:J', G = I + 'G2:G';
  const bateu = function (sexo) {
    return '=ARRAYFORMULA(SUMPRODUCT((' + K + '<>"")' + (sexo ? '*(' + G + '="' + sexo + '")' : '') +
           '*(' + minutosFormula_(K) + '<=IFERROR(VALUE(' + J + '),0))))';
  };
  const fez = function (sexo) {
    return '=SUMPRODUCT((' + K + '<>"")' + (sexo ? '*(' + G + '="' + sexo + '")' : '') + ')';
  };
  r.getRange('A16:D16').setValues([['No dia do evento', 'Feminino', 'Masculino', 'Total']]);
  r.getRange('A17').setValue('Concluíram o circuito (tempo anotado)');
  r.getRange('B17').setFormula(fx_(fez('Feminino')));
  r.getRange('C17').setFormula(fx_(fez('Masculino')));
  r.getRange('D17').setFormula(fx_(fez('')));
  r.getRange('A18').setValue('Bateram a meta de tempo');
  r.getRange('B18').setFormula(fx_(bateu('Feminino')));
  r.getRange('C18').setFormula(fx_(bateu('Masculino')));
  r.getRange('D18').setFormula(fx_(bateu('')));

  r.getRange('A20').setValue('Atestados médicos a conferir no dia');
  r.getRange('D20').setFormula(fx_('=COUNTIF(' + I + 'W:W,"OBRIGATÓRIO*")'));
  r.getRange('A21').setValue('Alimentos esperados (kg)');
  r.getRange('D21').setFormula(fx_('=D9'));

  [r.getRange('A4:D4'), r.getRange('A11:D11'), r.getRange('A16:D16')].forEach(function (g) {
    g.setFontWeight('bold').setBackground('#E38E3C').setFontColor('#0B0B0B');
  });
  r.getRange('A9:D9').setFontWeight('bold').setBackground('#EEEEEE');
  r.getRange('A18:D18').setFontWeight('bold').setFontColor('#11612A');
  r.getRange('A20:D21').setFontWeight('bold');
  r.setColumnWidth(1, 280);
}

/* ------------------------------ utilidades ------------------------------ */
/* Planilhas em português (e outras localidades) usam ';' como separador de argumentos. */
function fx_(f) {
  if (/^(en|ja|ko|zh|he|th)/i.test(SpreadsheetApp.getActive().getSpreadsheetLocale())) return f;
  let q = false, o = '';
  for (let i = 0; i < f.length; i++) {
    const c = f[i];
    if (c === '"') q = !q;
    o += (c === ',' && !q) ? ';' : c;
  }
  return o;
}
function metaDe_(sexo, categoria, nivel) {
  const t = (META[sexo] || {})[categoria];
  const i = CFG.NIVEIS.indexOf(nivel);
  return t && i >= 0 ? t[i] : '';
}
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
