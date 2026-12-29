import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FORMULARIOS } from '@/config';
import * as adminApi from '@/lib/adminApi';
import AdminApp from './AdminApp';

const header = [
  'Enviado em',
  'Protocolo',
  'Status',
  'Observação',
  'Alterado por',
  'Alterado em',
  'CPF do aluno',
  'Modalidade',
  'Curso',
  'Seu nome completo',
];
const panel = (papel: 'direcao' | 'coordenacao') => ({
  status: 'ok',
  usuario: { nome: 'Maria', papel },
  hoje: '23/11/2026',
  cabecalho: header,
  linhas: [
    [
      '20/11/2026 10:00',
      'MAT-2026-0001',
      'Matriculado',
      '',
      '',
      '',
      '52998224725',
      'Integrado',
      'Farmácia',
      'Ana Souza',
    ],
    [
      '21/11/2026 10:00',
      'MAT-2026-0002',
      'Pendente',
      'falta RG',
      'Maria',
      '22/11/2026 09:00',
      '11144477735',
      'Subsequente',
      'Enfermagem',
      'João Ávila',
    ],
  ],
  periodo: { inicio: '', fim: '' },
  ...(papel === 'direcao' ? { aprovados: [], excecoes: [], usuarios: [] } : {}),
});

let api: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  window.history.replaceState(null, '', '/admin');
  localStorage.clear();
  api = vi.spyOn(adminApi, 'api');
});
afterEach(() => {
  vi.restoreAllMocks();
  FORMULARIOS.Integrado.appsScriptUrl = '';
  FORMULARIOS.Subsequente.appsScriptUrl = '';
});

const entrar = async (
  user: ReturnType<typeof userEvent.setup>,
  papel: 'direcao' | 'coordenacao' = 'direcao',
) => {
  api.mockImplementation(async (action: string, body: { senha?: string }) => {
    if (action === 'login')
      return body.senha === 'certa1234'
        ? { status: 'ok', sessao: 's', nome: 'Maria', papel, exp: Date.now() + 1e6 }
        : { status: 'login_invalido' };
    if (action === 'painel') return panel(papel);
    if (action === 'ano_matricula')
      return { status: 'ok', painel: { ...panel(papel), periodo_matricula: '2028' } };
    return { status: 'ok' };
  });
  render(<AdminApp />);
  await user.type(screen.getByLabelText('Login'), 'maria');
  await user.type(screen.getByLabelText('Senha'), 'certa1234');
  await user.click(screen.getByRole('button', { name: 'Entrar' }));
  await screen.findByRole('heading', { name: 'Visão geral' });
};

