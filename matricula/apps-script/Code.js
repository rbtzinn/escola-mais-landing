/**
 * Escola+ · Matrícula: recebe o formulário e grava na planilha da escola.
 *
 * Como usar (passo a passo em apps-script/README.md):
 *   1. Abra o editor: pela planilha (Extensões > Apps Script) ou direto em https://script.new.
 *      Cole este arquivo e salve.
 *   2. Em Configurações do projeto > Propriedades do script, crie:
 *      - FORM_TOKEN: o mesmo valor de VITE_FORM_TOKEN na Vercel;
 *      - SHEET_ID: o link (ou o ID) da planilha. Só é preciso se abriu pelo script.new.
 *   3. Rode `setup` (cria as abas e a formatação; rode de novo sempre que trocar este código).
 *   4. Se tiver, cole os aprovados na aba "Aprovados" (CPF e data de nascimento; modalidade e
 *      curso opcionais) e, se quiser, o período na aba "Config".
 *   5. Implantar > Nova implantação > App da Web: executar como "Eu"; acesso "Qualquer pessoa".
 *
 * Travas: só dentro do período (uma exceção libera um aluno fora dele); envios em rajada são
 * recusados. A lista de aprovados não bloqueia: serve de checklist na coluna "Lista de
 * aprovados" (Sim, Não, Sim com curso diferente ou Sem lista). Um CPF com matrícula no período
 * não envia de novo: valendo, o formulário avisa que ele já mandou; cancelada, avisa que foi
 * cancelada. Nos dois casos manda falar com a coordenação, que só libera reativando a matrícula.
 * Toda matrícula entra como "Matriculado"; a coordenação pode marcar "Pendente" ou "Cancelado"
 * (os dois com motivo) pelo painel (/admin). Cancelada, a linha sai da aba do ano e vai para a aba
 * "Cancelados" (com a coluna "Período"), para a aba do ano ficar limpa para montar as turmas;
 * voltando para Matriculado ou Pendente, a linha volta para a aba do ano com o mesmo protocolo.
 *
 * Diploma: a secretaria preenche SISTEC, registro, folha e livro na ficha do aluno (painel) e a
 * direção configura o resto na aba "Diploma" do painel (fica guardado na aba "Diploma").
 *
 * Painel: crie a propriedade ADMIN_SENHA. O 1º acesso em /admin é com o login "admin" e essa
 * senha; depois a direção cria os usuários no próprio painel.
 *
 * Abas por período: cada ano (Integrado, ex.: "2027") ou semestre (Subsequente, ex.: "2027.1")
 * tem a sua aba de matrículas, criada sozinha no primeiro envio (ou no `setup`, com a propriedade
 * PERIODO). A aba antiga "Matrículas" vira a aba do ano dela (ex.: "2026"). Config, Aprovados,
 * Exceções, Usuários e Diploma continuam como estavam e valem para todos os períodos.
 *
 * Distância: cada matrícula ganha a coluna "Distância da escola (km)", em linha reta, pelo bairro
 * e pela cidade do aluno (serviço de mapas do Google, de graça; cada bairro é buscado uma vez e
 * fica guardado na aba escondida "Locais"). Para preencher as matrículas antigas, rode
 * `calcularDistancias`.
 *
 * As funções puras (sem SpreadsheetApp) ficam no topo e são testadas no projeto com Vitest.
 */

/* ---------- Comece por aqui: escolha `setup` ao lado de Executar ---------- */

/**
 * Rode uma vez (e de novo sempre que atualizar este código): cria as abas "Matrículas",
 * "Resumo por curso", "Aprovados", "Config", "Exceções" e "Usuários" (escondida), já
 * formatadas, sem apagar o que já existe.
 */
function setup() {
  var criada = createSheetIfNeeded_();
  var made = ensureSheets_();
  setupConfig_(made.config);
  var periodo = currentPeriod_(made.config);
  if (periodo) periodSheet_(made, periodo, true);
  made.periods.forEach(function (name) {
    var sheet = made.byName[name];
    var current = sheet.getLastRow() > 0 ? sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), 1)).getValues()[0] : [];
    var header = mergeHeader(
      current.filter(function (c) {
        return c !== '';
      }),
      [],
    );
    sheet.getRange(1, 1, 1, header.length).setValues([header]);
    styleHeader_(sheet, header.length);
    annotateHeader_(sheet, header, {});
  });
  setupApproved_(made.approved);
  setupExceptions_(made.exceptions);
  setupUsers_(made.users);
  setupDiploma_(made.diploma);
  setupLocais_(made.locais);
  setupForm_(made.formulario);
  secret_();
  writeSummary_(made);
  styleSummary_(made.summary);
  installSummaryTrigger_(made.ss);
  removeEmptyDefaultSheet_(made.ss);

  var aprovados = Math.max(made.approved.getLastRow() - 1, 0);
  if (criada) Logger.log('Planilha nova criada no seu Google Planilhas: ' + criada.getUrl());
  Logger.log('Pronto: abas criadas na planilha "' + made.ss.getName() + '".');
  Logger.log(
    made.periods.length
      ? 'Abas de matrículas: ' + made.periods.join(', ') + '.'
      : 'A aba do período (ex.: "2027") aparece no primeiro envio. Para criar já, escolha o ano no painel (aba Período).',
  );
  Logger.log(
    aprovados
      ? 'Lista de aprovados: ' + aprovados + ' aluno(s).'
      : 'A aba "' + APPROVED_NAME + '" está vazia: as matrículas entram com "Sem lista" na coluna "' + LIST_COLUMN + '".',
  );
  Logger.log(
    props_().getProperty('ADMIN_SENHA')
      ? 'Painel: entre em /admin com o login "admin" e a senha ADMIN_SENHA.'
      : 'ATENÇÃO: crie a propriedade ADMIN_SENHA para entrar no painel /admin.',
  );
  var faltam = fillDistances_(made, 60 * 1000);
  Logger.log(faltam ? 'Distâncias: faltam ' + faltam + '. Rode calcularDistancias para continuar.' : 'Distâncias em dia.');
}

/**
 * Preenche a coluna "Distância da escola (km)" das matrículas que ainda não têm (as antigas, ou as
 * que o serviço de mapas não respondeu na hora). Pode rodar quantas vezes quiser.
 */
function calcularDistancias() {
  var faltam = fillDistances_(ensureSheets_(), 4 * 60 * 1000);
  Logger.log(faltam ? 'Faltam ' + faltam + ' matrícula(s): rode de novo.' : 'Pronto: todas as distâncias preenchidas.');
}

/** Roda sozinho quando alguém edita a planilha (ex.: muda o Status): refaz o resumo. */
function atualizarResumo(e) {
  if (e && e.range && !isPeriod(e.range.getSheet().getName())) return;
  // Mexeram no cabeçalho: o texto da pergunta no site acompanha (ou o nome volta).
  if (e && e.range && e.range.getRow() === 1) return onHeaderEdit_(e);
  writeSummary_(ensureSheets_());
}

/* ---------- Configuração ---------- */

/** Nome da aba única de antes das abas por período: vira a aba do ano dela (ex.: "2026"). */
var LEGACY_NAME = 'Matrículas';
/** Aba de matrículas de um período: "2027" (ano) ou "2027.1" / "2027.2" (semestre). */
var PERIOD_RE = /^\d{4}(\.[12])?$/;
var LOCAIS_NAME = 'Locais';
var LOCAIS_COLUMNS = ['Chave', 'Latitude', 'Longitude', 'Encontrado'];
var DIST_COLUMN = 'Distância da escola (km)';
/** Endereço da escola para medir a distância (a propriedade ESCOLA_ENDERECO troca). */
var ESCOLA_ENDERECO = 'Avenida Brasil, Rio Doce, Olinda - PE, 53150-470, Brasil';
var SUMMARY_NAME = 'Resumo por curso';
var APPROVED_NAME = 'Aprovados';
var CONFIG_NAME = 'Config';
var EXCEPTIONS_NAME = 'Exceções';
var USERS_NAME = 'Usuários';
var DIPLOMA_NAME = 'Diploma';
/** Aba escondida com as versões do formulário editadas no painel (a última é a que vale). */
var FORM_NAME = 'Formulário';
/** Matrículas canceladas de todos os períodos (a coluna "Período" diz de qual aba vieram). */
var CANCEL_NAME = 'Cancelados';
var CANCEL_PERIOD = 'Período';
/** Preenchida pelo botão "Liberar novo envio" do painel: o CPF dessa cancelada pode mandar de novo. */
var RELEASE_COL = 'Liberado para reenviar';
var FORM_COLUMNS = ['Versão', 'Publicado em', 'Por', 'O que mudou', 'Formulário (não edite)'];
/** Uma célula do Sheets guarda até 50 mil caracteres. */
var MAX_FORM_JSON = 45000;
var DIPLOMA_COLUMNS = ['Código SISTEC', 'Registro escolar', 'Folha', 'Livro', 'Data de conclusão', 'Semestres e frequências'];
var MAX_DIPLOMA_JSON = 45000; // uma célula guarda até 50 mil caracteres
var EXCEPTION_COLUMNS = ['CPF', 'Data de nascimento', 'Nome', 'Fora do período', 'Válida até', 'Criada por', 'Criada em', 'Usada em'];
var USER_COLUMNS = ['Nome', 'Login', 'Papel', 'Salt', 'Hash', 'Ativo', 'Criado em'];
var ROLES = ['direcao', 'coordenacao'];
var SESSION_HOURS = 8;
var HASH_ROUNDS = 1000;
var MAX_LOGIN_FAILS = 5; // por login, a cada 15 minutos
var LIST_COLUMN = 'Lista de aprovados';
var FIXED_COLUMNS = ['Enviado em', 'Protocolo', 'Status', 'Observação', 'Alterado por', 'Alterado em', 'CPF do aluno', LIST_COLUMN, DIST_COLUMN].concat(DIPLOMA_COLUMNS);
var APPROVED_COLUMNS = ['CPF', 'Data de nascimento', 'Nome', 'Modalidade', 'Curso'];
var STATUS = ['Matriculado', 'Pendente', 'Cancelado'];
var TZ = 'America/Recife';
var MAX_COLUMNS = 400;
var MAX_CELL = 1000;

/** Limites contra quem tenta lotar a planilha ou adivinhar dados. */
var MAX_REQUESTS_PER_MINUTE = 300; // todos os alunos juntos (cada matrícula faz 2: conferência e envio)

var BLUE = '#0032a8';
var CREAM = '#fef1cf';
var CREAM_DARK = '#f7e6bd';
var INK = '#141a3c';
var PINK = '#fc3b7f';
var YELLOW = '#fde9a8';
var GRAY = '#e4e4e4';

/* ---------- Funções puras ---------- */

function onlyDigits(s) {
  return String(s == null ? '' : s).replace(/\D/g, '');
}

/** Mesma conferência do formulário: os dois dígitos verificadores do CPF. */
function isValidCpf(raw) {
  var d = onlyDigits(raw);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  function digit(len) {
    var sum = 0;
    for (var i = 0; i < len; i++) sum += Number(d[i]) * (len + 1 - i);
    var r = (sum * 10) % 11;
    return r === 10 ? 0 : r;
  }
  return digit(9) === Number(d[9]) && digit(10) === Number(d[10]);
}

/** Recusa o que não veio do formulário: CPF inválido, formato errado, texto grande demais. */
function validatePayload(data) {
  if (!data || typeof data !== 'object') return 'Envio vazio.';
  if (!isValidCpf(data.cpf)) return 'CPF inválido.';
  if (!Array.isArray(data.columns) || !Array.isArray(data.row)) return 'Formato inválido.';
  if (data.columns.length !== data.row.length || data.columns.length > MAX_COLUMNS)
    return 'Formato inválido.';
  for (var i = 0; i < data.row.length; i++) {
    if (typeof data.columns[i] !== 'string' || typeof data.row[i] !== 'string')
      return 'Formato inválido.';
    if (data.row[i].length > MAX_CELL) return 'Resposta grande demais.';
  }
  // Pergunta de cada coluna (opcional; vira a nota do cabeçalho).
  if (data.ids !== undefined) {
    if (!Array.isArray(data.ids) || data.ids.length !== data.columns.length) return 'Formato inválido.';
    for (var j = 0; j < data.ids.length; j++)
      if (typeof data.ids[j] !== 'string' || data.ids[j].length > 120 || /[\[\]]/.test(data.ids[j]))
        return 'Formato inválido.';
  }
  return null;
}

/**
 * Impede que uma resposta vire fórmula na planilha (=, +, -, @ no começo): um aluno poderia
 * digitar "=IMPORTXML(...)". Prefixar com apóstrofo faz o Sheets tratar como texto.
 */
function safeCell(v) {
  var s = String(v == null ? '' : v);
  return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
}

/**
 * Cabeçalho final: o atual mais as colunas que faltam (as fixas, como "Status" em planilha
 * antiga, e as novas que o formulário passou a enviar).
 */
function mergeHeader(current, columns) {
  var header = current && current.length ? current.slice() : [];
  FIXED_COLUMNS.concat(columns).forEach(function (c) {
    if (header.indexOf(c) < 0) header.push(c);
  });
  return header;
}

/** Linha na ordem do cabeçalho da planilha (que pode ter colunas em outra ordem). */
function buildRow(header, data, protocolo, enviadoEm, lista, distancia) {
  var byName = {};
  for (var i = 0; i < data.columns.length; i++) byName[data.columns[i]] = data.row[i];
  return header.map(function (col) {
    if (col === 'Enviado em') return enviadoEm;
    if (col === 'Protocolo') return protocolo;
    if (col === 'Status') return 'Matriculado';
    if (col === 'CPF do aluno') return onlyDigits(data.cpf);
    if (col === LIST_COLUMN) return lista || '';
    if (col === DIST_COLUMN) return distancia || '';
    return safeCell(byName[col] != null ? byName[col] : '');
  });
}

