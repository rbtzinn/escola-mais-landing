import { describe, expect, it } from 'vitest';
import { loadScript, type Env } from './fakeSheets';

const CPF = '529.982.247-25';
const FIXED = [
  'Enviado em',
  'Protocolo',
  'Status',
  'Observação',
  'Alterado por',
  'Alterado em',
  'CPF do aluno',
];
const EXTRA = Array.from({ length: 100 }, (_, i) => `Pergunta ${i + 1}`);
const HEADER = [
  ...FIXED,
  'Modalidade',
  'Curso',
  'Seu nome completo',
  'Data de nascimento',
  ...EXTRA,
];

/** Matrículas já existentes (muitas colunas, como a planilha de verdade). */
function existing(n: number) {
  const status = ['Matriculado', 'Pendente', 'Cancelado'];
  return [
    HEADER,
    ...Array.from({ length: n }, (_, i) => {
      const cpf = `1${String(i).padStart(10, '0')}`;
      return [
        `20/11/2026 10:00`,
        `MAT-2026-${String(i + 1).padStart(4, '0')}`,
        status[i % 3],
        '',
        '',
        '',
        cpf,
        'Integrado',
        'Farmácia',
        `Aluno ${i}`,
        '01/01/2010',
        ...EXTRA.map(() => 'x'),
      ];
    }),
  ];
}

const APROVADOS = [
  ['CPF', 'Data de nascimento', 'Nome', 'Modalidade', 'Curso'],
  ['52998224725', '15/03/2010', 'Ana Souza', '', ''],
];

const envelope = (extra: object = {}) => ({
  token: 't',
  cpf: CPF,
  columns: ['Modalidade', 'Curso', 'Seu nome completo', 'Data de nascimento'],
  row: ['Integrado', 'Farmácia', 'Ana Souza', '15/03/2010'],
  ...extra,
});

const login = (env: Env, user = 'admin', senha = 'senha-forte-1') =>
  env.doPost({ action: 'login', login: user, senha }).sessao as string;