describe('painel administrativo', () => {
  it('senha errada avisa; certa entra e mostra os números', async () => {
    const user = userEvent.setup();
    api.mockResolvedValue({ status: 'login_invalido' });
    render(<AdminApp />);
    await user.type(screen.getByLabelText('Login'), 'maria');
    await user.type(screen.getByLabelText('Senha'), 'errada');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(await screen.findByText('Login ou senha errados.')).toBeInTheDocument();
    api.mockReset();
    await user.clear(screen.getByLabelText('Senha'));
    await entrarDepois(user);
    expect(screen.getByRole('button', { name: '2 matrículas ativas' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /João Ávila/ })).toBeInTheDocument();
  });

  it('Visão geral: clicar no número abre Matrículas naquele status', async () => {
    const user = userEvent.setup();
    await entrar(user);
    await user.click(screen.getByRole('button', { name: /^\d+ pendentes?$/ }));
    expect(await screen.findByRole('heading', { name: 'Matrículas' })).toBeInTheDocument();
    const abas = screen.getByRole('group', { name: 'Status' });
    expect(within(abas).getByRole('button', { name: /^Pendentes/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    // Pelo menu, volta a abrir em Ativas.
    const nav = screen.getByRole('navigation', { name: 'Seções do painel' });
    await user.click(within(nav).getByRole('button', { name: 'Visão geral' }));
    await user.click(within(nav).getByRole('button', { name: 'Matrículas' }));
    expect(screen.getByRole('button', { name: /^Ativas/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('celular: barra de baixo com as principais e o resto em "Mais"', async () => {
    const user = userEvent.setup();
    await entrar(user);
    const bar = screen.getByRole('navigation', { name: 'Atalhos do painel' });
    expect(
      within(bar)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Visão geral', 'Gráficos', 'Matrículas', 'Diploma', 'Mais']);
    await user.click(within(bar).getByRole('button', { name: 'Mais' }));
    const mais = screen.getByRole('dialog', { name: 'Mais' });
    await user.click(within(mais).getByRole('button', { name: /^Período/ }));
    expect(screen.queryByRole('dialog', { name: 'Mais' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Período' })).toBeInTheDocument();
  });

  it('coordenação vê visão geral, gráficos, matrículas e o ano da matrícula', async () => {
    const user = userEvent.setup();
    await entrar(user, 'coordenacao');
    const nav = screen.getByRole('navigation', { name: 'Seções do painel' });
    expect(
      within(nav)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Visão geral', 'Gráficos', 'Matrículas', 'Período']);
    await user.click(within(nav).getByRole('button', { name: 'Período' }));
    // Só o ano: as datas e o comprovante continuam com a direção.
    expect(screen.getByRole('heading', { name: 'Ano da matrícula' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Período da matrícula' })).not.toBeInTheDocument();
  });

  it('trocar o ano da matrícula: sugere o próximo, confere o formato e salva', async () => {
    const user = userEvent.setup();
    await entrar(user);
    const nav = screen.getByRole('navigation', { name: 'Seções do painel' });
    await user.click(within(nav).getByRole('button', { name: 'Período' }));
    const campo = screen.getByLabelText('Novo ano');
    expect(campo).toHaveValue('2028');
    await user.clear(campo);
    await user.type(campo, '20');
    expect(screen.getByText('Use só o ano, por exemplo 2028.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Mudar para/ })).toBeDisabled();
    await user.type(campo, '28');
    await user.click(screen.getByRole('button', { name: 'Mudar para 2028' }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        'ano_matricula',
        expect.objectContaining({ ano: '2028', periodo: '' }),
        's',
        expect.anything(),
        expect.anything(),
      ),
    );
    // O painel volta atualizado e a mensagem continua na tela.
    expect(await screen.findByText(/entram na aba 2028/)).toBeInTheDocument();
    expect(screen.getByText('2028', { selector: 'strong' })).toBeInTheDocument();
    expect(screen.getByLabelText('Novo ano')).toHaveValue('2029');
  });

  it('marcar Pendente exige motivo e grava o status', async () => {
    const user = userEvent.setup();
    await entrar(user);
    await user.click(
      within(screen.getByRole('navigation', { name: 'Seções do painel' })).getByRole('button', {
        name: 'Matrículas',
      }),
    );
    await user.click(screen.getByRole('button', { name: /^Ana Souza/ }));
    const ficha = screen.getByRole('region', { name: 'Ana Souza' });
    await user.click(within(ficha).getByRole('radio', { name: 'Pendente' }));
    await user.click(within(ficha).getByRole('button', { name: 'Salvar status' }));
    expect(within(ficha).getByText('Escreva o motivo da pendência.')).toBeInTheDocument();
    await user.type(within(ficha).getByLabelText('Motivo da pendência'), 'falta comprovante');
    await user.click(within(ficha).getByRole('button', { name: 'Salvar status' }));
    expect(api).toHaveBeenCalledWith(
      'status',
      { protocolo: 'MAT-2026-0001', status: 'Pendente', observacao: 'falta comprovante' },
      's',
      expect.anything(),
      expect.anything(),
    );
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('region', { name: 'Ana Souza' })).not.toBeInTheDocument();
  });

  it('ação que devolve o painel atualiza a tela sem pedir o painel de novo', async () => {
    const user = userEvent.setup();
    await entrar(user);
    const updated = panel('direcao');
    updated.linhas[0][2] = 'Cancelado';
    api.mockImplementation(async (action: string) =>
      action === 'status' ? { status: 'ok', painel: updated } : panel('direcao'),
    );
    api.mockClear();
    await user.click(
      within(screen.getByRole('navigation', { name: 'Seções do painel' })).getByRole('button', {
        name: 'Matrículas',
      }),
    );
    await user.click(screen.getByRole('button', { name: /^Ana Souza/ }));
    const ficha = screen.getByRole('region', { name: 'Ana Souza' });
    await user.click(within(ficha).getByRole('radio', { name: 'Cancelado' }));
    // Cancelar pede o motivo.
    await user.click(within(ficha).getByRole('button', { name: 'Salvar status' }));
    expect(within(ficha).getByText('Escreva o motivo do cancelamento.')).toBeInTheDocument();
    await user.type(within(ficha).getByLabelText('Motivo do cancelamento'), 'Documentação errada');
    await user.click(within(ficha).getByRole('button', { name: 'Salvar status' }));
    await waitFor(() =>
      expect(screen.getAllByText('Cancelado', { selector: 'span' }).length).toBeGreaterThan(0),
    );
    // A ficha continua aberta e confirma o salvamento (não é recriada ao atualizar).
    expect(screen.getByText('Status salvo.')).toBeInTheDocument();
    expect(api.mock.calls.map((c: unknown[]) => c[0])).toEqual(['status']);
  });

  it('cria exceção para um aluno', async () => {
    const user = userEvent.setup();
    await entrar(user);
    await user.click(
      within(screen.getByRole('navigation', { name: 'Seções do painel' })).getByRole('button', {
        name: 'Exceções',
      }),
    );
    await user.type(screen.getByLabelText('CPF do aluno'), '52998224725');
    await user.type(screen.getByLabelText('Data de nascimento'), '15032010');
    await user.click(screen.getByRole('button', { name: 'Criar exceção' }));
    expect(api).toHaveBeenCalledWith(
      'excecao_add',
      expect.objectContaining({
        cpf: '529.982.247-25',
        nascimento: '15/03/2010',
        periodo: true,
      }),
      's',
      expect.anything(),
      expect.anything(),
    );
  });

  it('aba Diploma: cada curso com seu modelo e sua data de conclusão', async () => {
    const user = userEvent.setup();
    await entrar(user);
    await user.click(
      within(screen.getByRole('navigation', { name: 'Seções do painel' })).getByRole('button', {
        name: 'Diploma',
      }),
    );
    const data = screen.getByLabelText('Data de conclusão da turma');
    await user.clear(data);
    await user.type(data, '31122028');
    expect(screen.getByText(/No diploma: 31 de dezembro de 2028\./)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Salvar configuração do diploma' }));
    const call = api.mock.calls.find((c: unknown[]) => c[0] === 'diploma_config')!;
    type Saved = {
      cursos: Record<string, { modelo: string; conclusao: string; blocos: { itens: unknown[] }[] }>;
    };
    const config = (call[1] as { config: Saved }).config;
    const first = Object.values(config.cursos)[0];
    expect(first.conclusao).toBe('31/12/2028');
    expect(first.blocos[0].itens.length).toBe(12);
    expect(config.cursos['Subsequente · Enfermagem'].modelo).toBe('enfermagem-subsequente');
  });

  it('botão Diploma da lista abre a ficha quando falta o SISTEC', async () => {
    const user = userEvent.setup();
    await entrar(user);
    await user.click(
      within(screen.getByRole('navigation', { name: 'Seções do painel' })).getByRole('button', {
        name: 'Matrículas',
      }),
    );
    await user.click(screen.getByRole('button', { name: 'Diploma de Ana Souza' }));
    expect(await screen.findByRole('tab', { name: 'Diploma' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await user.click(screen.getByRole('button', { name: 'código SISTEC' }));
    expect(screen.getByLabelText(/^Código SISTEC.*falta/)).toHaveFocus();
    await user.keyboard('ABC123');
    expect(screen.getByLabelText('Código SISTEC')).toHaveValue('ABC123');

    // Trocar de aba (clique ou setas) não perde o que foi digitado.
    await user.click(screen.getByRole('tab', { name: 'Diploma' }));
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Dados' })).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Só salvar' })).not.toBeInTheDocument();
    await user.keyboard('{Home}');
    expect(screen.getByRole('radio', { name: 'Matriculado' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Salvar status' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: 'Diploma' }));
    expect(screen.getByLabelText('Código SISTEC')).toHaveValue('ABC123');
  });

  it('aba Formulário: clica na pergunta, muda o texto, exclui, restaura e publica', async () => {
    const user = userEvent.setup();
    FORMULARIOS.Integrado.appsScriptUrl = 'https://planilha.teste/exec';
    await entrar(user);
    const base = api.getMockImplementation()!;
    api.mockImplementation(async (action: string, body: object, ...rest: unknown[]) => {
      if (action === 'formulario') return { status: 'ok', versao: 0, dados: '', historico: [] };
      if (action === 'formulario_publicar') return { status: 'ok', versao: 1 };
      return base(action, body, ...rest);
    });
    const nav = screen.getByRole('navigation', { name: 'Seções do painel' });
    await user.click(within(nav).getByRole('button', { name: 'Formulário' }));
    await user.click(screen.getByRole('button', { name: /Editar formulário Integrado/ }));
    const card = await screen.findByRole('button', { name: /^Escolha uma.*Tamanho do uniforme/ });
    await user.click(card);
    const texto = screen.getByLabelText('Pergunta');
    await user.clear(texto);
    await user.type(texto, 'Tamanho da farda');
    expect(
      screen.getByText(
        /a coluna “Tamanho do uniforme” da planilha passa a se chamar “Tamanho da farda”/,
      ),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Pronto' }));

    // Excluir e restaurar.
    await user.click(screen.getByRole('button', { name: 'Excluir “Tipo de moradia”' }));
    expect(screen.queryByRole('button', { name: 'Excluir “Tipo de moradia”' })).toBeNull();
    await user.click(screen.getByText('Excluídas desta etapa (1)'));
    await user.click(screen.getByRole('button', { name: 'Restaurar' }));

    // Pergunta protegida: sem ✕.
    expect(screen.queryByRole('button', { name: 'Excluir “Seu CPF”' })).toBeNull();

    // No celular aparece também o botão flutuante; os dois abrem a confirmação.
    await user.click(screen.getAllByRole('button', { name: 'Publicar (1)' })[0]);
    expect(
      screen.getByText('Mudou a pergunta “Tamanho do uniforme” para “Tamanho da farda”'),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Sim, publicar' }));
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith(
        'formulario_publicar',
        expect.objectContaining({
          base: 0,
          renomear: [{ de: 'Tamanho do uniforme', para: 'Tamanho da farda' }],
          colunas: expect.arrayContaining([['uniforme', 'Tamanho da farda']]),
          resumo: 'mudou a pergunta “Tamanho do uniforme” para “Tamanho da farda”',
        }),
        's',
        expect.anything(),
        expect.anything(),
      ),
    );
    expect(await screen.findByText(/Publicado \(versão 1\)/)).toBeInTheDocument();
  });

  it('sessão vencida volta para o login', async () => {
    const user = userEvent.setup();
    await entrar(user);
    api.mockResolvedValue({ status: 'sessao_expirada' });
    await user.click(screen.getByRole('button', { name: 'Atualizar' }));
    expect(await screen.findByText('Sua sessão acabou. Entre de novo.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeInTheDocument();
  });

  it('gráficos: onde moram, distância e comparar anos; trocar o ano pede a outra aba', async () => {
    const user = userEvent.setup();
    const h = [
      ...header,
      'Bairro',
      'Cidade (Endereço)',
      'Estado (Endereço)',
      'Distância da escola (km)',
    ];
    const base = panel('direcao');
    const com = (periodo: string) => ({
      ...base,
      cabecalho: h,
      linhas: base.linhas.map((l, i) => [
        ...l,
        i ? 'Peixinhos' : 'Rio Doce',
        'Olinda',
        'PE',
        i ? '5,8' : '1,2',
      ]),
      periodo_aba: periodo,
      periodos: ['2027', '2026'],
      comparativo: [
        ['2027', 'Integrado', 'Farmácia', 1, 0],
        ['2026', 'Integrado', 'Farmácia', 4, 0],
      ],
      locais: {
        escola: [-7.97, -34.84],
        'rio doce|olinda|pe': [-7.97, -34.85],
        'peixinhos|olinda|pe': [-8.01, -34.88],
      },
    });
    api.mockImplementation(async (action: string, body: { periodo?: string }) => {
      if (action === 'login')
        return {
          status: 'ok',
          sessao: 's',
          nome: 'Maria',
          papel: 'direcao',
          exp: Date.now() + 1e6,
        };
      if (action === 'painel') return com(body.periodo ?? '2027');
      return { status: 'ok' };
    });
    render(<AdminApp />);
    await user.type(screen.getByLabelText('Login'), 'maria');
    await user.type(screen.getByLabelText('Senha'), 'certa1234');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    await screen.findByRole('heading', { name: 'Visão geral' });
    await user.click(
      within(screen.getByRole('navigation', { name: 'Seções do painel' })).getByRole('button', {
        name: /Gráficos/,
      }),
    );
    expect(screen.getByRole('heading', { name: 'Cidade' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Mapa de distância/ })).toBeInTheDocument();
    expect(screen.getByText('Até 2 km')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Comparar anos' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '2027' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: '2026' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: '2026' })).toHaveAttribute('aria-pressed', 'true'),
    );
    expect(api).toHaveBeenCalledWith(
      'painel',
      { periodo: '2026' },
      's',
      expect.anything(),
      expect.anything(),
    );
  });
});

describe('filtro pelos gráficos', () => {
  it('clicar numa barra filtra gráficos, visão geral e matrículas, e fica no endereço', async () => {
    const user = userEvent.setup();
    const h = [...header, 'Bairro', 'Cidade (Endereço)', 'Estado (Endereço)', 'Sexo'];
    const base = panel('direcao');
    const dados = {
      ...base,
      cabecalho: h,
      linhas: base.linhas.map((l, i) => [
        ...l,
        i ? 'Peixinhos' : 'Rio Doce',
        'Olinda',
        'PE',
        i ? 'Masculino' : 'Feminino',
      ]),
    };
    api.mockImplementation(async (action: string) =>
      action === 'login'
        ? { status: 'ok', sessao: 's', nome: 'Maria', papel: 'direcao', exp: Date.now() + 1e6 }
        : dados,
    );
    render(<AdminApp />);
    await user.type(screen.getByLabelText('Login'), 'maria');
    await user.type(screen.getByLabelText('Senha'), 'certa1234');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    await screen.findByRole('heading', { name: 'Visão geral' });
    const nav = screen.getByRole('navigation', { name: 'Seções do painel' });
    await user.click(within(nav).getByRole('button', { name: /Gráficos/ }));

    await user.click(screen.getByRole('button', { name: /^Rio Doce · Olinda: 1 \(50%\)/ }));
    expect(window.location.pathname).toBe('/admin/graficos');
    expect(new URLSearchParams(window.location.search).get('bairro')).toBe('Rio Doce · Olinda');
    const filtros = screen.getByRole('region', { name: 'Filtros ativos' });
    expect(filtros).toHaveTextContent('Mostrando 1 de 2 matrículas');
    // O gráfico de sexo já segue o filtro: só Feminino.
    expect(screen.queryByRole('button', { name: /^Masculino/ })).not.toBeInTheDocument();
    // A barra zerada não some: fica no lugar, sem clique.
    const sexo = screen.getByRole('heading', { name: 'Sexo' }).closest('section')!;
    expect(within(sexo).getByText('Masculino')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Rio Doce · Olinda/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    // Outra aba: o filtro continua.
    await user.click(within(nav).getByRole('button', { name: 'Matrículas' }));
    expect(window.location.pathname).toBe('/admin/matriculas');
    expect(window.location.search).toContain('bairro=');
    expect(screen.getAllByText('Ana Souza').length).toBeGreaterThan(0);
    expect(screen.queryByText('João Ávila')).not.toBeInTheDocument();

    // Tabela dos gráficos: clicar no sexo filtra; a faixa conta só as ativas.
    await user.click(
      screen.getByRole('button', { name: 'Tirar filtro Bairro: Rio Doce · Olinda' }),
    );
    await user.click(within(nav).getByRole('button', { name: /Gráficos/ }));
    const tabela = screen.getByRole('region', { name: 'Alunos' });
    expect(tabela).toHaveTextContent('2 matrículas');
    await user.click(within(tabela).getAllByRole('button', { name: 'Filtrar Sexo: Masculino' })[0]);
    expect(new URLSearchParams(window.location.search).get('sexo')).toBe('Masculino');
    expect(screen.getByRole('region', { name: 'Filtros ativos' })).toHaveTextContent(
      'Mostrando 1 de 2 matrículas ativas',
    );
    expect(within(tabela).queryByText('Ana Souza')).not.toBeInTheDocument();
    await user.click(within(nav).getByRole('button', { name: 'Matrículas' }));

    // Tirar o filtro pela faixa.
    await user.click(screen.getByRole('button', { name: /Tirar filtro Sexo/ }));
    expect(window.location.search).toBe('');
    expect(screen.getAllByText('João Ávila').length).toBeGreaterThan(0);
  });

  it('a tabela de alunos esconde as canceladas até pedir para ver', async () => {
    const user = userEvent.setup();
    const base = panel('direcao');
    const st = base.cabecalho.indexOf('Status');
    const linhas = base.linhas.map((l, i) => l.map((v, c) => (i && c === st ? 'Cancelado' : v)));
    api.mockImplementation(async (action: string) =>
      action === 'login'
        ? { status: 'ok', sessao: 's', nome: 'Maria', papel: 'direcao', exp: Date.now() + 1e6 }
        : { ...base, linhas },
    );
    render(<AdminApp />);
    await user.type(screen.getByLabelText('Login'), 'maria');
    await user.type(screen.getByLabelText('Senha'), 'certa1234');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    await screen.findByRole('heading', { name: 'Visão geral' });
    const nav = screen.getByRole('navigation', { name: 'Seções do painel' });
    await user.click(within(nav).getByRole('button', { name: /Gráficos/ }));

    const tabela = screen.getByRole('region', { name: 'Alunos' });
    expect(tabela).toHaveTextContent('1 matrícula');
    expect(within(tabela).queryByText('João Ávila')).not.toBeInTheDocument();
    await user.click(within(tabela).getByRole('button', { name: 'Ver 1 cancelada' }));
    expect(within(tabela).getAllByText('João Ávila').length).toBeGreaterThan(0);
    expect(within(tabela).queryByText('Ana Souza')).not.toBeInTheDocument();
  });

  it('aba Matrículas: abas por status com número, busca que acha cancelada e ordem por coluna', async () => {
    const user = userEvent.setup();
    const base = panel('direcao');
    const st = base.cabecalho.indexOf('Status');
    const cancelada = base.linhas[1].map((v, c) => (c === st ? 'Cancelado' : v));
    api.mockImplementation(async (action: string) =>
      action === 'login'
        ? { status: 'ok', sessao: 's', nome: 'Maria', papel: 'direcao', exp: Date.now() + 1e6 }
        : { ...base, linhas: [base.linhas[0], cancelada] },
    );
    window.history.replaceState(null, '', '/admin/matriculas');
    render(<AdminApp />);
    await user.type(screen.getByLabelText('Login'), 'maria');
    await user.type(screen.getByLabelText('Senha'), 'certa1234');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    const abas = await screen.findByRole('group', { name: 'Status' });
    expect(within(abas).getByRole('button', { name: 'Ativas 1' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.queryByRole('button', { name: /^João Ávila/ })).not.toBeInTheDocument();

    // Buscar uma cancelada estando nas ativas: a tela diz onde ela está.
    await user.type(screen.getByLabelText('Buscar'), 'joao');
    await user.click(screen.getByRole('button', { name: 'Ver nas canceladas' }));
    expect(screen.getByRole('button', { name: /^João Ávila/ })).toBeInTheDocument();

    const col = screen.getByRole('button', { name: 'Ordenar por aluno' });
    await user.click(col);
    expect(col).toHaveAccessibleName('Ordenar por aluno, crescente');
  });

  it('protocolo repetido: a cancelada não fica presa na tabela e a ficha avisa', async () => {
    const user = userEvent.setup();
    const base = panel('direcao');
    const st = base.cabecalho.indexOf('Status');
    const cancelada = base.linhas[1].map((v, c) => (c === st ? 'Cancelado' : v));
    api.mockImplementation(async (action: string) =>
      action === 'login'
        ? { status: 'ok', sessao: 's', nome: 'Maria', papel: 'direcao', exp: Date.now() + 1e6 }
        : { ...base, linhas: [base.linhas[0], cancelada, cancelada] },
    );
    window.history.replaceState(null, '', '/admin/graficos?status=Matriculado');
    render(<AdminApp />);
    await user.type(screen.getByLabelText('Login'), 'maria');
    await user.type(screen.getByLabelText('Senha'), 'certa1234');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    const tabela = await screen.findByRole('region', { name: 'Alunos' });
    const status = async (nome: string) => {
      await user.click(screen.getByLabelText('Status'));
      await user.click(screen.getByRole('option', { name: nome }));
    };
    await status('Cancelado');
    expect(within(tabela).getAllByText('João Ávila').length).toBeGreaterThan(0);
    await status('Todos');
    expect(within(tabela).queryByText('João Ávila')).not.toBeInTheDocument();

    await status('Cancelado');
    await user.click(within(tabela).getAllByRole('button', { name: 'João Ávila' })[0]);
    expect(screen.getByRole('note')).toHaveTextContent('Protocolo repetido na planilha');
  });
});

async function entrarDepois(user: ReturnType<typeof userEvent.setup>) {
  api.mockImplementation(async (action: string) =>
    action === 'login'
      ? { status: 'ok', sessao: 's', nome: 'Maria', papel: 'direcao', exp: Date.now() + 1e6 }
      : panel('direcao'),
  );
  await user.type(screen.getByLabelText('Senha'), 'certa1234');
  await user.click(screen.getByRole('button', { name: 'Entrar' }));
  await screen.findByRole('heading', { name: 'Visão geral' });
}

describe('um link só para Integrado e Subsequente', () => {
  const INT = 'https://int.teste/exec';
  const SUB = 'https://sub.teste/exec';
  /** Cada planilha com o seu aluno; `subAceita`: o login também vale na do Subsequente. */
  const ligar = (subAceita = true) => {
    FORMULARIOS.Integrado.appsScriptUrl = INT;
    FORMULARIOS.Subsequente.appsScriptUrl = SUB;
    api.mockImplementation(
      async (action: string, _body: object, sessao?: string, _f?: unknown, url?: string) => {
        if (action === 'login')
          return url === SUB && !subAceita
            ? { status: 'login_invalido' }
            : {
                status: 'ok',
                sessao: url === SUB ? 'ss' : 'si',
                nome: 'Maria',
                papel: 'direcao',
                exp: Date.now() + 1e6,
              };
        if (action === 'painel') {
          const p = panel('direcao');
          const minha = (l: string[]) => (url === SUB) === (l[7] === 'Subsequente');
          return { ...p, linhas: p.linhas.filter(minha) };
        }
        return { status: 'ok', sessao };
      },
    );
  };
  const login = async (user: ReturnType<typeof userEvent.setup>) => {
    render(<AdminApp />);
    await user.type(screen.getByLabelText('Login'), 'maria');
    await user.type(screen.getByLabelText('Senha'), 'certa1234');
    await user.click(screen.getByRole('button', { name: 'Entrar' }));
    await screen.findByRole('heading', { name: 'Visão geral' });
  };

  it('/admin entra nas duas planilhas e o seletor troca o painel (os gráficos também)', async () => {
    const user = userEvent.setup();
    ligar();
    await login(user);
    expect(api).toHaveBeenCalledWith('login', expect.anything(), undefined, fetch, INT);
    expect(api).toHaveBeenCalledWith('login', expect.anything(), undefined, fetch, SUB);
    const filtro = screen.getByRole('group', { name: 'Modalidade' });
    expect(within(filtro).getByRole('button', { name: 'Integrado' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    // Só o aluno da planilha do Integrado.
    expect(screen.getByRole('button', { name: '1 matrícula ativa' })).toBeInTheDocument();

    const nav = screen.getByRole('navigation', { name: 'Seções do painel' });
    await user.click(within(nav).getByRole('button', { name: 'Gráficos' }));
    await user.click(within(filtro).getByRole('button', { name: 'Subsequente' }));
    await waitFor(() => expect(api).toHaveBeenLastCalledWith('painel', {}, 'ss', fetch, SUB));
    // Continua na aba Gráficos, agora com a planilha do Subsequente.
    expect(await screen.findByRole('heading', { name: 'Gráficos' })).toBeInTheDocument();
    expect(localStorage.getItem('admin:modalidade')).toBe('Subsequente');
  });

  it('login que só vale numa planilha: a outra pede o login dela', async () => {
    const user = userEvent.setup();
    ligar(false);
    await login(user);
    await user.click(
      within(screen.getByRole('group', { name: 'Modalidade' })).getByRole('button', {
        name: 'Subsequente',
      }),
    );
    expect(screen.getByRole('heading', { name: 'Entrar no Subsequente' })).toBeInTheDocument();
  });
});