/** Linha (0 = primeira de dados) do CPF na coluna de CPFs, ou -1. */
function findCpfRow(cpfColumn, cpf) {
  var target = onlyDigits(cpf);
  for (var i = 0; i < cpfColumn.length; i++) if (onlyDigits(cpfColumn[i]) === target) return i;
  return -1;
}

/**
 * Contagem por modalidade e curso a partir das linhas da planilha (sem o cabeçalho):
 * [modalidade, curso, matrículas, pendentes]. Matrícula cancelada não conta.
 * Feita pelo script, e não por fórmula, para funcionar em planilha de qualquer idioma.
 */
function countByCourse(header, rows) {
  var im = header.indexOf('Modalidade');
  var ic = header.indexOf('Curso');
  var is = header.indexOf('Status');
  if (ic < 0) return [];
  var counts = {};
  var order = [];
  rows.forEach(function (r) {
    var curso = String(r[ic] || '').trim();
    var status = is >= 0 ? String(r[is] || '').trim() : '';
    if (!curso || status === 'Cancelado') return;
    var mod = im >= 0 ? String(r[im] || '').trim() : '';
    var key = mod + '\u0000' + curso;
    if (!(key in counts)) {
      counts[key] = [0, 0];
      order.push(key);
    }
    counts[key][0]++;
    if (status === 'Pendente') counts[key][1]++;
  });
  return order.sort().map(function (k) {
    var parts = k.split('\u0000');
    return [parts[0], parts[1], counts[k][0], counts[k][1]];
  });
}

/** Aceita o link inteiro da planilha ou só o ID ("…/spreadsheets/d/<ID>/edit" → "<ID>"). */
function extractSheetId(raw) {
  var s = String(raw == null ? '' : raw).trim();
  var m = /\/d\/([a-zA-Z0-9-_]+)/.exec(s);
  return m ? m[1] : s;
}

function makeProtocol(year, n) {
  return 'MAT-' + year + '-' + ('0000' + n).slice(-4);
}

/** É nome de aba de período ("2027", "2027.1")? */
function isPeriod(name) {
  return PERIOD_RE.test(String(name == null ? '' : name).trim());
}

/**
 * Período que o formulário mandou, se for válido e perto de agora (do ano passado a daqui a dois
 * anos): quem chama o script direto não consegue criar abas à toa. Senão, ''.
 */
function periodFor(raw, nowYear) {
  var p = String(raw == null ? '' : raw).trim();
  if (!isPeriod(p)) return '';
  var year = Number(p.slice(0, 4));
  return year >= nowYear - 1 && year <= nowYear + 2 ? p : '';
}

/** Períodos do mais novo para o mais antigo ("2027.2", "2027.1", "2027", "2026"). */
function sortPeriods(names) {
  var key = function (p) {
    return Number(p.slice(0, 4)) * 10 + (p.length > 4 ? Number(p.slice(5)) : 0);
  };
  return names.filter(isPeriod).sort(function (a, b) {
    return key(b) - key(a);
  });
}

/** Chave de um lugar no cache de locais: "bairro|cidade|uf", sem acento e minúsculo. */
function placeKey(bairro, cidade, uf) {
  return [bairro, cidade, uf]
    .map(function (x) {
      return normText(x);
    })
    .join('|');
}

/** Distância em linha reta (km) entre dois pontos {lat, lng}. */
function distanceKm(a, b) {
  var rad = Math.PI / 180;
  var dLat = (b.lat - a.lat) * rad;
  var dLng = (b.lng - a.lng) * rad;
  var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/** "12,3" (uma casa, vírgula), como a planilha em português mostra. */
function formatKm(km) {
  return (Math.round(km * 10) / 10).toFixed(1).replace('.', ',');
}

/* ---------- Lista de aprovados, período e limites (funções puras) ---------- */

/** Texto para comparar: sem acento, minúsculo, espaços simples ("Farmácia " = "farmacia"). */
function normText(s) {
  return String(s == null ? '' : s)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** CPF com 11 dígitos, repondo zeros que a planilha come quando o CPF vira número. */
function normCpf(s) {
  var d = onlyDigits(s);
  return d.length >= 9 && d.length < 11 ? ('00' + d).slice(-11) : d;
}

/**
 * Data em texto ("15/03/2010", "5/3/2010", "15-03-2010", "2010-03-15") como chave "20100315",
 * ou "" se não for uma data de verdade.
 */
function dateKey(s) {
  var t = String(s == null ? '' : s).trim();
  var m = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/.exec(t);
  var y, mo, d;
  if (m) {
    d = +m[1];
    mo = +m[2];
    y = +m[3];
  } else if ((m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t))) {
    y = +m[1];
    mo = +m[2];
    d = +m[3];
  } else return '';
  var date = new Date(y, mo - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d) return '';
  return String(y) + ('0' + mo).slice(-2) + ('0' + d).slice(-2);
}

/** "20270201" → "01/02/2027". */
function formatKey(k) {
  return k ? k.slice(6, 8) + '/' + k.slice(4, 6) + '/' + k.slice(0, 4) : '';
}

/** 'antes', 'aberto' ou 'depois'. Data em branco não limita. */
function periodStatus(todayKey, startKey, endKey) {
  if (startKey && todayKey < startKey) return 'antes';
  if (endKey && todayKey > endKey) return 'depois';
  return 'aberto';
}

/**
 * Linhas da aba Aprovados viram {cpf, nasc, modalidade, curso}. Acha as colunas pelo nome,
 * então a escola pode mudar a ordem ou acrescentar outras. `toKey` converte a data da célula.
 */
function readApproved(header, rows, toKey) {
  var h = header.map(normText);
  var ic = h.indexOf('cpf');
  var inasc = h.indexOf('data de nascimento');
  var inome = h.indexOf('nome');
  var im = h.indexOf('modalidade');
  var icur = h.indexOf('curso');
  if (ic < 0 || inasc < 0) return [];
  return rows
    .map(function (r) {
      return {
        cpf: normCpf(r[ic]),
        nasc: (toKey || dateKey)(r[inasc]),
        nome: inome >= 0 ? String(r[inome] || '').trim() : '',
        modalidade: im >= 0 ? String(r[im] || '').trim() : '',
        curso: icur >= 0 ? String(r[icur] || '').trim() : '',
      };
    })
    .filter(function (a) {
      return a.cpf.length === 11;
    });
}

/** O aprovado com esse CPF e essa data de nascimento, ou null. */
function findApproved(list, cpf, nascimento) {
  var c = normCpf(cpf);
  var n = dateKey(nascimento);
  if (!n) return null;
  for (var i = 0; i < list.length; i++) if (list[i].cpf === c && list[i].nasc === n) return list[i];
  return null;
}

/** Valor de uma coluna no envio do formulário ("Curso", "Data de nascimento"...). */
function columnValue(data, name) {
  var i = data.columns.indexOf(name);
  return i >= 0 ? String(data.row[i] || '').trim() : '';
}

/** A modalidade ou o curso escolhidos batem com os da lista? (Coluna vazia na lista: tudo vale.) */
function courseMatches(approved, modalidade, curso) {
  if (approved.modalidade && normText(approved.modalidade) !== normText(modalidade)) return false;
  if (approved.curso && normText(approved.curso) !== normText(curso)) return false;
  return true;
}

/**
 * O checklist da coluna "Lista de aprovados": a lista não bloqueia ninguém, só avisa a
 * coordenação. "Sem lista" quando a aba Aprovados está vazia.
 */
function approvalCheck(list, cpf, nascimento, modalidade, curso) {
  if (!list || !list.length) return 'Sem lista';
  var a = findApproved(list, cpf, nascimento);
  if (!a) return 'Não';
  return courseMatches(a, modalidade, curso) ? 'Sim' : 'Sim, curso diferente';
}

/** Soma 1 num contador do cache e devolve o novo valor. */
function bump(cache, key, seconds) {
  var n = Number(cache.get(key) || 0) + 1;
  cache.put(key, String(n), seconds);
  return n;
}

/** Passou do limite de pedidos por minuto (todos juntos)? */
function tooManyRequests(cache, nowMs) {
  return bump(cache, 'req:' + Math.floor(nowMs / 60000), 120) > MAX_REQUESTS_PER_MINUTE;
}


/* ---------- Exceções, usuários e sessão (funções puras) ---------- */

var YES = 'Sim';

/**
 * Linhas da aba Exceções viram objetos. `linha` é o número da linha na planilha (2 = primeira),
 * para o painel conseguir remover.
 */
function readExceptions(header, rows, toKey) {
  var h = header.map(normText);
  var col = function (name) {
    return h.indexOf(normText(name));
  };
  var key = toKey || dateKey;
  var yes = function (v) {
    return normText(v) === 'sim';
  };
  return rows
    .map(function (r, i) {
      return {
        linha: i + 2,
        cpf: normCpf(r[col('CPF')]),
        nasc: key(r[col('Data de nascimento')]),
        nome: String(r[col('Nome')] || '').trim(),
        periodo: yes(r[col('Fora do período')]),
        validade: key(r[col('Válida até')]),
        criadaPor: String(r[col('Criada por')] || '').trim(),
        criadaEm: String(r[col('Criada em')] || '').trim(),
        usadaEm: String(r[col('Usada em')] || '').trim(),
      };
    })
    .filter(function (e) {
      return e.cpf.length === 11;
    });
}

/** Exceção que vale agora para esse aluno: CPF e nascimento batem, não foi usada e está no prazo. */
function findException(list, cpf, nascimento, todayKey) {
  var c = normCpf(cpf);
  var n = dateKey(nascimento);
  for (var i = 0; i < list.length; i++) {
    var e = list[i];
    if (e.cpf === c && e.nasc === n && !e.usadaEm && (!e.validade || e.validade >= todayKey)) return e;
  }
  return null;
}

/** Login aceito: minúsculas, números, ponto, hífen e sublinhado (3 a 30). */
function validLogin(s) {
  return /^[a-z0-9._-]{3,30}$/.test(String(s || ''));
}

/** Senha embaralhada: o mesmo texto e o mesmo salt dão o mesmo resultado; o contrário é impossível. */
function hashPassword(senha, salt, digestFn) {
  var h = '';
  for (var i = 0; i < HASH_ROUNDS; i++) h = digestFn(salt + '|' + h + '|' + senha);
  return h;
}

/** Comparação que não para no primeiro caractere diferente. */
function sameText(a, b) {
  a = String(a);
  b = String(b);
  var diff = a.length ^ b.length;
  for (var i = 0; i < Math.max(a.length, b.length); i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Sessão: "login|papel|expira|assinatura". A assinatura impede trocar o papel ou o prazo. */
function signToken(login, papel, expMs, secret, hmacFn) {
  var body = login + '|' + papel + '|' + expMs;
  return body + '|' + hmacFn(body, secret);
}

/** Dados da sessão, ou null se a assinatura não bate ou se venceu. */
function verifyToken(token, secret, hmacFn, nowMs) {
  var parts = String(token || '').split('|');
  if (parts.length !== 4) return null;
  var body = parts.slice(0, 3).join('|');
  if (!sameText(hmacFn(body, secret), parts[3])) return null;
  var exp = Number(parts[2]);
  if (!(exp > nowMs)) return null;
  if (ROLES.indexOf(parts[1]) < 0) return null;
  return { login: parts[0], papel: parts[1], exp: exp };
}

/**
 * O que cada papel pode fazer no painel. A coordenação vê, muda status, preenche o diploma e troca
 * o ano ou semestre da matrícula.
 */
var COORD_ACTIONS = ['painel', 'status', 'liberar_cpf', 'diploma_aluno', 'ano_matricula'];
var ADMIN_ACTIONS = [
  'painel',
  'ano_matricula',
  'formulario',
  'formulario_versao',
  'formulario_publicar',
  'status',
  'liberar_cpf',
  'diploma_aluno',
  'diploma_config',
  'comprovante',
  'periodo',
  'aprovados_add',
  'aprovados_remover',
  'excecao_add',
  'excecao_remover',
  'usuario_add',
  'usuario_senha',
  'usuario_ativo',
];
function canDo(papel, action) {
  if (papel === 'direcao') return ADMIN_ACTIONS.indexOf(action) >= 0;
  if (papel === 'coordenacao') return COORD_ACTIONS.indexOf(action) >= 0;
  return false;
}

/** Erro na mudança de status, ou null. Pendente precisa de motivo. */
function statusError(status, observacao) {
  if (STATUS.indexOf(status) < 0) return 'Status inválido.';
  if (status === 'Pendente' && !String(observacao || '').trim()) return 'Escreva o motivo da pendência.';
  if (status === 'Cancelado' && !String(observacao || '').trim()) return 'Escreva o motivo do cancelamento.';
  if (String(observacao || '').length > 500) return 'Motivo muito longo.';
  return null;
}

/**
 * Dados do diploma de um aluno: SISTEC, registro (número), folha e livro. Erro ou null.
 * `registros` são os registros já usados por outras matrículas, para não repetir.
 */
function diplomaError(data, registros) {
  var sistec = String(data.sistec || '').trim();
  var registro = String(data.registro || '').trim();
  var folha = String(data.folha || '').trim();
  var livro = String(data.livro || '').trim();
  var conclusao = String(data.conclusao || '').trim();
  if (sistec.length > 60 || folha.length > 10 || livro.length > 10) return 'Texto longo demais.';
  if (String(data.modulos || '').length > 300) return 'Texto longo demais.';
  if (conclusao && !dateKey(conclusao)) return 'Data de conclusão inválida.';
  if (registro && !/^\d{1,7}$/.test(registro)) return 'O registro escolar tem que ser um número.';
  if (registro && registros.indexOf(String(Number(registro))) >= 0)
    return 'O registro ' + registro + ' já é de outro aluno.';
  return null;
}

/** Linhas coladas no painel: {cpf, nasc, nome, modalidade, curso}. Devolve as boas e as recusadas. */
function checkApprovedLines(lines) {
  var ok = [];
  var bad = [];
  (lines || []).forEach(function (l, i) {
    var cpf = normCpf(l && l.cpf);
    var nasc = dateKey(l && l.nasc);
    if (!isValidCpf(cpf)) bad.push({ linha: i + 1, motivo: 'CPF inválido' });
    else if (!nasc) bad.push({ linha: i + 1, motivo: 'Data de nascimento inválida' });
    else
      ok.push({
        cpf: cpf,
        nasc: formatKey(nasc),
        nome: String(l.nome || '').trim().slice(0, 120),
        modalidade: String(l.modalidade || '').trim().slice(0, 40),
        curso: String(l.curso || '').trim().slice(0, 80),
      });
  });
  return { ok: ok, bad: bad };
}

/* ---------- Planilha ---------- */

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(
    ContentService.MimeType.JSON,
  );
}

/**
 * Pedidos que chegam aqui:
 *  - do formulário: action "check" (confere CPF e nascimento no começo) ou sem action (o envio);
 *  - do painel (/admin): "login" e as ações de ADMIN_ACTIONS, sempre com a sessão.
 */
function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    if (!data || typeof data !== 'object') return json({ status: 'erro', message: 'Envio vazio.' });
    // "ping": o site chama ao abrir para acordar o script e saber o ano ou semestre da matrícula.
    // Não lê token, não entra na fila e só lê a aba Config.
    if (data.action === 'ping') return json(ping_());
    if (data.action === 'login' || ADMIN_ACTIONS.indexOf(data.action) >= 0) return json(admin_(data));

    var token = PropertiesService.getScriptProperties().getProperty('FORM_TOKEN');
    if (token && data.token !== token) return json({ status: 'erro', message: 'Envio não autorizado.' });
    if (!isValidCpf(data.cpf)) return json({ status: 'erro', message: 'CPF inválido.' });
    if (data.action !== 'check') {
      var invalid = validatePayload(data);
      if (invalid) return json({ status: 'erro', message: invalid });
    }
    // A conferência do começo só lê: não entra na fila das gravações. Os contadores de tentativas
    // (CacheService) podem contar a menos numa corrida, o que é aceitável.
    if (data.action === 'check') return json(check_(data));
    // Tudo o que só lê fica fora da fila (conferências, distância); na fila, só a gravação da
    // linha, para muitos alunos ao mesmo tempo não esperarem uns pelos outros.
    // O site tenta de novo sozinho quando a resposta se perde: se o envio já gravou, devolve o
    // mesmo protocolo em vez de dizer que o CPF já tem matrícula.
    var key = envioKey_(data);
    var cache = CacheService.getScriptCache();
    var again = key && cache.get(key);
    if (again) return json(JSON.parse(again));
    var made = ensureSheets_();
    data._distancia = distanceForData_(made, data);
    var prep = prepareSave_(made, data);
    if (prep.result) return json(prep.result);
    var saved = writeRow_(prep, data);
    afterSave_(made, prep, data, saved);
    // Para o comprovante: data e hora do envio e os próximos passos que a escola escreveu.
    var reply = {
      status: 'ok',
      protocolo: saved.protocolo,
      enviadoEm: saved.enviadoEm,
      proximos: readNextSteps_(made.config),
      periodo: prep.periodo,
    };
    if (key) cache.put(key, JSON.stringify(reply), 21600);
    return json(reply);
  } catch (err) {
    return json({ status: 'erro', message: 'Falha ao gravar na planilha.' });
  }
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function todayKey_() {
  return Utilities.formatDate(new Date(), TZ, 'yyyyMMdd');
}

function stamp_() {
  return Utilities.formatDate(new Date(), TZ, 'dd/MM/yyyy HH:mm');
}

/**
 * Travas comuns aos dois pedidos: limite de pedidos e período. Uma exceção criada no painel
 * libera o período para um aluno. A lista de aprovados não trava: vira o checklist da planilha.
 */
function gate_(made, cpf, nascimento) {
  var cache = CacheService.getScriptCache();
  if (tooManyRequests(cache, Date.now())) return { result: { status: 'muitas_tentativas' } };

  var today = todayKey_();
  var exc = findException(readExceptionsSheet_(made.exceptions), cpf, nascimento, today);
  if (exc && !exc.periodo) exc = null;

  var period = readPeriod_(made.config);
  if (!exc && periodStatus(today, period.start, period.end) !== 'aberto')
    return { result: { status: 'fora_do_periodo', inicio: formatKey(period.start), fim: formatKey(period.end) } };
  return { exception: exc };
}

function check_(data) {
  var made = ensureSheets_();
  var g = gate_(made, data.cpf, data.nascimento);
  if (g.result) return g.result;
  var block = cpfBlock_(made, periodOf_(made, data.periodo), data.cpf);
  if (block) return block;
  return { status: 'ok' };
}

/**
 * Esse CPF pode mandar no período? Não, se já tem matrícula valendo ("ja_enviado") ou se uma
 * matrícula dele foi cancelada pela coordenação ("cancelado": só reativando no painel). Devolve
 * a resposta para o site, ou null se pode mandar.
 */
function cpfBlock_(made, periodo, cpf) {
  var here = activeSubmission_(made, periodo, cpf);
  if (here && !here.cancelado) return { status: 'ja_enviado', enviadoEm: here.enviadoEm };
  // Cancelada ainda na aba do ano (de antes da aba Cancelados) ou já na aba Cancelados.
  if (here || cancelledInPeriod_(made, periodo, cpf)) return { status: 'cancelado' };
  return null;
}

/**
 * Tem matrícula cancelada desse CPF no período na aba Cancelados (que não foi liberada pelo
 * painel)? Lê só as colunas de CPF, período e liberação.
 */
function cancelledInPeriod_(made, periodo, cpf) {
  var target = normCpf(cpf);
  var src = made.byName[CANCEL_NAME];
  if (src && src.getLastRow() >= 2) {
    var sh = headerOf_(src);
    var ic = sh.indexOf('CPF do aluno');
    var ip = sh.indexOf(CANCEL_PERIOD);
    var ir = sh.indexOf(RELEASE_COL);
    if (ic >= 0 && ip >= 0) {
      var n = src.getLastRow() - 1;
      var cpfs = src.getRange(2, ic + 1, n, 1).getValues();
      var pers = src.getRange(2, ip + 1, n, 1).getDisplayValues();
      var rels = ir >= 0 ? src.getRange(2, ir + 1, n, 1).getDisplayValues() : null;
      for (var i = 0; i < n; i++)
        if (
          normCpf(cpfs[i][0]) === target &&
          String(pers[i][0]).trim() === periodo &&
          !(rels && String(rels[i][0]).trim())
        )
          return true;
    }
  }
  return false;
}

/** Ano ou semestre da matrícula: o escolhido no painel manda; o do site só vale com a Config vazia. */
function periodOf_(made, raw) {
  var year = new Date().getFullYear();
  return currentPeriod_(made.config) || periodFor(raw, year) || made.periods[0] || String(year);
}

/**
 * Matrícula desse CPF na aba do período: { enviadoEm } se alguma ainda vale, { cancelado: true }
 * se só há canceladas (abas de antes da aba Cancelados), ou null. Lê o cabeçalho e a coluna do
 * CPF; Status e data só das linhas do mesmo CPF.
 */
function activeSubmission_(made, periodo, cpf) {
  var sheet = periodSheet_(made, periodo, false);
  if (!sheet) return null;
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return null;
  var header = sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), 1)).getValues()[0];
  var ic = header.indexOf('CPF do aluno');
  var is = header.indexOf('Status');
  var ie = header.indexOf('Enviado em');
  if (ic < 0) return null;
  var target = normCpf(cpf);
  var cpfs = sheet.getRange(2, ic + 1, lastRow - 1, 1).getValues();
  var cancelado = false;
  for (var i = cpfs.length - 1; i >= 0; i--) {
    if (normCpf(cpfs[i][0]) !== target) continue;
    var line = i + 2;
    if (is >= 0 && String(sheet.getRange(line, is + 1).getValue()).trim() === 'Cancelado') {
      cancelado = true;
      continue;
    }
    var at = ie >= 0 ? sheet.getRange(line, ie + 1).getValue() : '';
    return { enviadoEm: sentDate_(at) };
  }
  return cancelado ? { cancelado: true } : null;
}