describe('Apps Script de ponta a ponta (planilha falsa)', () => {
  it('ping só acorda o script: não lê planilha nem entra na fila', () => {
    const env = loadScript({ matriculas: existing(30) });
    // Config vazia: período sem datas, aberto.
    expect(env.doPost({ action: 'ping' })).toEqual({
      status: 'ok',
      matricula: { status: 'aberto', inicio: '', fim: '' },
    });
    expect(env.stats).toEqual({ locks: 0, getSheets: 0 });
    expect(env.ss.sheets.every((sh) => sh.stats.calls === 0)).toBe(true);
  });

  it('conferência do CPF não entra na fila e lê só as colunas que precisa', () => {
    const env = loadScript({ matriculas: existing(30), aprovados: APROVADOS });
    env.setup(); // a aba "Matrículas" vira "2026" uma vez só
    for (const sh of env.ss.sheets) sh.stats.cellsRead = 0;
    env.stats.getSheets = 0;
    const r = env.doPost({ action: 'check', token: 't', cpf: CPF, nascimento: '15/03/2010' });
    expect(r).toMatchObject({ status: 'ok' });
    expect(env.stats.locks).toBe(0);
    expect(env.stats.getSheets).toBe(1); // as abas vêm numa chamada só
    // Cabeçalho (1 linha) + 2 colunas × 30 alunos, e não as 111 colunas × 31 linhas.
    expect(env.sheet('2026').stats.cellsRead).toBeLessThan(HEADER.length + 2 * 30 + 1);
  });

  it('conferência deixa passar quem não está na lista; token errado é recusado', () => {
    const env = loadScript({ matriculas: existing(3), aprovados: APROVADOS });
    expect(env.doPost({ action: 'check', token: 't', cpf: CPF, nascimento: '16/03/2010' })).toEqual(
      { status: 'ok' },
    );
    expect(
      env.doPost({ action: 'check', token: 'errado', cpf: CPF, nascimento: '15/03/2010' }),
    ).toMatchObject({ status: 'erro' });
  });

  it('envio entra na fila, grava como Matriculado; o resumo se atualiza no gatilho de 5 minutos', () => {
    const env = loadScript({ matriculas: existing(3), aprovados: APROVADOS });
    const r = env.doPost(envelope());
    expect(r).toMatchObject({ status: 'ok', protocolo: 'MAT-2026-0004' });
    expect(env.stats.locks).toBe(1);
    // O envio não refaz o resumo (deixaria a fila lenta com muitos alunos ao mesmo tempo).
    expect(env.sheet('Resumo por curso').stats.clearContents).toBe(0);
    env.timer();
    const sheet = env.sheet('2026');
    expect(sheet.grid[4].slice(0, 7)).toMatchObject({
      1: 'MAT-2026-0004',
      2: 'Matriculado',
      6: '52998224725',
    });
    const resumo = env.sheet('Resumo por curso');
    expect(resumo.stats.clear).toBe(0);
    expect(resumo.stats.clearContents).toBeGreaterThan(0);
    // 3 já existentes: Matriculado, Pendente, Cancelado; mais a nova (Matriculado) = 3 ativas, 1 pendente.
    expect(resumo.grid[1].slice(0, 5)).toEqual(['2026', 'Integrado', 'Farmácia', 3, 1]);
    expect(resumo.grid[0].slice(6)).toEqual(['Total 2026', 'Pendentes 2026']);
    expect(resumo.grid[1].slice(6)).toEqual([3, 1]);
    const head = sheet.grid[0] as string[];
    expect(sheet.grid[4][head.indexOf('Lista de aprovados')]).toBe('Sim');
  });

  it('fora da lista também matricula, marcado como "Não"; sem lista fica "Sem lista"', () => {
    const env = loadScript({ matriculas: existing(3), aprovados: APROVADOS });
    const outro = '111.444.777-35';
    expect(env.doPost(envelope({ cpf: outro }))).toMatchObject({ status: 'ok' });
    const sheet = env.sheet('2026');
    const head = sheet.grid[0] as string[];
    expect(sheet.grid[4][head.indexOf('Lista de aprovados')]).toBe('Não');
    const vazio = loadScript({ matriculas: existing(3) });
    vazio.doPost(envelope());
    const s2 = vazio.sheet('2026');
    expect(s2.grid[4][(s2.grid[0] as string[]).indexOf('Lista de aprovados')]).toBe('Sem lista');
  });

  it('CPF que já tem matrícula: a conferência e o envio avisam; cancelada, fica bloqueada', () => {
    const env = loadScript({ matriculas: existing(3), aprovados: APROVADOS });
    expect(env.doPost(envelope())).toMatchObject({ protocolo: 'MAT-2026-0004' });
    const sheet = env.sheet('2026');
    const dia = String(sheet.grid[4][0]).slice(0, 10);
    const aviso = { status: 'ja_enviado', enviadoEm: dia };
    expect(env.doPost({ action: 'check', token: 't', cpf: CPF, nascimento: '01/01/2001' })).toEqual(
      aviso,
    );
    expect(env.doPost(envelope())).toEqual(aviso);
    expect(sheet.grid.length).toBe(5); // nada gravado
    // Cancelada (aba antiga, ainda na aba do ano): continua bloqueada, com outro aviso.
    sheet.grid[4][2] = 'Cancelado';
    expect(env.doPost({ action: 'check', token: 't', cpf: CPF, nascimento: '15/03/2010' })).toEqual(
      { status: 'cancelado' },
    );
    expect(env.doPost(envelope())).toEqual({ status: 'cancelado' });
    expect(sheet.grid.length).toBe(5);
  });

  it('CPF cancelado pelo painel fica bloqueado até a coordenação liberar novo envio', () => {
    const env = loadScript({ matriculas: existing(2), aprovados: APROVADOS });
    const sessao = login(env);
    expect(env.doPost(envelope())).toMatchObject({ protocolo: 'MAT-2026-0003' });
    const cancelar = env.doPost({
      action: 'status',
      sessao,
      protocolo: 'MAT-2026-0003',
      status: 'Cancelado',
      observacao: 'Desclassificado',
    }) as { status: string };
    expect(cancelar.status).toBe('ok');
    const check = () => env.doPost({ action: 'check', token: 't', cpf: CPF, nascimento: '15/03/2010' });
    expect(check()).toEqual({ status: 'cancelado' });
    expect(env.doPost(envelope())).toEqual({ status: 'cancelado' });
    expect(
      env.doPost({ action: 'liberar_cpf', sessao, protocolo: 'MAT-0000' }),
    ).toMatchObject({ status: 'erro', message: 'Matrícula cancelada não encontrada.' });

    expect(env.doPost({ action: 'liberar_cpf', sessao, protocolo: 'MAT-2026-0003' })).toMatchObject({
      status: 'ok',
    });
    const painel = env.doPost({ action: 'painel', sessao }) as { liberados: string[] };
    expect(painel.liberados).toEqual(['MAT-2026-0003']);
    expect(check()).toEqual({ status: 'ok' });
    expect(env.doPost(envelope())).toMatchObject({ status: 'ok', protocolo: 'MAT-2026-0004' });
  });

  it('nova tentativa do mesmo envio devolve o mesmo protocolo, sem gravar de novo', () => {
    const env = loadScript({ matriculas: existing(3), aprovados: APROVADOS });
    const first = env.doPost(envelope({ envio: 'abc12345-xyz' }));
    expect(first).toMatchObject({ status: 'ok', protocolo: 'MAT-2026-0004' });
    expect(env.doPost(envelope({ envio: 'abc12345-xyz' }))).toEqual(first);
    expect(env.sheet('2026').grid.length).toBe(5);
    // Outro clique em Enviar (outro código) com o mesmo CPF: aviso.
    expect(env.doPost(envelope({ envio: 'outro-envio-1' }))).toMatchObject({
      status: 'ja_enviado',
    });
  });

  it('comprovante: a direção salva os próximos passos e o envio devolve o texto e a hora', () => {
    const env = loadScript({ matriculas: existing(3), aprovados: APROVADOS });
    const sessao = login(env);
    const r = env.doPost({ action: 'comprovante', sessao, texto: 'Leve o RG até 10/02.' }) as {
      status: string;
      painel: { proximos: string };
    };
    expect(r.status).toBe('ok');
    expect(r.painel.proximos).toBe('Leve o RG até 10/02.');
    const envio = env.doPost(envelope()) as { status: string; enviadoEm: string; proximos: string };
    expect(envio).toMatchObject({ status: 'ok', proximos: 'Leve o RG até 10/02.' });
    expect(envio.enviadoEm).toMatch(/^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}$/);
  });

  it('diploma: ficha grava SISTEC, registro, folha e livro; registro repetido é recusado; config fica na aba', () => {
    const env = loadScript({ matriculas: existing(3), aprovados: APROVADOS });
    const sessao = login(env);
    const ok = env.doPost({
      action: 'diploma_aluno',
      sessao,
      protocolo: 'MAT-2026-0001',
      sistec: '49279/1',
      registro: '155',
      folha: '52',
      livro: '01',
      conclusao: '09/09/2026',
      modulos: '2024.1 = 87,50; 2024.2 = 87,33',
    }) as { status: string; painel: { cabecalho: string[]; linhas: string[][] } };
    expect(ok.status).toBe('ok');
    const h = ok.painel.cabecalho;
    const row = ok.painel.linhas.find((l) => l[1] === 'MAT-2026-0001')!;
    expect([
      row[h.indexOf('Código SISTEC')],
      row[h.indexOf('Registro escolar')],
      row[h.indexOf('Folha')],
    ]).toEqual(['49279/1', '155', '52']);
    expect(row[h.indexOf('Semestres e frequências')]).toBe('2024.1 = 87,50; 2024.2 = 87,33');
    expect(row[h.indexOf('Data de conclusão')]).toBe('09/09/2026');
    expect(
      env.doPost({ action: 'diploma_aluno', sessao, protocolo: 'MAT-2026-0002', registro: '155' }),
    ).toMatchObject({ status: 'erro', message: 'O registro 155 já é de outro aluno.' });
    // O mesmo aluno pode salvar de novo o próprio registro.
    expect(
      env.doPost({ action: 'diploma_aluno', sessao, protocolo: 'MAT-2026-0001', registro: '155' }),
    ).toMatchObject({ status: 'ok' });
    const cfg = env.doPost({
      action: 'diploma_config',
      sessao,
      config: { conclusao: '31/12/2028' },
    }) as {
      painel: { diploma: { conclusao: string } };
    };
    expect(cfg.painel.diploma.conclusao).toBe('31/12/2028');
  });

  it('ação do painel devolve o painel já atualizado (uma viagem só)', () => {
    const env = loadScript({ matriculas: existing(3), aprovados: APROVADOS });
    const sessao = login(env);
    const r = env.doPost({
      action: 'status',
      sessao,
      protocolo: 'MAT-2026-0001',
      status: 'Pendente',
      observacao: 'falta RG',
    }) as {
      status: string;
      painel: { cabecalho: string[]; linhas: string[][]; aprovados: unknown[] };
    };
    expect(r.status).toBe('ok');
    const row = r.painel.linhas.find((l) => l[1] === 'MAT-2026-0001')!;
    expect(row.slice(2, 5)).toEqual(['Pendente', 'falta RG', 'Direção']);
    expect(r.painel.aprovados).toHaveLength(1);
    expect(r.painel.aprovados[0]).toMatchObject({ cpf: '52998224725', nome: 'Ana Souza' });
    // Erro não devolve painel.
    const bad = env.doPost({
      action: 'status',
      sessao,
      protocolo: 'MAT-2026-0001',
      status: 'Pendente',
      observacao: '',
    });
    expect(bad).toMatchObject({ status: 'erro' });
    expect(bad.painel).toBeUndefined();
  });

  it('coordenação recebe o painel sem aprovados, exceções e usuários, e não mexe no período', () => {
    const env = loadScript({ matriculas: existing(3), aprovados: APROVADOS });
    const dir = login(env);
    expect(
      env.doPost({
        action: 'usuario_add',
        sessao: dir,
        nome: 'Maria',
        login: 'maria',
        papel: 'coordenacao',
        senha: 'senha1234',
      }),
    ).toMatchObject({ status: 'ok' });
    const coord = login(env, 'maria', 'senha1234');
    expect(coord).toBeTruthy();
    const r = env.doPost({
      action: 'status',
      sessao: coord,
      protocolo: 'MAT-2026-0002',
      status: 'Cancelado',
      observacao: 'Documentação errada',
    }) as { status: string; painel: Record<string, unknown> };
    expect(r.status).toBe('ok');
    expect(r.painel.aprovados).toBeUndefined();
    expect(r.painel.usuarios).toBeUndefined();
    expect(env.doPost({ action: 'periodo', sessao: coord, inicio: '', fim: '' })).toEqual({
      status: 'sem_permissao',
    });
  });

  it('cancelada vai para a aba Cancelados (com motivo); reativada volta; protocolo não repete', () => {
    const env = loadScript({ matriculas: existing(3), aprovados: APROVADOS });
    const sessao = login(env);
    type Painel = { status: string; message?: string; linhas: string[][]; cabecalho: string[] };
    const painel = () => env.doPost({ action: 'painel', sessao }) as Painel;
    const protocolos = (rows: unknown[][]) => rows.slice(1).map((r) => r[1]);

    // A cancelada antiga (MAT-2026-0003) sai da aba do ano na primeira vez que o painel abre.
    const p0 = painel();
    expect(protocolos(env.sheet('2026').grid)).toEqual(['MAT-2026-0001', 'MAT-2026-0002']);
    const canc = env.sheet('Cancelados');
    expect(canc.grid[0][0]).toBe('Período');
    expect(canc.grid[1][0]).toBe('2026');
    // O painel continua mostrando a cancelada (histórico).
    expect(p0.linhas.map((l) => l[1])).toEqual(['MAT-2026-0001', 'MAT-2026-0002', 'MAT-2026-0003']);

    // Cancelar pede motivo.
    const status = (protocolo: string, st: string, observacao = '') =>
      env.doPost({ action: 'status', sessao, protocolo, status: st, observacao }) as Painel;
    expect(status('MAT-2026-0001', 'Cancelado')).toMatchObject({
      status: 'erro',
      message: 'Escreva o motivo do cancelamento.',
    });
    expect(status('MAT-2026-0001', 'Cancelado', 'Documentação errada').status).toBe('ok');
    expect(protocolos(env.sheet('2026').grid)).toEqual(['MAT-2026-0002']);
    const head = canc.grid[0] as string[];
    const linha = canc.grid.find((r) => r[head.indexOf('Protocolo')] === 'MAT-2026-0001')!;
    expect(linha[head.indexOf('Observação')]).toBe('Documentação errada');

    // Novo envio: entra logo depois da última linha, com protocolo novo (não repete o 0002).
    const outro = '111.444.777-35';
    expect(env.doPost(envelope({ cpf: outro }))).toMatchObject({ protocolo: 'MAT-2026-0004' });
    expect(protocolos(env.sheet('2026').grid)).toEqual(['MAT-2026-0002', 'MAT-2026-0004']);

    // Reativar: volta para o fim da aba do ano com o mesmo protocolo.
    expect(status('MAT-2026-0001', 'Matriculado').status).toBe('ok');
    expect(protocolos(env.sheet('2026').grid)).toEqual([
      'MAT-2026-0002',
      'MAT-2026-0004',
      'MAT-2026-0001',
    ]);
    expect(canc.grid.slice(1).map((r) => r[head.indexOf('Protocolo')])).toEqual(['MAT-2026-0003']);
    expect(painel().linhas).toHaveLength(4);
  });

  it('ações da direção: período, aprovados e exceção, cada uma devolvendo o painel', () => {
    const env = loadScript({ matriculas: existing(2), aprovados: APROVADOS });
    const sessao = login(env);
    const p = env.doPost({
      action: 'periodo',
      sessao,
      inicio: '01/11/2026',
      fim: '30/11/2026',
    }) as { painel: { periodo: object } };
    expect(p.painel.periodo).toEqual({ inicio: '01/11/2026', fim: '30/11/2026' });
    const a = env.doPost({
      action: 'aprovados_add',
      sessao,
      linhas: [
        { cpf: '111.444.777-35', nasc: '02/04/2009', nome: 'João' },
        { cpf: '123', nasc: '01/01/2010' },
      ],
    }) as {
      adicionados: number;
      recusadas: unknown[];
      painel: { aprovados: unknown[] };
    };
    expect(a.adicionados).toBe(1);
    expect(a.recusadas).toHaveLength(1);
    expect(a.painel.aprovados).toHaveLength(2);
    const e = env.doPost({
      action: 'excecao_add',
      sessao,
      cpf: '390.533.447-05',
      nascimento: '01/01/2010',
      validade: '31/12/2099',
      periodo: true,
      nome: 'Caio',
    }) as {
      painel: { excecoes: { cpf: string }[] };
    };
    expect(e.painel.excecoes.map((x) => x.cpf)).toEqual(['39053344705']);
  });

  it('sessão inválida ou vencida é recusada', () => {
    const env = loadScript({ matriculas: existing(1) });
    expect(env.doPost({ action: 'painel', sessao: 'lixo' })).toEqual({ status: 'sessao_expirada' });
    expect(env.doPost({ action: 'login', login: 'admin', senha: 'errada' })).toEqual({
      status: 'login_invalido',
    });
  });

  it('abas por período: 2027 nasce no 1º envio, o painel escolhe o período e a distância vem do bairro', () => {
    const coords: Record<string, { lat: number; lng: number }> = {
      escola: { lat: -7.97, lng: -34.84 },
      'Peixinhos, Olinda - PE, Brasil': { lat: -8.01, lng: -34.88 },
      'Recife - PE, Brasil': { lat: -8.06, lng: -34.88 },
    };
    const env = loadScript({
      matriculas: existing(3),
      aprovados: APROVADOS,
      geocode: (q) => (q.startsWith('Avenida Brasil') ? coords.escola : (coords[q] ?? null)),
    });
    const endereco = (bairro: string, cidade: string) =>
      envelope({
        periodo: '2027',
        columns: [
          'Modalidade',
          'Curso',
          'Seu nome completo',
          'Data de nascimento',
          'Bairro',
          'Cidade (Endereço)',
          'Estado (Endereço)',
        ],
        row: ['Integrado', 'Farmácia', 'Ana Souza', '15/03/2010', bairro, cidade, 'PE'],
      });
    expect(env.doPost(endereco('Peixinhos', 'Olinda'))).toMatchObject({
      status: 'ok',
      protocolo: 'MAT-2027-0001',
    });
    expect(env.ss.sheets[0].name).toBe('2027'); // na frente
    const s27 = env.sheet('2027');
    const head = s27.grid[0] as string[];
    const km = Number(
      String(s27.grid[1][head.indexOf('Distância da escola (km)')]).replace(',', '.'),
    );
    expect(km).toBeGreaterThan(5);
    expect(km).toBeLessThan(7);
    // Mesmo bairro de novo: já está na aba Locais, não busca outra vez.
    const antes = env.geocodes.length;
    env.doPost(envelope({ ...endereco('Peixinhos', 'Olinda'), cpf: '111.444.777-35' }));
    expect(env.geocodes.length).toBe(antes);
    // Bairro que o mapa não acha: fica a distância até a cidade.
    env.doPost(envelope({ ...endereco('Bairro Inventado', 'Recife'), cpf: '935.411.347-80' }));
    expect(s27.grid[3][head.indexOf('Distância da escola (km)')]).not.toBe('');
    expect(env.sheet('Locais').grid.map((r) => r[0])).toContain('bairro inventado|recife|pe');

    const sessao = login(env);
    const p = env.doPost({ action: 'painel', sessao }) as {
      periodo_aba: string;
      periodos: string[];
      linhas: string[][];
      comparativo: unknown[][];
    };
    expect(p.periodo_aba).toBe('2027');
    expect(p.periodos).toEqual(['2027', '2026']);
    expect(p.linhas).toHaveLength(3);
    expect(p.comparativo).toContainEqual(['2027', 'Integrado', 'Farmácia', 3, 0]);
    expect(p.comparativo).toContainEqual(['2026', 'Integrado', 'Farmácia', 2, 1]);
    const p26 = env.doPost({ action: 'painel', sessao, periodo: '2026' }) as { linhas: string[][] };
    expect(p26.linhas[0][1]).toBe('MAT-2026-0001');
    // Mudar o status de uma matrícula de 2026 pelo painel aberto em 2026.
    const r = env.doPost({
      action: 'status',
      sessao,
      periodo: '2026',
      protocolo: 'MAT-2026-0001',
      status: 'Pendente',
      observacao: 'falta RG',
    }) as {
      status: string;
      painel: { periodo_aba: string };
    };
    expect(r).toMatchObject({ status: 'ok', painel: { periodo_aba: '2026' } });
    expect(env.sheet('2026').grid[1][2]).toBe('Pendente');
  });

  it('ano da matrícula: qualquer usuário troca pelo painel, a aba nasce na hora e o envio segue a Config', () => {
    const prox = String(new Date().getFullYear() + 1);
    const env = loadScript({ matriculas: existing(2) });
    env.setup();
    expect(env.doPost({ action: 'ping' })).not.toHaveProperty('periodo'); // sem ano na Config
    const dir = login(env);
    env.doPost({
      action: 'usuario_add',
      sessao: dir,
      nome: 'Maria',
      login: 'maria',
      papel: 'coordenacao',
      senha: 'senha1234',
    });
    const coord = login(env, 'maria', 'senha1234');
    expect(env.doPost({ action: 'ano_matricula', sessao: coord, ano: '2099' })).toMatchObject({
      status: 'erro',
    });
    expect(env.doPost({ action: 'ano_matricula', sessao: coord, ano: 'abc' })).toMatchObject({
      status: 'erro',
    });
    const r = env.doPost({ action: 'ano_matricula', sessao: coord, ano: prox }) as {
      status: string;
      painel: { periodo_matricula: string; periodos: string[] };
    };
    expect(r.status).toBe('ok');
    expect(r.painel.periodo_matricula).toBe(prox);
    expect(r.painel.periodos[0]).toBe(prox);
    // A aba já existe, só com o cabeçalho.
    expect(env.sheet(prox).grid).toHaveLength(1);
    expect(env.sheet(prox).grid[0]).toContain('Protocolo');
    expect(env.sheet('Config').grid.map((l) => l[0])).toContain('Ano/semestre da matrícula');

    // O site lê o ano no ping, sem entrar na fila.
    env.stats.locks = 0;
    expect(env.doPost({ action: 'ping' })).toMatchObject({ status: 'ok', periodo: prox });
    expect(env.stats.locks).toBe(0);

    // Página aberta antes da troca manda o ano velho: vale o da Config, também na coluna.
    const r2 = env.doPost(
      envelope({
        periodo: '2026',
        columns: [
          'Modalidade',
          'Curso',
          'Seu nome completo',
          'Data de nascimento',
          'Ano de ingresso',
        ],
        row: ['Integrado', 'Farmácia', 'Ana Souza', '15/03/2010', '2026'],
      }),
    );
    expect(r2).toMatchObject({ status: 'ok', protocolo: `MAT-${prox}-0001`, periodo: prox });
    const s = env.sheet(prox);
    expect(s.grid[1][(s.grid[0] as string[]).indexOf('Ano de ingresso')]).toBe(prox);
  });

  it('formulário editado: só a direção publica, com histórico, conflito, colunas renomeadas e ping', () => {
    const env = loadScript({ matriculas: existing(2) });
    env.setup();
    const dir = login(env);
    env.doPost({ action: 'usuario_add', sessao: dir, nome: 'Maria', login: 'maria', papel: 'coordenacao', senha: 'senha1234' });
    const coord = login(env, 'maria', 'senha1234');
    const dados = JSON.stringify({ v: 1, steps: [], fields: { curso: { label: 'Qual curso?' } } });
    expect(env.doPost({ action: 'formulario', sessao: coord })).toEqual({ status: 'sem_permissao' });
    expect(env.doPost({ action: 'formulario_publicar', sessao: coord, dados, base: 0 })).toEqual({ status: 'sem_permissao' });
    expect(env.doPost({ action: 'formulario', sessao: dir })).toMatchObject({ status: 'ok', versao: 0, dados: '', historico: [] });
    expect(env.doPost({ action: 'formulario_publicar', sessao: dir, dados: '{quebrado', base: 0 })).toMatchObject({ status: 'erro' });

    const r = env.doPost({
      action: 'formulario_publicar',
      sessao: dir,
      dados,
      base: 0,
      resumo: 'mudou a pergunta “Curso” para “Qual curso?”',
      renomear: [
        { de: 'Seu nome completo', para: 'Nome do aluno' },
        { de: 'Protocolo', para: 'X' }, // coluna do sistema não muda
      ],
    }) as { status: string; versao: number; painel: { formulario: { versao: number; dados: string } } };
    expect(r).toMatchObject({ status: 'ok', versao: 1 });
    expect(r.painel.formulario).toEqual({ versao: 1, dados });
    const head = env.sheet('2026').grid[0] as string[];
    expect(head).toContain('Nome do aluno');
    expect(head).not.toContain('Seu nome completo');
    expect(head).toContain('Protocolo');

    // Outra pessoa abriu o editor na versão 0: é avisada em vez de apagar a mudança.
    expect(env.doPost({ action: 'formulario_publicar', sessao: dir, dados, base: 0 })).toMatchObject({
      status: 'conflito',
      versao: 1,
      por: 'Direção (admin)',
    });
    expect(env.doPost({ action: 'formulario_publicar', sessao: dir, dados: '{"v":1,"steps":[],"fields":{}}', base: 0, forcar: true })).toMatchObject({
      status: 'ok',
      versao: 2,
    });
    const info = env.doPost({ action: 'formulario', sessao: dir }) as { versao: number; historico: { versao: number; por: string; resumo: string }[] };
    expect(info.versao).toBe(2);
    expect(info.historico.map((h) => h.versao)).toEqual([2, 1]);
    expect(info.historico[1]).toMatchObject({ por: 'Direção (admin)', resumo: 'mudou a pergunta “Curso” para “Qual curso?”' });
    expect(env.doPost({ action: 'formulario_versao', sessao: dir, versao: 1 })).toMatchObject({ status: 'ok', dados });

    // O site do aluno recebe a versão atual no ping, sem entrar na fila.
    env.stats.locks = 0;
    expect(env.doPost({ action: 'ping' })).toMatchObject({ formulario: { versao: 2, dados: '{"v":1,"steps":[],"fields":{}}' } });
    expect(env.stats.locks).toBe(0);
  });

  it('cabeçalho da planilha muda o texto da pergunta no site (e volta nas colunas do sistema)', () => {
    const env = loadScript({ matriculas: existing(1) });
    env.setup();
    const cols = ['Ano de ingresso', 'Modalidade', 'Curso', 'Seu nome completo', 'Data de nascimento', 'Tamanho do uniforme'];
    const ids = ['', 'modalidade', 'curso', 'aluno_nome', 'aluno_nascimento', 'uniforme'];
    env.doPost(envelope({ periodo: '2027', columns: cols, ids, row: ['2027', 'Integrado', 'Farmácia', 'Ana', '15/03/2010', 'M'] }));
    const s = env.sheet('2027');
    const col = (name: string) => (s.grid[0] as string[]).indexOf(name) + 1;
    expect(s.notes.get(`1,${col('Tamanho do uniforme')}`)).toContain('[id=uniforme]');
    expect(s.notes.get(`1,${col('Protocolo')}`)).toContain('Coluna do sistema');

    // Pergunta comum: o cabeçalho fica e o site muda (versão nova, com quem mudou).
    env.edit('2027', 1, col('Tamanho do uniforme'), 'Tamanho da farda', 'maria@escola.com');
    expect(s.grid[0]).toContain('Tamanho da farda');
    expect(s.notes.get(`1,${col('Tamanho da farda')}`)).toContain('[coluna=Tamanho da farda]');
    let ping = env.doPost({ action: 'ping' }) as { formulario: { versao: number; dados: string } };
    expect(ping.formulario.versao).toBe(1);
    expect(JSON.parse(ping.formulario.dados).fields.uniforme.label).toBe('Tamanho da farda');
    const dir = login(env);
    const info = env.doPost({ action: 'formulario', sessao: dir }) as { historico: { por: string; resumo: string }[] };
    expect(info.historico[0]).toMatchObject({
      por: 'Planilha (maria@escola.com)',
      resumo: 'mudou pela planilha a pergunta “Tamanho do uniforme” para “Tamanho da farda”',
    });

    // Coluna que o sistema lê: o site muda, o cabeçalho volta.
    env.edit('2027', 1, col('Seu nome completo'), 'Nome do aluno');
    expect(s.grid[0]).toContain('Seu nome completo');
    ping = env.doPost({ action: 'ping' }) as typeof ping;
    expect(JSON.parse(ping.formulario.dados).fields.aluno_nome.label).toBe('Nome do aluno');
    expect(ping.formulario.versao).toBe(2);

    // Coluna do sistema, cabeçalho apagado e nome repetido: volta, sem versão nova.
    env.edit('2027', 1, col('Protocolo'), 'Número');
    expect(s.grid[0]).toContain('Protocolo');
    env.edit('2027', 1, col('Tamanho da farda'), '');
    expect(s.grid[0]).toContain('Tamanho da farda');
    env.edit('2027', 1, col('Tamanho da farda'), 'Curso');
    expect(s.grid[0]).toContain('Tamanho da farda');
    ping = env.doPost({ action: 'ping' }) as typeof ping;
    expect(ping.formulario.versao).toBe(2);

    // Publicar pelo painel liga os cabeçalhos às perguntas (colunas) e renomeia junto com a nota.
    env.doPost({
      action: 'formulario_publicar',
      sessao: dir,
      base: 2,
      dados: ping.formulario.dados,
      renomear: [{ de: 'Tamanho da farda', para: 'Farda' }],
      colunas: [['uniforme', 'Farda']],
    });
    expect(s.notes.get(`1,${col('Farda')}`)).toContain('[coluna=Farda]');
  });

  it('script criado direto (sem planilha): o setup cria a planilha, com o nome pelo PERIODO, e se liga a ela', () => {
    const env = loadScript({ standalone: true, props: { PERIODO: '2027.1' } });
    env.setup();
    expect((env.ss as unknown as { name: string }).name).toBe('2027.1 Matrícula Subsequente ETE Chico Science');
    expect(env.props.get('SHEET_ID')).toBe('id-da-planilha-nova');
    const nomes = env.ss.sheets.map((sh) => sh.name);
    expect(nomes).toEqual(expect.arrayContaining(['2027.1', 'Config', 'Aprovados', 'Formulário']));
    expect(nomes).not.toContain('Página1');
    // Rodar de novo não cria outra; o envio grava na planilha criada.
    env.setup();
    expect(env.props.get('SHEET_ID')).toBe('id-da-planilha-nova');
    expect(env.doPost(envelope({ periodo: '2027.1' }))).toMatchObject({ status: 'ok', protocolo: 'MAT-2027.1-0001' });
    const integ = loadScript({ standalone: true, props: { PERIODO: '2027' } });
    integ.setup();
    expect((integ.ss as unknown as { name: string }).name).toBe('2027 Matrícula Integrado ETE Chico Science');
  });

  it('linha reservada: envios seguidos não se sobrepõem, mesmo com linha acrescentada à mão', () => {
    const env = loadScript({ matriculas: existing(2) });
    env.setup();
    expect(env.doPost(envelope({ periodo: '2026' }))).toMatchObject({ protocolo: 'MAT-2026-0003' });
    // Alguém colou uma linha à mão no fim da aba.
    env.sheet('2026').put(5, 2, 'MAT-2026-MANUAL');
    expect(env.doPost(envelope({ periodo: '2026', cpf: '111.444.777-35' }))).toMatchObject({ protocolo: 'MAT-2026-0005' });
    expect(env.sheet('2026').grid[4][1]).toBe('MAT-2026-MANUAL');
    expect(env.sheet('2026').grid[5][1]).toBe('MAT-2026-0005');
    expect(env.props.get('LINHA:2026')).toBe('6');
  });

  it('envio com período fora de hora não cria aba à toa', () => {
    const env = loadScript({ matriculas: existing(1) });
    env.doPost(envelope({ periodo: '2099' }));
    expect(env.ss.sheets.map((s) => s.name)).not.toContain('2099');
  });
});