/** Só a data ("12/01/2027") do "Enviado em", que pode estar como texto ou como data. */
function sentDate_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, TZ, 'dd/MM/yyyy');
  var m = /\d{2}\/\d{2}\/\d{4}/.exec(String(v || ''));
  return m ? m[0] : '';
}

/** Código do envio (o site manda um por clique em Enviar): repetição do mesmo envio, mesma resposta. */
function envioKey_(data) {
  var id = String(data.envio || '');
  return /^[A-Za-z0-9-]{8,64}$/.test(id) ? 'ENVIO:' + id : '';
}

/** Antes da fila: período, aba, travas (período e exceção) e lista de aprovados. */
function prepareSave_(made, data) {
  var periodo = periodOf_(made, data.periodo);
  var ia = data.columns.indexOf(YEAR_COLUMN);
  if (ia >= 0) data.row[ia] = periodo;
  var nascimento = columnValue(data, 'Data de nascimento');
  var g = gate_(made, data.cpf, nascimento);
  if (g.result) return { result: g.result };
  // CPF com matrícula valendo ou cancelada no período: não manda de novo (fala com a coordenação).
  var block = cpfBlock_(made, periodo, data.cpf);
  if (block) return { result: block };
  var lista = approvalCheck(
    readApprovedSheet_(made.approved),
    data.cpf,
    nascimento,
    columnValue(data, 'Modalidade'),
    columnValue(data, 'Curso'),
  );
  return { periodo: periodo, exception: g.exception, lista: lista, made: made };
}

/**
 * Grava a matrícula. Só a reserva da linha entra na fila (um contador nas propriedades do script,
 * sem tocar na planilha); a gravação em si acontece fora dela, cada aluno na sua linha, ao mesmo
 * tempo que os outros.
 */
function writeRow_(prep, data) {
  var sheet = periodSheet_(prep.made, prep.periodo, true);
  var header = ensureHeader_(sheet, data.columns, data.ids);
  var res = withLock_(function () {
    // O protocolo antes da linha: o contador de linhas é a base do protocolo (abas antigas).
    var n = nextProtocol_(sheet);
    return { line: reserveLine_(sheet), n: n };
  });
  var line = res.line;
  var protocolo = makeProtocol(prep.periodo, res.n);
  var enviadoEm = stamp_();
  var row = buildRow(header, data, protocolo, enviadoEm, prep.lista, data._distancia);
  sheet.getRange(line, 1, 1, row.length).setNumberFormat('@').setValues([row]);
  return { sheet: sheet, header: header, line: line, protocolo: protocolo, enviadoEm: enviadoEm };
}

/**
 * Próxima linha livre da aba (2 = primeira matrícula). Vale o maior entre o contador (linhas já
 * reservadas, mesmo que ainda não gravadas) e a última linha da planilha (alguém pode ter
 * acrescentado linhas à mão). Chamar dentro da fila.
 */
/**
 * Número do próximo protocolo da aba. Contador próprio (e não o número da linha): linhas
 * canceladas saem da aba, e o protocolo nunca pode repetir. Chamar dentro da fila.
 */
function nextProtocol_(sheet) {
  var key = 'PROTOCOLO:' + sheet.getName();
  var props = props_();
  var n = protocolBase_(sheet, props) + 1;
  props.setProperty(key, String(n));
  return n;
}

/** Último protocolo usado: o contador, ou (antes dele existir) as linhas já reservadas. */
function protocolBase_(sheet, props) {
  var saved = Number(props.getProperty('PROTOCOLO:' + sheet.getName())) || 0;
  var lines = Math.max(Number(props.getProperty('LINHA:' + sheet.getName())) || 0, sheet.getLastRow(), 1);
  return Math.max(saved, lines - 1);
}

function reserveLine_(sheet) {
  var key = 'LINHA:' + sheet.getName();
  var props = props_();
  var last = Math.max(Number(props.getProperty(key)) || 0, sheet.getLastRow(), 1);
  props.setProperty(key, String(last + 1));
  return last + 1;
}

/** Depois da fila: cancela envio simultâneo do mesmo CPF e marca a exceção como usada. */
function afterSave_(made, prep, data, saved) {
  // Dois envios do mesmo CPF ao mesmo tempo (passaram juntos pela conferência): vale o último.
  cancelPrevious_(saved.sheet, saved.header, data.cpf, saved.line, saved.protocolo);
  if (prep.exception) {
    // A exceção vale uma vez só.
    var excHeader = made.exceptions.getRange(1, 1, 1, Math.max(made.exceptions.getLastColumn(), 1)).getValues()[0];
    var usedCol = excHeader.indexOf('Usada em') + 1;
    if (usedCol > 0)
      made.exceptions.getRange(prep.exception.linha, usedCol).setNumberFormat('@').setValue(stamp_() + ' · ' + saved.protocolo);
  }
}

/** Cabeçalho com as colunas fixas e as novas do formulário; reescreve e formata se mudou. */
function ensureHeader_(sheet, columns, ids) {
  var lastCol = Math.max(sheet.getLastColumn(), 1);
  var current = sheet.getLastRow() > 0 ? sheet.getRange(1, 1, 1, lastCol).getValues()[0] : [];
  current = current.filter(function (c) {
    return c !== '';
  });
  var header = mergeHeader(current, columns || []);
  if (header.length !== current.length) {
    sheet.getRange(1, 1, 1, header.length).setValues([header]);
    styleHeader_(sheet, header.length);
  }
  if (Array.isArray(ids) && Array.isArray(columns) && ids.length === columns.length) {
    var byCol = {};
    columns.forEach(function (c, i) {
      if (typeof ids[i] === 'string' && ids[i]) byCol[c] = ids[i];
    });
    annotateHeader_(sheet, header, byCol);
  }
  return header;
}

/* ---------- Cabeçalho ligado às perguntas (nota em cada célula do cabeçalho) ---------- */

/**
 * Perguntas cuja coluna o sistema lê pelo nome: renomear o cabeçalho muda o texto no site, mas o
 * cabeçalho volta ao nome de antes.
 */
var FIXED_FIELD_IDS = [
  'aluno_cpf',
  'aluno_nascimento',
  'modalidade',
  'curso',
  'aluno_nome',
  'end_cep',
  'end_bairro',
  'end_uf',
  'end_cidade',
  'aluno_sexo',
  'aluno_cor',
  'renda',
  'em_tipo',
];
var SYSTEM_HEADER = FIXED_COLUMNS.concat(['Ano de ingresso']);

/** Nota do cabeçalho: explica o que acontece ao mudar e guarda a pergunta e o nome certo. */
function headerNote(id, col) {
  var tail = (id ? '\n[id=' + id + ']' : '') + '\n[coluna=' + col + ']';
  if (!id) return 'Coluna do sistema: se mudar o nome, ele volta sozinho.' + tail;
  if (id === 'consentimento' || id.indexOf(':') >= 0)
    return 'Coluna do formulário: mude pelo painel (aba Formulário).' + tail;
  if (FIXED_FIELD_IDS.indexOf(id) >= 0)
    return 'Mudar este nome muda o texto da pergunta no site; a coluna volta a este nome (o sistema lê por ele).' + tail;
  return 'Mudar este nome muda o texto da pergunta no site (e o painel registra quem mudou).' + tail;
}

function parseNote(note) {
  var c = /\[coluna=([^\]]*)\]/.exec(String(note || ''));
  if (!c) return null;
  var i = /\[id=([^\]]+)\]/.exec(String(note));
  return { id: i ? i[1] : '', col: c[1] };
}

/** Escreve as notas que faltam ou mudaram (uma leitura e, se preciso, uma escrita). */
function annotateHeader_(sheet, header, idByCol) {
  if (!header.length) return;
  var range = sheet.getRange(1, 1, 1, header.length);
  var notes = range.getNotes()[0];
  var changed = false;
  var out = header.map(function (col, i) {
    var old = String(notes[i] || '');
    var p = parseNote(old);
    var want = old;
    if (SYSTEM_HEADER.indexOf(col) >= 0) want = headerNote('', col);
    else if (idByCol[col]) want = headerNote(idByCol[col], col);
    else if (p && p.id && p.col === col) want = headerNote(p.id, col);
    if (want !== old) changed = true;
    return want;
  });
  if (changed) range.setNotes([out]);
}

/**
 * Alguém mudou o cabeçalho de uma aba de período. Pergunta do formulário: o texto dela no site
 * muda (versão nova na aba Formulário, com quem mudou). Coluna que o sistema lê: o site muda e o
 * nome volta. Coluna do sistema, cabeçalho apagado ou nome repetido: o nome volta.
 */
function onHeaderEdit_(e) {
  var sheet = e.range.getSheet();
  var c0 = e.range.getColumn();
  var nc = e.range.getNumColumns();
  var cells = sheet.getRange(1, c0, 1, nc);
  var values = cells.getValues()[0];
  var notes = cells.getNotes()[0];
  var lastCol = Math.max(sheet.getLastColumn(), c0 + nc - 1);
  var header = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
  var avisos = [];
  var mudancas = [];
  values.forEach(function (v, i) {
    var p = parseNote(notes[i]);
    if (!p) return;
    var novo = String(v == null ? '' : v).trim();
    if (novo === p.col) return;
    var cell = sheet.getRange(1, c0 + i);
    var volta = function (msg) {
      cell.setValue(p.col);
      avisos.push(msg);
    };
    if (!novo) return volta('“' + p.col + '” voltou: para tirar a pergunta, use o ✕ no painel (aba Formulário).');
    if (!p.id || p.id === 'consentimento' || p.id.indexOf(':') >= 0)
      return volta('“' + p.col + '” voltou: essa coluna se muda pelo painel.');
    var repetido = header.some(function (h, j) {
      return j !== c0 + i - 1 && h === novo;
    });
    if (repetido || SYSTEM_HEADER.indexOf(novo) >= 0) return volta('“' + p.col + '” voltou: já existe uma coluna “' + novo + '”.');
    mudancas.push({ id: p.id, de: p.col, para: novo });
    if (FIXED_FIELD_IDS.indexOf(p.id) >= 0) {
      cell.setValue(p.col);
      avisos.push('No site, a pergunta agora é “' + novo + '”. A coluna continua “' + p.col + '”: o sistema lê por ela.');
    } else cell.setNote(headerNote(p.id, novo));
  });
  if (mudancas.length) {
    var email = '';
    try {
      email = e.user && e.user.getEmail ? e.user.getEmail() : '';
    } catch (err) {
      email = '';
    }
    withLock_(function () {
      var made = ensureSheets_();
      publishFromSheet_(made, mudancas, email);
      // A mesma coluna nas abas dos outros anos acompanha.
      renameColumns_(
        made,
        mudancas
          .filter(function (m) {
            return FIXED_FIELD_IDS.indexOf(m.id) < 0;
          })
          .map(function (m) {
            return { de: m.de, para: m.para };
          }),
      );
    });
    avisos.push('O formulário do site foi atualizado.');
  }
  if (avisos.length) {
    try {
      sheet.getParent().toast(avisos.join(' '), 'Formulário', 8);
    } catch (err) {
      /* sem aviso na tela */
    }
  }
}

/** Versão nova do formulário com os textos mudados pelo cabeçalho da planilha. */
function publishFromSheet_(made, mudancas, email) {
  var sheet = made.formulario;
  if (sheet.getLastRow() === 0) setupForm_(sheet);
  var atual = readForm_(sheet);
  var ov = null;
  try {
    ov = atual && atual.dados ? JSON.parse(atual.dados) : null;
  } catch (err) {
    ov = null;
  }
  if (!ov || ov.v !== 1 || !ov.fields) ov = { v: 1, steps: [], fields: {} };
  mudancas.forEach(function (m) {
    var f = ov.fields[m.id] || {};
    f.label = m.para;
    ov.fields[m.id] = f;
  });
  var json = JSON.stringify(ov);
  if (json.length > MAX_FORM_JSON) return;
  var versao = atual ? atual.versao : 0;
  var resumo = mudancas
    .map(function (m) {
      return 'mudou pela planilha a pergunta “' + m.de + '” para “' + m.para + '”';
    })
    .join('; ');
  sheet
    .getRange(sheet.getLastRow() + 1, 1, 1, FORM_COLUMNS.length)
    .setNumberFormat('@')
    .setValues([[String(versao + 1), stamp_(), safeCell('Planilha' + (email ? ' (' + email + ')' : '')), safeCell(resumo), json]]);
}

function cancelPrevious_(sheet, header, cpf, newRow, protocolo) {
  var ic = header.indexOf('CPF do aluno');
  var is = header.indexOf('Status');
  var lastRow = sheet.getLastRow();
  if (lastRow < 2 || ic < 0) return;
  // Lê só a coluna do CPF (e a do Status das linhas do mesmo CPF), não a planilha inteira.
  var cpfs = sheet.getRange(2, ic + 1, lastRow - 1, 1).getValues();
  var moved = 0;
  cpfs.forEach(function (r, i) {
    var line = i + 2;
    if (line === newRow || normCpf(r[0]) !== normCpf(cpf)) return;
    if (is >= 0 && String(sheet.getRange(line, is + 1).getValue()).trim() === 'Cancelado') return;
    moved++;
    setCells_(sheet, header, line, {
      Status: 'Cancelado',
      'Observação': 'Substituída por ' + protocolo,
      'Alterado por': 'Sistema (novo envio)',
      'Alterado em': stamp_(),
    });
  });
  if (moved) moveCancelledOut_(ensureSheets_(), sheet);
}

/* ---------- Aba Cancelados ---------- */

/** A aba Cancelados, criada (com o cabeçalho) na primeira vez. */
function cancelSheet_(made) {
  var sh = made.byName[CANCEL_NAME];
  if (!sh) {
    sh = made.ss.insertSheet(CANCEL_NAME);
    made.byName[CANCEL_NAME] = sh;
  }
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, 1).setValues([[CANCEL_PERIOD]]);
    styleHeader_(sh, 1);
  }
  return sh;
}

function headerOf_(sheet) {
  return sheet.getLastRow() > 0 ? sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), 1)).getValues()[0] : [];
}

/** Acrescenta ao cabeçalho as colunas que faltam; devolve o cabeçalho novo. */
function widenHeader_(sheet, header, names) {
  var add = names.filter(function (n) {
    return n !== '' && header.indexOf(n) < 0;
  });
  if (!add.length) return header;
  var out = header.concat(add);
  sheet.getRange(1, header.length + 1, 1, add.length).setValues([add]);
  styleHeader_(sheet, out.length);
  return out;
}

/** Linha (valores) arrumada na ordem de outro cabeçalho, pelo nome das colunas. */
function remap_(fromHeader, row, toHeader) {
  return toHeader.map(function (name) {
    var i = fromHeader.indexOf(name);
    return i >= 0 ? row[i] : '';
  });
}

/**
 * Move para a aba Cancelados todas as linhas "Cancelado" da aba do período (de baixo para cima,
 * para os números das linhas não mudarem no meio). Na fila: mexe nas linhas da aba.
 */
function moveCancelledOut_(made, sheet) {
  return withLock_(function () {
    var lastRow = sheet.getLastRow();
    if (lastRow < 2) return 0;
    var header = headerOf_(sheet);
    var is = header.indexOf('Status');
    if (is < 0) return 0;
    var values = sheet.getRange(2, 1, lastRow - 1, header.length).getValues();
    var lines = [];
    values.forEach(function (r, i) {
      if (String(r[is]).trim() === 'Cancelado') lines.push(i);
    });
    if (!lines.length) return 0;
    var props = props_();
    // Fixa o contador de protocolo antes de apagar linhas (sem ele, o número viria da linha).
    props.setProperty('PROTOCOLO:' + sheet.getName(), String(protocolBase_(sheet, props)));
    var dest = cancelSheet_(made);
    var dh = widenHeader_(dest, headerOf_(dest), header);
    var rows = lines.map(function (i) {
      var withPeriod = [sheet.getName()].concat(values[i]);
      return remap_([CANCEL_PERIOD].concat(header), withPeriod, dh);
    });
    dest
      .getRange(dest.getLastRow() + 1, 1, rows.length, dh.length)
      .setNumberFormat('@')
      .setValues(rows.map(function (r) {
        return r.map(function (v) {
          return v instanceof Date ? Utilities.formatDate(v, TZ, 'dd/MM/yyyy') : v;
        });
      }));
    for (var k = lines.length - 1; k >= 0; k--) sheet.deleteRow(lines[k] + 2);
    // A próxima matrícula entra logo depois da última linha, sem buraco.
    var key = 'LINHA:' + sheet.getName();
    props.setProperty(key, String(Math.max(1, (Number(props.getProperty(key)) || lastRow) - lines.length)));
    return lines.length;
  });
}

/**
 * Volta uma matrícula da aba Cancelados para o fim da aba do período (mesmo protocolo), com os
 * valores novos de status. Devolve false se não achou.
 */
function moveBackFromCancelled_(made, periodo, protocolo, values) {
  var dest = periodSheet_(made, periodo, false);
  var src = made.byName[CANCEL_NAME];
  if (!dest || !src || src.getLastRow() < 2) return false;
  return withLock_(function () {
    var sh = headerOf_(src);
    var ip = sh.indexOf('Protocolo');
    var iper = sh.indexOf(CANCEL_PERIOD);
    var rows = src.getRange(2, 1, src.getLastRow() - 1, sh.length).getDisplayValues();
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i][ip]).trim() !== String(protocolo) || String(rows[i][iper]).trim() !== periodo) continue;
      var names = sh.filter(function (n) {
        return n !== CANCEL_PERIOD;
      });
      var dh = widenHeader_(dest, headerOf_(dest), names);
      var row = remap_(sh, rows[i], dh);
      Object.keys(values).forEach(function (k) {
        var c = dh.indexOf(k);
        if (c >= 0) row[c] = safeCell(values[k]);
      });
      var line = reserveLine_(dest);
      dest.getRange(line, 1, 1, row.length).setNumberFormat('@').setValues([row]);
      src.deleteRow(i + 2);
      return true;
    }
    return false;
  });
}

/** Matrículas canceladas de um período, na ordem do cabeçalho da aba do período (para o painel). */
function cancelledRows_(made, periodo, header) {
  var src = made.byName[CANCEL_NAME];
  if (!src || src.getLastRow() < 2) return [];
  var sh = headerOf_(src);
  var iper = sh.indexOf(CANCEL_PERIOD);
  return src
    .getRange(2, 1, src.getLastRow() - 1, sh.length)
    .getDisplayValues()
    .filter(function (r) {
      return String(r[iper]).trim() === periodo;
    })
    .map(function (r) {
      return remap_(sh, r, header);
    });
}

/** Uma vez só: leva para a aba Cancelados as matrículas que já estavam canceladas nas abas dos anos. */
function migrateCancelled_(made) {
  var props = props_();
  if (props.getProperty('CANCELADOS_V1')) return;
  made.periods.forEach(function (p) {
    moveCancelledOut_(made, made.byName[p]);
  });
  props.setProperty('CANCELADOS_V1', stamp_());
}

function setCells_(sheet, header, line, values) {
  Object.keys(values).forEach(function (k) {
    var c = header.indexOf(k);
    if (c >= 0) sheet.getRange(line, c + 1).setNumberFormat('@').setValue(safeCell(values[k]));
  });
}

/* ---------- Painel (/admin) ---------- */

function props_() {
  return PropertiesService.getScriptProperties();
}

/** Segredo que assina as sessões; criado na primeira vez. */
function secret_() {
  var p = props_();
  var s = p.getProperty('ADMIN_SECRET');
  if (!s) {
    s = Utilities.getUuid() + Utilities.getUuid();
    p.setProperty('ADMIN_SECRET', s);
  }
  return s;
}

function toHex_(bytes) {
  return bytes
    .map(function (b) {
      return ('0' + (b & 0xff).toString(16)).slice(-2);
    })
    .join('');
}

function hmacHex_(msg, secret) {
  return toHex_(Utilities.computeHmacSha256Signature(msg, secret));
}

function digestHex_(s) {
  return toHex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8));
}

function admin_(data) {
  if (data.action === 'login') return withLock_(function () {
    return login_(data);
  });
  var session = verifyToken(data.sessao, secret_(), hmacHex_, Date.now());
  if (!session) return { status: 'sessao_expirada' };
  var made = ensureSheets_();
  var user = findUser_(made.users, session.login);
  if (session.login !== 'admin' && (!user || !user.ativo)) return { status: 'sessao_expirada' };
  if (!canDo(session.papel, data.action)) return { status: 'sem_permissao' };
  session.nome = session.login === 'admin' ? 'Direção' : user.nome;

  if (data.action === 'painel') return painel_(made, session, data.periodo);
  // Só leitura: não entram na fila.
  if (data.action === 'formulario') return formInfo_(made);
  if (data.action === 'formulario_versao') return formVersion_(made, data);
  return withLock_(function () {
    var r = runAction_(made, session, data);
    // O painel já volta atualizado: o site não precisa de uma segunda viagem para recarregar.
    if (r && r.status === 'ok') r.painel = painel_(made, session, data.periodo);
    return r;
  });
}

function runAction_(made, session, data) {
  switch (data.action) {
    case 'status':
      return setStatus_(made, session, data);
    case 'liberar_cpf':
      return releaseCpf_(made, session, data);
    case 'diploma_aluno':
      return setDiplomaStudent_(made, session, data);
    case 'diploma_config':
      return setDiplomaConfig_(made, data);
    case 'periodo':
      return setPeriod_(made, data);
    case 'ano_matricula':
      return setEnrollmentPeriod_(made, data);
    case 'formulario_publicar':
      return publishForm_(made, session, data);
    case 'comprovante':
      return setNextSteps_(made, data);
    case 'aprovados_add':
      return addApproved_(made, data);
    case 'aprovados_remover':
      return removeApproved_(made, data);
    case 'excecao_add':
      return addException_(made, session, data);
    case 'excecao_remover':
      return removeException_(made, data);
    case 'usuario_add':
      return addUser_(made, data);
    case 'usuario_senha':
      return setPassword_(made, data);
    case 'usuario_ativo':
      return setActive_(made, data);
  }
  return { status: 'erro', message: 'Ação desconhecida.' };
}

function login_(data) {
  var login = String(data.login || '').trim().toLowerCase();
  var senha = String(data.senha || '');
  var cache = CacheService.getScriptCache();
  var failKey = 'login:' + login;
  if (Number(cache.get(failKey) || 0) >= MAX_LOGIN_FAILS) return { status: 'muitas_tentativas' };

  var made = ensureSheets_();
  var ok = null;
  var master = props_().getProperty('ADMIN_SENHA');
  if (login === 'admin' && master && sameText(senha, master)) ok = { login: 'admin', papel: 'direcao', nome: 'Direção' };
  else {
    var u = findUser_(made.users, login);
    if (u && u.ativo && sameText(hashPassword(senha, u.salt, digestHex_), u.hash)) ok = u;
  }
  if (!ok) {
    bump(cache, failKey, 900);
    return { status: 'login_invalido' };
  }
  var exp = Date.now() + SESSION_HOURS * 3600 * 1000;
  return { status: 'ok', sessao: signToken(ok.login, ok.papel, exp, secret_(), hmacHex_), nome: ok.nome, papel: ok.papel, exp: exp };
}

/** Tudo o que o painel mostra, de uma vez (textos como aparecem na planilha). */
function painel_(made, session, pedido) {
  migrateCancelled_(made);
  // O período pedido pelo painel; sem pedido (ou se não existe), o mais novo.
  var periodo = made.byName[pedido] && isPeriod(pedido) ? pedido : made.periods[0] || '';
  var sheet = periodo ? made.byName[periodo] : null;
  var lastRow = sheet ? sheet.getLastRow() : 0;
  var lastCol = sheet ? Math.max(sheet.getLastColumn(), 1) : 1;
  var values = lastRow > 0 ? sheet.getRange(1, 1, lastRow, lastCol).getDisplayValues() : [[]];
  var period = readPeriod_(made.config);
  var out = {
    status: 'ok',
    usuario: { nome: session.nome, papel: session.papel },
    hoje: formatKey(todayKey_()),
    periodo_aba: periodo,
    periodos: made.periods,
    comparativo: summaryRows_(made),
    // Coordenadas dos bairros já buscados (aba Locais), para o mapa do painel.
    locais: locaisList_(made),
    cabecalho: values[0],
    // As canceladas ficam na aba Cancelados; o painel mostra as do período junto (histórico).
    linhas: values.slice(1).concat(periodo && values[0].length > 1 ? cancelledRows_(made, periodo, values[0]) : []),
    periodo: { inicio: formatKey(period.start), fim: formatKey(period.end) },
    periodo_matricula: currentPeriod_(made.config),
    // O formulário editado no painel (diploma, ficha e comprovante seguem as mesmas perguntas).
    formulario: (function () {
      var f = readForm_(made.formulario);
      return f ? { versao: f.versao, dados: f.dados } : null;
    })(),
    proximos: readNextSteps_(made.config),
    diploma: readDiplomaConfig_(made.diploma),
    // Canceladas liberadas para mandar de novo (botão "Liberar novo envio" da ficha).
    liberados: periodo ? releasedProtocols_(made, periodo) : [],
  };
  if (session.papel === 'direcao') {
    out.aprovados = readApprovedSheet_(made.approved).map(function (a, i) {
      return { cpf: a.cpf, nasc: formatKey(a.nasc), modalidade: a.modalidade, curso: a.curso, nome: a.nome };
    });
    out.excecoes = readExceptionsSheet_(made.exceptions).map(function (e) {
      return {
        linha: e.linha,
        cpf: e.cpf,
        nasc: formatKey(e.nasc),
        nome: e.nome,
        periodo: e.periodo,
        validade: formatKey(e.validade),
        criadaPor: e.criadaPor,
        criadaEm: e.criadaEm,
        usadaEm: e.usadaEm,
      };
    });
    out.usuarios = readUsers_(made.users).map(function (u) {
      return { nome: u.nome, login: u.login, papel: u.papel, ativo: u.ativo };
    });
  }
  return out;
}

function setStatus_(made, session, data) {
  var err = statusError(data.status, data.observacao);
  if (err) return { status: 'erro', message: err };
  var periodo = isPeriod(data.periodo) && made.byName[data.periodo] ? data.periodo : made.periods[0];
  var sheet = periodo ? made.byName[periodo] : null;
  if (!sheet) return { status: 'erro', message: 'Matrícula não encontrada.' };
  var values = {
    Status: data.status,
    'Observação': String(data.observacao || '').trim(),
    'Alterado por': session.nome,
    'Alterado em': stamp_(),
  };
  var header = ensureHeader_(sheet, []);
  var ip = header.indexOf('Protocolo');
  var lastRow = sheet.getLastRow();
  var protocols = lastRow >= 2 ? sheet.getRange(2, ip + 1, lastRow - 1, 1).getDisplayValues() : [];
  for (var i = 0; i < protocols.length; i++) {
    if (String(protocols[i][0]).trim() !== String(data.protocolo)) continue;
    setCells_(sheet, header, i + 2, values);
    // Cancelada: sai da aba do ano e vai para a aba Cancelados.
    if (data.status === 'Cancelado') moveCancelledOut_(made, sheet);
    writeSummary_(made);
    return { status: 'ok' };
  }
  // Não está na aba do ano: está na aba Cancelados.
  if (data.status === 'Cancelado') return { status: 'erro', message: 'Matrícula não encontrada.' };
  var cpf = cancelledCpf_(made, periodo, data.protocolo);
  if (cpf === null) return { status: 'erro', message: 'Matrícula não encontrada.' };
  // Reativar: não pode haver outra matrícula ativa com o mesmo CPF.
  if (findActiveCpf_(sheet, cpf)) return { status: 'erro', message: 'Esse CPF já tem outra matrícula ativa.' };
  if (!moveBackFromCancelled_(made, periodo, data.protocolo, values))
    return { status: 'erro', message: 'Matrícula não encontrada.' };
  writeSummary_(made);
  return { status: 'ok' };
}

/**
 * Botão "Liberar novo envio" (ficha de uma matrícula cancelada): o CPF volta a poder mandar o
 * formulário no período, e a cancelada continua na aba Cancelados como histórico.
 */
function releaseCpf_(made, session, data) {
  var periodo = isPeriod(data.periodo) && made.byName[data.periodo] ? data.periodo : made.periods[0];
  var src = made.byName[CANCEL_NAME];
  if (!src || src.getLastRow() < 2) return { status: 'erro', message: 'Matrícula cancelada não encontrada.' };
  var sh = widenHeader_(src, headerOf_(src), [RELEASE_COL]);
  var rows = src.getRange(2, 1, src.getLastRow() - 1, sh.length).getDisplayValues();
  for (var i = 0; i < rows.length; i++) {
    if (
      String(rows[i][sh.indexOf('Protocolo')]).trim() !== String(data.protocolo) ||
      String(rows[i][sh.indexOf(CANCEL_PERIOD)]).trim() !== periodo
    )
      continue;
    src
      .getRange(i + 2, sh.indexOf(RELEASE_COL) + 1)
      .setNumberFormat('@')
      .setValue(safeCell(stamp_() + ' · ' + session.nome));
    return { status: 'ok' };
  }
  return { status: 'erro', message: 'Matrícula cancelada não encontrada.' };
}

/** Protocolos das canceladas do período que já foram liberadas para mandar de novo. */
function releasedProtocols_(made, periodo) {
  var src = made.byName[CANCEL_NAME];
  if (!src || src.getLastRow() < 2) return [];
  var sh = headerOf_(src);
  var ir = sh.indexOf(RELEASE_COL);
  if (ir < 0) return [];
  return src
    .getRange(2, 1, src.getLastRow() - 1, sh.length)
    .getDisplayValues()
    .filter(function (r) {
      return String(r[sh.indexOf(CANCEL_PERIOD)]).trim() === periodo && String(r[ir]).trim();
    })
    .map(function (r) {
      return String(r[sh.indexOf('Protocolo')]).trim();
    });
}

/** CPF de uma matrícula da aba Cancelados (ou null se não está lá). */
function cancelledCpf_(made, periodo, protocolo) {
  var src = made.byName[CANCEL_NAME];
  if (!src || src.getLastRow() < 2) return null;
  var sh = headerOf_(src);
  var rows = src.getRange(2, 1, src.getLastRow() - 1, sh.length).getDisplayValues();
  for (var i = 0; i < rows.length; i++)
    if (
      String(rows[i][sh.indexOf('Protocolo')]).trim() === String(protocolo) &&
      String(rows[i][sh.indexOf(CANCEL_PERIOD)]).trim() === periodo
    )
      return rows[i][sh.indexOf('CPF do aluno')];
  return null;
}

/** SISTEC, registro, folha, livro, conclusão e frequências de uma matrícula (ficha no painel). */
function setDiplomaStudent_(made, session, data) {
  var sheet = isPeriod(data.periodo) ? made.byName[data.periodo] : made.byName[made.periods[0]];
  if (!sheet) return { status: 'erro', message: 'Matrícula não encontrada.' };
  var header = ensureHeader_(sheet, []);
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return { status: 'erro', message: 'Matrícula não encontrada.' };
  var n = lastRow - 1;
  var protocols = sheet.getRange(2, header.indexOf('Protocolo') + 1, n, 1).getDisplayValues();
  var regs = sheet.getRange(2, header.indexOf('Registro escolar') + 1, n, 1).getDisplayValues();
  var line = -1;
  var others = [];
  for (var i = 0; i < n; i++) {
    if (String(protocols[i][0]).trim() === String(data.protocolo)) line = i + 2;
    else if (String(regs[i][0]).trim()) others.push(String(Number(onlyDigits(regs[i][0]))));
  }
  if (line < 0) return { status: 'erro', message: 'Matrícula não encontrada.' };
  var err = diplomaError(data, others);
  if (err) return { status: 'erro', message: err };
  setCells_(sheet, header, line, {
    'Código SISTEC': String(data.sistec || '').trim(),
    'Registro escolar': String(data.registro || '').trim(),
    Folha: String(data.folha || '').trim(),
    Livro: String(data.livro || '').trim(),
    'Data de conclusão': String(data.conclusao || '').trim(),
    'Semestres e frequências': String(data.modulos || '').trim(),
    'Alterado por': session.nome,
    'Alterado em': stamp_(),
  });
  return { status: 'ok' };
}

/** Configuração do diploma (JSON numa célula da aba Diploma). */
function readDiplomaConfig_(sheet) {
  if (sheet.getLastRow() < 2) return null;
  var raw = String(sheet.getRange(2, 1).getValue() || '');
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch (err) {
    return null;
  }
}

function setDiplomaConfig_(made, data) {
  if (!data.config || typeof data.config !== 'object') return { status: 'erro', message: 'Configuração vazia.' };
  var raw = JSON.stringify(data.config);
  if (raw.length > MAX_DIPLOMA_JSON) return { status: 'erro', message: 'Configuração grande demais.' };
  setupDiploma_(made.diploma);
  made.diploma.getRange(2, 1).setNumberFormat('@').setValue(raw);
  return { status: 'ok' };
}

function setPeriod_(made, data) {
  var start = data.inicio ? dateKey(data.inicio) : '';
  var end = data.fim ? dateKey(data.fim) : '';
  if ((data.inicio && !start) || (data.fim && !end)) return { status: 'erro', message: 'Data inválida.' };
  if (start && end && end < start) return { status: 'erro', message: 'O fim é antes do início.' };
  if (made.config.getLastRow() === 0) setupConfig_(made.config);
  var rows = made.config.getRange(1, 1, made.config.getLastRow(), 1).getValues();
  rows.forEach(function (r, i) {
    var label = normText(r[0]);
    if (label === 'inicio da matricula') made.config.getRange(i + 1, 2).setValue(formatKey(start));
    if (label === 'fim da matricula') made.config.getRange(i + 1, 2).setValue(formatKey(end));
  });
  return { status: 'ok' };
}

/** Acrescenta aprovados. CPF que já está na lista tem a linha atualizada. */
function addApproved_(made, data) {
  var checked = checkApprovedLines(data.linhas);
  var sheet = made.approved;
  if (sheet.getLastRow() === 0) setupApproved_(sheet);
  var width = Math.max(sheet.getLastColumn(), APPROVED_COLUMNS.length);
  var header = sheet.getRange(1, 1, 1, width).getValues()[0].map(normText);
  var col = function (n) {
    return header.indexOf(normText(n));
  };
  var lastRow = sheet.getLastRow();
  var existing = lastRow >= 2 ? sheet.getRange(2, col('CPF') + 1, lastRow - 1, 1).getDisplayValues().map(function (r) {
    return normCpf(r[0]);
  }) : [];
  var added = 0;
  var updated = 0;
  checked.ok.forEach(function (a) {
    var row = new Array(width).fill('');
    row[col('CPF')] = a.cpf;
    row[col('Data de nascimento')] = a.nasc;
    if (col('Nome') >= 0) row[col('Nome')] = safeCell(a.nome);
    if (col('Modalidade') >= 0) row[col('Modalidade')] = safeCell(a.modalidade);
    if (col('Curso') >= 0) row[col('Curso')] = safeCell(a.curso);
    var at = existing.indexOf(a.cpf);
    if (at >= 0) {
      sheet.getRange(at + 2, 1, 1, width).setNumberFormat('@').setValues([row]);
      updated++;
    } else {
      sheet.getRange(sheet.getLastRow() + 1, 1, 1, width).setNumberFormat('@').setValues([row]);
      existing.push(a.cpf);
      added++;
    }
  });
  return { status: 'ok', adicionados: added, atualizados: updated, recusadas: checked.bad };
}

function removeApproved_(made, data) {
  var sheet = made.approved;
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return { status: 'ok', removidos: 0 };
  var header = sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), 1)).getValues()[0].map(normText);
  var ic = header.indexOf('cpf');
  var cpfs = sheet.getRange(2, ic + 1, lastRow - 1, 1).getDisplayValues();
  var removed = 0;
  for (var i = cpfs.length - 1; i >= 0; i--) {
    if (normCpf(cpfs[i][0]) === normCpf(data.cpf)) {
      sheet.deleteRow(i + 2);
      removed++;
    }
  }
  return { status: 'ok', removidos: removed };
}

function addException_(made, session, data) {
  var cpf = normCpf(data.cpf);
  var nasc = dateKey(data.nascimento);
  var validade = dateKey(data.validade);
  if (!isValidCpf(cpf)) return { status: 'erro', message: 'CPF inválido.' };
  if (!nasc) return { status: 'erro', message: 'Data de nascimento inválida.' };
  if (!validade || validade < todayKey_()) return { status: 'erro', message: 'O prazo tem que ser hoje ou depois.' };
  var sheet = made.exceptions;
  // Escreve pelo nome da coluna: planilhas antigas ainda têm "Fora da lista" e "Reenvio".
  var header = sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), 1)).getValues()[0];
  var values = {
    CPF: cpf,
    'Data de nascimento': formatKey(nasc),
    Nome: safeCell(String(data.nome || '').trim().slice(0, 120)),
    'Fora do período': YES,
    'Válida até': formatKey(validade),
    'Criada por': session.nome,
    'Criada em': stamp_(),
  };
  var row = header.map(function (h) {
    return values[h] != null ? values[h] : '';
  });
  sheet.getRange(sheet.getLastRow() + 1, 1, 1, row.length).setNumberFormat('@').setValues([row]);
  return { status: 'ok' };
}

function removeException_(made, data) {
  var sheet = made.exceptions;
  var line = Number(data.linha);
  if (!(line >= 2 && line <= sheet.getLastRow())) return { status: 'erro', message: 'Exceção não encontrada.' };
  // Confere o CPF para não apagar outra linha se a planilha mudou desde que o painel carregou.
  if (normCpf(sheet.getRange(line, 1).getDisplayValue()) !== normCpf(data.cpf))
    return { status: 'erro', message: 'A lista mudou. Recarregue o painel.' };
  sheet.deleteRow(line);
  return { status: 'ok' };
}

function readUsers_(sheet) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  var values = sheet.getRange(1, 1, lastRow, USER_COLUMNS.length).getDisplayValues();
  return values.slice(1).map(function (r, i) {
    return {
      linha: i + 2,
      nome: r[0],
      login: String(r[1]).trim().toLowerCase(),
      papel: r[2],
      salt: r[3],
      hash: r[4],
      ativo: normText(r[5]) === 'sim',
    };
  });
}

function findUser_(sheet, login) {
  var users = readUsers_(sheet);
  for (var i = 0; i < users.length; i++) if (users[i].login === login) return users[i];
  return null;
}

function addUser_(made, data) {
  var login = String(data.login || '').trim().toLowerCase();
  var nome = String(data.nome || '').trim().slice(0, 80);
  if (!nome) return { status: 'erro', message: 'Escreva o nome.' };
  if (!validLogin(login) || login === 'admin') return { status: 'erro', message: 'Login inválido: use letras minúsculas, números e ponto (3 a 30).' };
  if (ROLES.indexOf(data.papel) < 0) return { status: 'erro', message: 'Papel inválido.' };
  if (String(data.senha || '').length < 8) return { status: 'erro', message: 'A senha precisa de pelo menos 8 caracteres.' };
  if (findUser_(made.users, login)) return { status: 'erro', message: 'Esse login já existe.' };
  var salt = Utilities.getUuid();
  var row = [safeCell(nome), login, data.papel, salt, hashPassword(String(data.senha), salt, digestHex_), YES, stamp_()];
  made.users.getRange(made.users.getLastRow() + 1, 1, 1, row.length).setNumberFormat('@').setValues([row]);
  return { status: 'ok' };
}

function setPassword_(made, data) {
  var u = findUser_(made.users, String(data.login || '').toLowerCase());
  if (!u) return { status: 'erro', message: 'Usuário não encontrado.' };
  if (String(data.senha || '').length < 8) return { status: 'erro', message: 'A senha precisa de pelo menos 8 caracteres.' };
  var salt = Utilities.getUuid();
  made.users.getRange(u.linha, 4, 1, 2).setValues([[salt, hashPassword(String(data.senha), salt, digestHex_)]]);
  return { status: 'ok' };
}

function setActive_(made, data) {
  var u = findUser_(made.users, String(data.login || '').toLowerCase());
  if (!u) return { status: 'erro', message: 'Usuário não encontrado.' };
  made.users.getRange(u.linha, 6).setValue(data.ativo ? YES : 'Não');
  return { status: 'ok' };
}

/** O CPF já tem matrícula que não foi cancelada? */
function findActiveCpf_(sheet, cpf) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return false;
  var header = sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), 1)).getValues()[0];
  var ic = header.indexOf('CPF do aluno');
  var is = header.indexOf('Status');
  if (ic < 0) return false;
  // Lê só as duas colunas que importam, não as 100 e tantas da matrícula.
  var n = lastRow - 1;
  var cpfs = sheet.getRange(2, ic + 1, n, 1).getValues();
  var statuses = is >= 0 ? sheet.getRange(2, is + 1, n, 1).getValues() : null;
  var active = [];
  for (var i = 0; i < n; i++) if (!statuses || String(statuses[i][0]).trim() !== 'Cancelado') active.push(cpfs[i][0]);
  return findCpfRow(active, cpf) >= 0;
}

/** Data de uma célula (texto ou data de verdade da planilha) como chave "aaaammdd". */
function cellDateKey_(v) {
  if (Object.prototype.toString.call(v) === '[object Date]' && !isNaN(v.getTime()))
    return Utilities.formatDate(v, TZ, 'yyyyMMdd');
  return dateKey(v);
}

function readApprovedSheet_(sheet) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  var values = sheet.getRange(1, 1, lastRow, Math.max(sheet.getLastColumn(), 1)).getValues();
  return readApproved(values[0], values.slice(1), cellDateKey_);
}

/** Início e fim da matrícula na aba Config (linhas "Início da matrícula" e "Fim da matrícula"). */
var NEXT_STEPS_LABEL = 'Próximos passos (comprovante)';
var MAX_NEXT_STEPS = 1500;

/** Texto dos próximos passos do comprovante (aba Config). */
function readNextSteps_(sheet) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 1) return '';
  var rows = sheet.getRange(1, 1, lastRow, 2).getDisplayValues();
  for (var i = 0; i < rows.length; i++)
    if (normText(rows[i][0]) === normText(NEXT_STEPS_LABEL)) return String(rows[i][1] || '');
  return '';
}

function setNextSteps_(made, data) {
  var texto = String(data.texto || '').trim();
  if (texto.length > MAX_NEXT_STEPS) return { status: 'erro', message: 'Texto longo demais.' };
  var sheet = made.config;
  if (sheet.getLastRow() === 0) setupConfig_(sheet);
  var rows = sheet.getRange(1, 1, sheet.getLastRow(), 1).getValues();
  var line = -1;
  for (var i = 0; i < rows.length; i++) if (normText(rows[i][0]) === normText(NEXT_STEPS_LABEL)) line = i + 1;
  if (line < 0) {
    line = sheet.getLastRow() + 1;
    sheet.getRange(line, 1).setValue(NEXT_STEPS_LABEL);
  }
  sheet.getRange(line, 2).setNumberFormat('@').setWrap(true).setValue(safeCell(texto));
  return { status: 'ok' };
}

/* ---------- Ano ou semestre da matrícula (aba Config, trocado pelo painel) ---------- */

var PERIOD_LABEL = 'Ano/semestre da matrícula';
var YEAR_COLUMN = 'Ano de ingresso';

/** Valor de uma linha da aba Config (coluna A = nome, B = valor), ou ''. */
function configValue_(sheet, label) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 1) return '';
  var rows = sheet.getRange(1, 1, lastRow, 2).getDisplayValues();
  for (var i = 0; i < rows.length; i++) if (normText(rows[i][0]) === normText(label)) return String(rows[i][1] || '').trim();
  return '';
}

/** Grava (ou cria) uma linha da aba Config. */
function setConfigValue_(sheet, label, value) {
  var lastRow = sheet.getLastRow();
  var rows = lastRow > 0 ? sheet.getRange(1, 1, lastRow, 1).getValues() : [];
  var line = -1;
  for (var i = 0; i < rows.length; i++) if (normText(rows[i][0]) === normText(label)) line = i + 1;
  if (line < 0) {
    line = lastRow + 1;
    sheet.getRange(line, 1).setValue(label);
  }
  sheet.getRange(line, 2).setNumberFormat('@').setValue(value);
}

/**
 * Ano ("2027") ou semestre ("2027.1") em que as matrículas entram: o da aba Config; se estiver em
 * branco, o da propriedade PERIODO; senão, ''.
 */
function currentPeriod_(config) {
  var year = new Date().getFullYear();
  return periodFor(configValue_(config, PERIOD_LABEL), year) || periodFor(props_().getProperty('PERIODO'), year);
}

/** Resposta do "ping": o período atual, lido só da aba Config. */
function ping_() {
  try {
    var ss = spreadsheet_();
    var config = ss.getSheetByName(CONFIG_NAME);
    var periodo = config ? currentPeriod_(config) : periodFor(props_().getProperty('PERIODO'), new Date().getFullYear());
    var out = { status: 'ok' };
    if (periodo) out.periodo = periodo;
    // Período de inscrição: o site já abre mostrando se está fechado (sem esperar o CPF).
    if (config) {
      var per = readPeriod_(config);
      out.matricula = { status: periodStatus(todayKey_(), per.start, per.end), inicio: formatKey(per.start), fim: formatKey(per.end) };
    }
    // O formulário editado no painel (só a última versão).
    var form = ss.getSheetByName(FORM_NAME);
    var atual = form ? readForm_(form) : null;
    if (atual) out.formulario = { versao: atual.versao, dados: atual.dados };
    return out;
  } catch (err) {
    return { status: 'ok' };
  }
}

/* ---------- Formulário editado no painel (aba escondida "Formulário") ---------- */

/** A última versão publicada, ou null (vale o formulário de fábrica). */
function readForm_(sheet) {
  var last = sheet.getLastRow();
  if (last < 2) return null;
  var r = sheet.getRange(last, 1, 1, FORM_COLUMNS.length).getValues()[0];
  return { versao: Number(r[0]) || 0, em: String(r[1]), por: String(r[2]), resumo: String(r[3]), dados: String(r[4] || '') };
}

/** Versões da mais nova para a mais antiga, sem o formulário em si. */
function formHistory_(sheet) {
  var last = sheet.getLastRow();
  if (last < 2) return [];
  var start = Math.max(2, last - 59);
  return sheet
    .getRange(start, 1, last - start + 1, 4)
    .getDisplayValues()
    .map(function (r) {
      return { versao: Number(r[0]) || 0, em: r[1], por: r[2], resumo: r[3] };
    })
    .reverse();
}

function formInfo_(made) {
  if (made.formulario.getLastRow() === 0) setupForm_(made.formulario);
  var atual = readForm_(made.formulario);
  return {
    status: 'ok',
    versao: atual ? atual.versao : 0,
    dados: atual ? atual.dados : '',
    historico: formHistory_(made.formulario),
  };
}

function formVersion_(made, data) {
  var n = Number(data.versao);
  var last = made.formulario.getLastRow();
  for (var line = last; line >= 2; line--) {
    var r = made.formulario.getRange(line, 1, 1, FORM_COLUMNS.length).getValues()[0];
    if (Number(r[0]) === n) return { status: 'ok', versao: n, dados: String(r[4] || '') };
  }
  return { status: 'erro', message: 'Versão não encontrada.' };
}

/** Texto do formulário vindo do painel, conferido (JSON da edição, versão 1). */
function checkFormJson(raw) {
  var s = String(raw == null ? '' : raw);
  if (!s) return { error: 'Formulário vazio.' };
  if (s.length > MAX_FORM_JSON) return { error: 'O formulário ficou grande demais para a planilha.' };
  try {
    var o = JSON.parse(s);
    if (!o || o.v !== 1 || !Array.isArray(o.steps) || !o.fields || typeof o.fields !== 'object')
      return { error: 'Formulário inválido.' };
  } catch (err) {
    return { error: 'Formulário inválido.' };
  }
  return { json: s };
}

/**
 * Publica uma versão nova. Se alguém publicou depois que o editor abriu (`base` diferente da
 * última), devolve "conflito" com quem foi, a não ser com `forcar`. Renomeia as colunas cujo
 * texto mudou, em todas as abas de período.
 */
function publishForm_(made, session, data) {
  var ok = checkFormJson(data.dados);
  if (ok.error) return { status: 'erro', message: ok.error };
  var sheet = made.formulario;
  if (sheet.getLastRow() === 0) setupForm_(sheet);
  var atual = readForm_(sheet);
  var versao = atual ? atual.versao : 0;
  if (Number(data.base || 0) !== versao && !data.forcar)
    return { status: 'conflito', versao: versao, por: atual ? atual.por : '', em: atual ? atual.em : '' };
  var por = session.nome + (session.login && session.login !== session.nome ? ' (' + session.login + ')' : '');
  var resumo = String(data.resumo || '').trim().slice(0, 1000) || 'Publicou o formulário.';
  var line = sheet.getLastRow() + 1;
  sheet
    .getRange(line, 1, 1, FORM_COLUMNS.length)
    .setNumberFormat('@')
    .setValues([[String(versao + 1), stamp_(), safeCell(por), safeCell(resumo), ok.json]]);
  renameColumns_(made, data.renomear);
  // Liga cada cabeçalho à pergunta dele (para mudar o nome na planilha mudar o site).
  if (Array.isArray(data.colunas)) {
    var byCol = {};
    data.colunas.forEach(function (c) {
      if (Array.isArray(c) && typeof c[0] === 'string' && typeof c[1] === 'string') byCol[c[1]] = c[0];
    });
    made.periods.forEach(function (name) {
      var sh = made.byName[name];
      var lastCol = sh.getLastColumn();
      if (sh.getLastRow() < 1 || lastCol < 1) return;
      annotateHeader_(sh, sh.getRange(1, 1, 1, lastCol).getValues()[0].map(String), byCol);
    });
  }
  return { status: 'ok', versao: versao + 1 };
}

/** Troca o nome das colunas no cabeçalho das abas de período (quando o texto da pergunta mudou). */
function renameColumns_(made, list) {
  if (!Array.isArray(list) || !list.length) return 0;
  var n = 0;
  made.periods.forEach(function (name) {
    var sheet = made.byName[name];
    var lastCol = sheet.getLastColumn();
    if (sheet.getLastRow() < 1 || lastCol < 1) return;
    var header = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(String);
    list.forEach(function (r) {
      if (!r || typeof r.de !== 'string' || typeof r.para !== 'string' || !r.para.trim()) return;
      if (FIXED_COLUMNS.indexOf(r.de) >= 0 || FIXED_COLUMNS.indexOf(r.para) >= 0) return;
      var i = header.indexOf(r.de);
      if (i < 0 || header.indexOf(r.para) >= 0) return;
      header[i] = r.para;
      var cell = sheet.getRange(1, i + 1);
      cell.setValue(safeCell(r.para));
      var p = parseNote(cell.getNote());
      if (p && p.id) cell.setNote(headerNote(p.id, r.para));
      n++;
    });
  });
  return n;
}

/** Painel: troca o ano ou semestre da matrícula e já cria a aba dele, vazia e formatada. */
function setEnrollmentPeriod_(made, data) {
  var periodo = periodFor(data.ano, new Date().getFullYear());
  if (!periodo)
    return {
      status: 'erro',
      message: isPeriod(String(data.ano || '').trim())
        ? 'Escolha um ano entre o passado e daqui a dois anos.'
        : 'Use o ano (2028) ou o ano e o semestre (2028.1).',
    };
  if (made.config.getLastRow() === 0) setupConfig_(made.config);
  setConfigValue_(made.config, PERIOD_LABEL, periodo);
  var sheet = periodSheet_(made, periodo, true);
  if (sheet.getLastRow() === 0) {
    var header = mergeHeader([], []);
    sheet.getRange(1, 1, 1, header.length).setValues([header]);
    styleHeader_(sheet, header.length);
  }
  return { status: 'ok', periodo: periodo };
}

function readPeriod_(sheet) {
  var lastRow = sheet.getLastRow();
  var out = { start: '', end: '' };
  if (lastRow < 1) return out;
  sheet
    .getRange(1, 1, lastRow, 2)
    .getValues()
    .forEach(function (r) {
      var label = normText(r[0]);
      if (label === 'inicio da matricula') out.start = cellDateKey_(r[1]);
      if (label === 'fim da matricula') out.end = cellDateKey_(r[1]);
    });
  return out;
}

/** A planilha: a do SHEET_ID (script aberto pelo script.new) ou aquela onde o script foi colado. */
/* Cada execução do Apps Script roda o arquivo do zero: estas variáveis valem só para um pedido. */
var ss_ = null;
var made_ = null;

/** Nome da planilha que o setup cria: pelo PERIODO ("2027.1" → Subsequente; "2027" → Integrado). */
function sheetNameFor(periodo) {
  var p = String(periodo == null ? '' : periodo).trim();
  if (!isPeriod(p)) return 'Matrícula ETE Chico Science';
  return p + ' Matrícula ' + (p.indexOf('.') > 0 ? 'Subsequente' : 'Integrado') + ' ETE Chico Science';
}

/**
 * Script criado direto (script.new), sem planilha: o setup cria uma no seu Google Planilhas e
 * guarda o endereço dela em SHEET_ID. Devolve a planilha criada, ou null se já havia uma.
 */
function createSheetIfNeeded_() {
  var props = props_();
  if (extractSheetId(props.getProperty('SHEET_ID'))) return null;
  var active = null;
  try {
    active = SpreadsheetApp.getActiveSpreadsheet();
  } catch (err) {
    active = null;
  }
  if (active) return null;
  var ss = SpreadsheetApp.create(sheetNameFor(props.getProperty('PERIODO')));
  props.setProperty('SHEET_ID', ss.getId());
  ss_ = ss;
  made_ = null;
  return ss;
}

function spreadsheet_() {
  if (ss_) return ss_;
  var id = extractSheetId(PropertiesService.getScriptProperties().getProperty('SHEET_ID'));
  if (id) ss_ = SpreadsheetApp.openById(id);
  else {
    ss_ = SpreadsheetApp.getActiveSpreadsheet();
    if (!ss_)
      throw new Error(
        'Planilha não encontrada. Rode a função setup uma vez: ela cria a planilha sozinha.',
      );
  }
  return ss_;
}

/** As abas do projeto, buscadas numa chamada só (cada getSheetByName é uma ida ao Google). */
function ensureSheets_() {
  if (made_) return made_;
  var ss = spreadsheet_();
  var byName = {};
  ss.getSheets().forEach(function (sh) {
    byName[sh.getName()] = sh;
  });
  var get = function (name, index) {
    if (!byName[name]) byName[name] = index === undefined ? ss.insertSheet(name) : ss.insertSheet(name, index);
    return byName[name];
  };
  migrateLegacy_(ss, byName);
  var summary = get(SUMMARY_NAME);
  var approved = get(APPROVED_NAME);
  var config = get(CONFIG_NAME);
  var exceptions = get(EXCEPTIONS_NAME);
  var users = get(USERS_NAME);
  var diploma = get(DIPLOMA_NAME);
  var locais = get(LOCAIS_NAME);
  var formulario = get(FORM_NAME);
  if (users.getLastRow() === 0) users.getRange(1, 1, 1, USER_COLUMNS.length).setValues([USER_COLUMNS]);
  if (exceptions.getLastRow() === 0) exceptions.getRange(1, 1, 1, EXCEPTION_COLUMNS.length).setValues([EXCEPTION_COLUMNS]);
  made_ = {
    ss: ss,
    byName: byName,
    periods: sortPeriods(Object.keys(byName)),
    summary: summary,
    approved: approved,
    config: config,
    exceptions: exceptions,
    users: users,
    diploma: diploma,
    locais: locais,
    formulario: formulario,
  };
  return made_;
}

/** A aba de um período; com `create`, cria (na frente das outras) se ainda não existe. */
function periodSheet_(made, periodo, create) {
  if (made.byName[periodo]) return made.byName[periodo];
  if (!create) return null;
  var sheet = made.ss.insertSheet(periodo, 0);
  made.byName[periodo] = sheet;
  made.periods = sortPeriods(Object.keys(made.byName));
  return sheet;
}

/**
 * A aba "Matrículas" de antes vira a aba do ano dela: o "Ano de ingresso" da 1ª matrícula, ou o
 * ano do envio, ou o ano de agora. Vazia, é apagada.
 */
function migrateLegacy_(ss, byName) {
  var legacy = byName[LEGACY_NAME];
  if (!legacy) return;
  delete byName[LEGACY_NAME];
  if (legacy.getLastRow() < 2) {
    if (legacy.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(legacy);
    else byName[LEGACY_NAME] = legacy;
    return;
  }
  var width = Math.max(legacy.getLastColumn(), 1);
  var top = legacy.getRange(1, 1, 2, width).getDisplayValues();
  var ano = String(top[1][top[0].indexOf('Ano de ingresso')] || '').trim();
  var enviado = /(\d{4})/.exec(String(top[1][top[0].indexOf('Enviado em')] || ''));
  var name = isPeriod(ano) ? ano : enviado ? enviado[1] : String(new Date().getFullYear());
  if (byName[name]) {
    byName[LEGACY_NAME] = legacy;
    return;
  }
  legacy.setName(name);
  byName[name] = legacy;
}

/** Linhas de todas as abas de período: [período, modalidade, curso, matrículas, pendentes]. */
function summaryRows_(made) {
  var wanted = ['Modalidade', 'Curso', 'Status'];
  var out = [];
  made.periods.forEach(function (periodo) {
    var sheet = made.byName[periodo];
    var lastRow = sheet.getLastRow();
    if (lastRow < 2) return;
    var head = sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), 1)).getValues()[0];
    var n = lastRow - 1;
    var cols = wanted.map(function (name) {
      var i = head.indexOf(name);
      return i >= 0 ? sheet.getRange(2, i + 1, n, 1).getValues() : null;
    });
    var rows = [];
    for (var r = 0; r < n; r++)
      rows.push(
        cols.map(function (c) {
          return c ? c[r][0] : '';
        }),
      );
    countByCourse(wanted, rows).forEach(function (t) {
      out.push([periodo].concat(t));
    });
  });
  return out;
}

/* ---------- Distância da escola ---------- */

/** Locais já buscados (aba escondida "Locais"), lidos uma vez por pedido. */
function locais_(made) {
  if (made.locaisMap) return made.locaisMap;
  var map = {};
  var sheet = made.locais;
  var lastRow = sheet.getLastRow();
  if (lastRow >= 2)
    sheet
      .getRange(2, 1, lastRow - 1, 3)
      .getValues()
      .forEach(function (r) {
        var lat = String(r[1]).replace(',', '.');
        var lng = String(r[2]).replace(',', '.');
        map[String(r[0])] = lat === '' ? null : { lat: Number(lat), lng: Number(lng) };
      });
  made.locaisMap = map;
  return map;
}

/**
 * Coordenadas de um lugar: do cache ou do serviço de mapas do Google (que grava no cache, até o
 * "não encontrado", para não buscar de novo). Erro do serviço (ex.: limite do dia) não grava.
 */
function placeCoords_(made, key, query) {
  var map = locais_(made);
  if (key in map) return map[key];
  if (typeof Maps === 'undefined') return null;
  var found = null;
  var where = 'Não encontrado';
  try {
    var r = Maps.newGeocoder().setRegion('br').setLanguage('pt-BR').geocode(query);
    if (r && r.status === 'OK' && r.results && r.results.length) {
      var loc = r.results[0].geometry.location;
      found = { lat: Number(loc.lat), lng: Number(loc.lng) };
      where = String(r.results[0].formatted_address || '');
    } else if (!r || r.status !== 'ZERO_RESULTS') return null;
  } catch (err) {
    return null;
  }
  map[key] = found;
  var sheet = made.locais;
  if (sheet.getLastRow() === 0) sheet.getRange(1, 1, 1, LOCAIS_COLUMNS.length).setValues([LOCAIS_COLUMNS]);
  sheet
    .getRange(sheet.getLastRow() + 1, 1, 1, 4)
    .setNumberFormat('@')
    .setValues([[key, found ? String(found.lat) : '', found ? String(found.lng) : '', where]]);
  return found;
}

/** Locais achados como { chave: [lat, lng] } (a escola na chave "escola"). */
function locaisList_(made) {
  var map = locais_(made);
  var out = {};
  Object.keys(map).forEach(function (k) {
    if (map[k]) out[k] = [map[k].lat, map[k].lng];
  });
  return out;
}

/** Distância (texto "12,3") da escola até o bairro do aluno; sem bairro achado, até a cidade. */
function distanceFor_(made, bairro, cidade, uf) {
  if (!String(cidade || '').trim()) return '';
  var escola = placeCoords_(made, 'escola', props_().getProperty('ESCOLA_ENDERECO') || ESCOLA_ENDERECO);
  if (!escola) return '';
  var lugar = String(bairro || '').trim()
    ? placeCoords_(made, placeKey(bairro, cidade, uf), bairro + ', ' + cidade + ' - ' + uf + ', Brasil')
    : null;
  if (!lugar) lugar = placeCoords_(made, placeKey('', cidade, uf), cidade + ' - ' + uf + ', Brasil');
  return lugar ? formatKm(distanceKm(escola, lugar)) : '';
}

function distanceForData_(made, data) {
  try {
    return distanceFor_(
      made,
      columnValue(data, 'Bairro'),
      columnValue(data, 'Cidade (Endereço)'),
      columnValue(data, 'Estado (Endereço)'),
    );
  } catch (err) {
    return '';
  }
}

/** Preenche as distâncias que faltam em todas as abas de período. Devolve quantas ainda faltam. */
function fillDistances_(made, budgetMs) {
  var until = Date.now() + budgetMs;
  var faltam = 0;
  made.periods.forEach(function (periodo) {
    var sheet = made.byName[periodo];
    if (sheet.getLastRow() < 2) return;
    var header = ensureHeader_(sheet, []);
    var n = sheet.getLastRow() - 1;
    var col = function (name) {
      var i = header.indexOf(name);
      return i >= 0 ? sheet.getRange(2, i + 1, n, 1).getDisplayValues() : null;
    };
    var bairros = col('Bairro');
    var cidades = col('Cidade (Endereço)');
    var ufs = col('Estado (Endereço)');
    var dist = col(DIST_COLUMN);
    var id = header.indexOf(DIST_COLUMN);
    if (!cidades) return;
    for (var i = 0; i < n; i++) {
      if (String(dist[i][0]).trim() || !String(cidades[i][0]).trim()) continue;
      if (Date.now() > until) {
        faltam++;
        continue;
      }
      var km = distanceFor_(made, bairros ? bairros[i][0] : '', cidades[i][0], ufs ? ufs[i][0] : 'PE');
      if (km) sheet.getRange(i + 2, id + 1).setNumberFormat('@').setValue(km);
      else faltam++;
    }
  });
  return faltam;
}

/** Aba "Aprovados": cabeçalho e colunas como texto (CPF não perde o zero do começo). */
function setupApproved_(sheet) {
  if (sheet.getLastRow() === 0) sheet.getRange(1, 1, 1, APPROVED_COLUMNS.length).setValues([APPROVED_COLUMNS]);
  var width = Math.max(sheet.getLastColumn(), APPROVED_COLUMNS.length);
  sheet.getRange(1, 1, sheet.getMaxRows(), width).setNumberFormat('@');
  sheet.getRange(1, 1, 1, width).setBackground(BLUE).setFontColor(CREAM).setFontWeight('bold');
  sheet.setFrozenRows(1);
  sheet.setColumnWidths(1, width, 160);
  sheet.setColumnWidth(3, 260);
  sheet
    .getRange(1, 1)
    .setNote(
      'Cole aqui os aprovados (opcional). Só CPF e Data de nascimento (dd/mm/aaaa) são obrigatórios. ' +
        'A lista não bloqueia ninguém: cada matrícula ganha "Sim", "Não" ou "Sim, curso diferente" na coluna "Lista de aprovados".',
    );
}

function readExceptionsSheet_(sheet) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  var values = sheet.getRange(1, 1, lastRow, Math.max(sheet.getLastColumn(), 1)).getValues();
  return readExceptions(values[0], values.slice(1), cellDateKey_);
}

/** Aba "Exceções": criada pelo painel; dá para ver e apagar linhas na planilha também. */
function setupExceptions_(sheet) {
  if (sheet.getLastRow() === 0) sheet.getRange(1, 1, 1, EXCEPTION_COLUMNS.length).setValues([EXCEPTION_COLUMNS]);
  sheet.getRange(1, 1, sheet.getMaxRows(), EXCEPTION_COLUMNS.length).setNumberFormat('@');
  sheet.getRange(1, 1, 1, EXCEPTION_COLUMNS.length).setBackground(BLUE).setFontColor(CREAM).setFontWeight('bold');
  sheet.setFrozenRows(1);
  sheet.setColumnWidths(1, EXCEPTION_COLUMNS.length, 130);
}

/** Aba "Usuários": escondida e protegida. As senhas ficam embaralhadas (não dá para ler). */
function setupUsers_(sheet) {
  if (sheet.getLastRow() === 0) sheet.getRange(1, 1, 1, USER_COLUMNS.length).setValues([USER_COLUMNS]);
  sheet.getRange(1, 1, sheet.getMaxRows(), USER_COLUMNS.length).setNumberFormat('@');
  sheet.getRange(1, 1, 1, USER_COLUMNS.length).setBackground(BLUE).setFontColor(CREAM).setFontWeight('bold');
  sheet.setFrozenRows(1);
  sheet.hideSheet();
  var protection = sheet.getProtections(SpreadsheetApp.ProtectionType.SHEET)[0] || sheet.protect();
  protection.setDescription('Usuários do painel: mexa pelo painel /admin.');
  protection.removeEditors(protection.getEditors());
  if (protection.canDomainEdit()) protection.setDomainEdit(false);
}

/** Aba "Locais": bairros já buscados para a distância. Escondida; pode apagar linhas erradas. */
function setupForm_(sheet) {
  if (sheet.getLastRow() === 0) sheet.getRange(1, 1, 1, FORM_COLUMNS.length).setValues([FORM_COLUMNS]);
  sheet.getRange(1, 1, 1, FORM_COLUMNS.length).setBackground(BLUE).setFontColor(CREAM).setFontWeight('bold');
  sheet.setFrozenRows(1);
  sheet.hideSheet();
}

function setupLocais_(sheet) {
  if (sheet.getLastRow() === 0) sheet.getRange(1, 1, 1, LOCAIS_COLUMNS.length).setValues([LOCAIS_COLUMNS]);
  sheet.getRange(1, 1, 1, LOCAIS_COLUMNS.length).setBackground(BLUE).setFontColor(CREAM).setFontWeight('bold');
  sheet.setFrozenRows(1);
  sheet.hideSheet();
}

/** Aba "Diploma": a configuração do diploma, salva pelo painel (não edite à mão). */
function setupDiploma_(sheet) {
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1).setValue('Configuração do diploma: edite pelo painel /admin, aba Diploma.');
    sheet.getRange(1, 1).setBackground(BLUE).setFontColor(CREAM).setFontWeight('bold');
    sheet.setColumnWidth(1, 600);
  }
}

/** Aba "Config": período da matrícula. Em branco, não limita. */
function setupConfig_(sheet) {
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 4, 2).setValues([
      ['Configuração', 'Valor'],
      ['Início da matrícula', ''],
      ['Fim da matrícula', ''],
      ['Como usar', 'Datas no formato dd/mm/aaaa. Em branco, o formulário fica aberto.'],
    ]);
  }
  if (!configValue_(sheet, PERIOD_LABEL)) {
    var inicial = periodFor(props_().getProperty('PERIODO'), new Date().getFullYear());
    var temLinha = sheet
      .getRange(1, 1, sheet.getLastRow(), 1)
      .getValues()
      .some(function (r) {
        return normText(r[0]) === normText(PERIOD_LABEL);
      });
    if (inicial || !temLinha) setConfigValue_(sheet, PERIOD_LABEL, inicial);
  }
  sheet.getRange('B2:B3').setNumberFormat('@');
  sheet.getRange('A1:B1').setBackground(BLUE).setFontColor(CREAM).setFontWeight('bold');
  sheet.getRange('A4:B4').setFontColor('#666666').setWrap(true);
  sheet.setColumnWidth(1, 180);
  sheet.setColumnWidth(2, 260);
  sheet.setFrozenRows(1);
}

/** Gatilho que refaz o resumo quando alguém muda a planilha (ex.: Status para "Pendente"). */
function installSummaryTrigger_(ss) {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'atualizarResumo') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('atualizarResumo').forSpreadsheet(ss).onEdit().create();
  // O envio não refaz o resumo (deixaria a fila lenta): ele se atualiza a cada 5 minutos.
  ScriptApp.newTrigger('atualizarResumo').timeBased().everyMinutes(5).create();
}

/**
 * Reescreve os números da aba de resumo: uma linha por período, modalidade e curso, e o total do
 * período mais novo. Lê só as colunas Modalidade, Curso e Status e não mexe na formatação, que o
 * `setup` aplica uma vez (styleSummary_).
 */
function writeSummary_(made) {
  var summary = made.summary;
  var table = summaryRows_(made);
  var latest = made.periods[0] || '';
  var total = 0;
  var pending = 0;
  table.forEach(function (t) {
    if (t[0] !== latest) return;
    total += t[3];
    pending += t[4];
  });

  summary.clearContents();
  summary.getRange('A1:E1').setValues([['Ano/semestre', 'Modalidade', 'Curso', 'Matrículas', 'Pendentes']]);
  if (table.length) summary.getRange(2, 1, table.length, 5).setValues(table);
  else summary.getRange('A2').setValue('Sem matrículas ainda');
  summary.getRange('G1:H2').setValues([
    ['Total ' + latest, 'Pendentes ' + latest],
    [total, pending],
  ]);
}

/** Formatação da aba de resumo (uma vez, no setup). */
function styleSummary_(summary) {
  summary.getRange('A1:H1').setBackground(BLUE).setFontColor(CREAM).setFontWeight('bold');
  summary.getRange('F1').setBackground(null);
  summary.getRange('G2:H2').setFontSize(18).setFontWeight('bold').setFontColor(PINK);
  summary.setColumnWidth(1, 120);
  summary.setColumnWidth(2, 140);
  summary.setColumnWidth(3, 200);
  summary.setColumnWidth(4, 110);
  summary.setColumnWidth(5, 110);
  summary.setColumnWidth(6, 24);
  summary.setColumnWidth(7, 140);
  summary.setColumnWidth(8, 140);
  summary.setFrozenRows(1);
}

/** Apaga a aba vazia que vem na planilha nova ("Página1" / "Sheet1"), se ela estiver vazia. */
function removeEmptyDefaultSheet_(ss) {
  ss.getSheets().forEach(function (sh) {
    var name = sh.getName();
    if (/^(Página|Sheet|Planilha)\s?1$/.test(name) && sh.getLastRow() === 0)
      ss.deleteSheet(sh);
  });
}

function styleHeader_(sheet, width) {
  var header = sheet.getRange(1, 1, 1, width);
  header
    .setBackground(BLUE)
    .setFontColor(CREAM)
    .setFontWeight('bold')
    .setWrap(true)
    .setVerticalAlignment('middle');
  sheet.setFrozenRows(1);
  // Só o cabeçalho fica fixo: no celular, colunas congeladas escondem as do lado.
  sheet.setFrozenColumns(0);
  sheet.setRowHeight(1, 48);
  sheet.setColumnWidths(1, width, 180);
  sheet.setColumnWidth(1, 130);
  sheet.setColumnWidth(2, 130);
  sheet.setColumnWidth(3, 120);
  sheet.setColumnWidth(4, 130);
  sheet.getRange(1, 1, sheet.getMaxRows(), width).setNumberFormat('@').setFontColor(INK);
  header.setFontColor(CREAM);

  // Linhas alternadas creme e filtro em todas as colunas.
  sheet.getBandings().forEach(function (b) {
    b.remove();
  });
  sheet
    .getRange(1, 1, sheet.getMaxRows(), width)
    .applyRowBanding()
    .setHeaderRowColor(BLUE)
    .setFirstRowColor('#ffffff')
    .setSecondRowColor(CREAM_DARK);

  // Status: lista para escolher e cor (amarelo pendente, cinza cancelado).
  // Lista de aprovados: amarelo quando não está na lista ou o curso é outro.
  var head = sheet.getRange(1, 1, 1, width).getValues()[0];
  var rules = [];
  var is = head.indexOf('Status');
  if (is >= 0) {
    var col = sheet.getRange(2, is + 1, sheet.getMaxRows() - 1, 1);
    col.setDataValidation(SpreadsheetApp.newDataValidation().requireValueInList(STATUS, true).build());
    rules.push(SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Pendente').setBackground(YELLOW).setRanges([col]).build());
    rules.push(SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Cancelado').setBackground(GRAY).setRanges([col]).build());
  }
  var il = head.indexOf(LIST_COLUMN);
  if (il >= 0) {
    var lcol = sheet.getRange(2, il + 1, sheet.getMaxRows() - 1, 1);
    rules.push(SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Não').setBackground(YELLOW).setRanges([lcol]).build());
    rules.push(SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo('Sim, curso diferente').setBackground(YELLOW).setRanges([lcol]).build());
  }
  sheet.setConditionalFormatRules(rules);

  var filter = sheet.getFilter();
  if (filter) filter.remove();
  sheet.getRange(1, 1, Math.max(sheet.getLastRow(), 2), width).createFilter();
}

/* Exporta as funções puras para os testes (no Google, `module` não existe). */
if (typeof module !== 'undefined') {
  module.exports = {
    isValidCpf: isValidCpf,
    checkFormJson: checkFormJson,
    sheetNameFor: sheetNameFor,
    headerNote: headerNote,
    parseNote: parseNote,
    validatePayload: validatePayload,
    safeCell: safeCell,
    mergeHeader: mergeHeader,
    buildRow: buildRow,
    findCpfRow: findCpfRow,
    makeProtocol: makeProtocol,
    extractSheetId: extractSheetId,
    countByCourse: countByCourse,
    normText: normText,
    normCpf: normCpf,
    dateKey: dateKey,
    formatKey: formatKey,
    periodStatus: periodStatus,
    readApproved: readApproved,
    findApproved: findApproved,
    columnValue: columnValue,
    courseMatches: courseMatches,
    approvalCheck: approvalCheck,
    tooManyRequests: tooManyRequests,
    readExceptions: readExceptions,
    findException: findException,
    validLogin: validLogin,
    hashPassword: hashPassword,
    sameText: sameText,
    signToken: signToken,
    verifyToken: verifyToken,
    canDo: canDo,
    statusError: statusError,
    diplomaError: diplomaError,
    checkApprovedLines: checkApprovedLines,
    isPeriod: isPeriod,
    periodFor: periodFor,
    sortPeriods: sortPeriods,
    placeKey: placeKey,
    distanceKm: distanceKm,
    formatKm: formatKm,
    STATUS: STATUS,
    FIXED_COLUMNS: FIXED_COLUMNS,
  };
}
