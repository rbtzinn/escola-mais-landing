import clsx from 'clsx';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { configFor, FORMULARIOS, type Modalidade } from '@/config';
import { BrandLogo } from '@/components/Brand';
import { Icon } from '@/components/icons';
import {
  api,
  clearSession,
  loadSession,
  replyMessage,
  saveSession,
  type ApiReply,
  type Session,
} from '@/lib/adminApi';
import { stats, toRecords, type Rec } from '@/lib/adminData';
import { downloadDiploma, fillFromSaved } from '@/lib/diploma';
import { withDefaults } from '@/lib/diplomaConfig';
import { buildSteps } from '@/lib/schema';
import { warmUp } from '@/lib/submit';
import { Approved } from './Approved';
import { DiplomaSettings } from './DiplomaSettings';
import { EnrollmentYear } from './EnrollmentYear';
import { Exceptions } from './Exceptions';
import { Login } from './Login';
import { Overview } from './Overview';
import { NextSteps } from './NextSteps';
import { Period } from './Period';
import { StudentSheet, type SheetTab } from './StudentSheet';
import { Students } from './Students';
import type { PanelData } from './types';
import { BottomNav, MoreSheet, Sidebar, TopBar, type NavTab } from './Shell';
import { Charts } from './Charts';
import { FilterBar } from './FilterBar';
import { filterRecs, type Filters } from '@/lib/charts';
import { Notice, ThemeToggle } from './ui';
import { Users } from './Users';
import { FormTab } from './form/FormTab';
import { applyForm, parseOverride } from '@/lib/formEdit';
import { PanelConfig } from './panelConfig';
import {
  adminPath,
  filterQuery,
  parseAdminPath,
  parseFilters,
  type AdminRoute,
  type Tab,
} from './routes';

const MODALIDADES: Modalidade[] = ['Integrado', 'Subsequente'];
const MODALIDADE_KEY = 'admin:modalidade';

/**
 * Modalidade aberta ao entrar: a do endereço antigo (/integrado/admin, /subsequente/admin) ou a
 * última escolhida no /admin.
 */
function initialModalidade(path = window.location.pathname): Modalidade {
  const m = /^\/(integrado|subsequente)\//i.exec(path)?.[1]?.toLowerCase();
  if (m) return m === 'subsequente' ? 'Subsequente' : 'Integrado';
  try {
    const saved = localStorage.getItem(MODALIDADE_KEY);
    if (saved === 'Integrado' || saved === 'Subsequente') return saved;
  } catch {
    /* sem armazenamento */
  }
  return 'Integrado';
}

type Sessions = Record<Modalidade, Session | null>;
const loadSessions = (): Sessions => ({
  Integrado: loadSession(Date.now(), FORMULARIOS.Integrado.slug),
  Subsequente: loadSession(Date.now(), FORMULARIOS.Subsequente.slug),
});

const TABS: (NavTab<Tab> & { direcao?: boolean })[] = [
  { id: 'geral', label: 'Visão geral', icon: 'chart', bar: true },
  {
    id: 'graficos',
    label: 'Gráficos',
    icon: 'pin',
    bar: true,
    hint: 'Onde moram, distância e perfil',
  },
  { id: 'alunos', label: 'Matrículas', icon: 'users', bar: true },
  {
    id: 'periodo',
    label: 'Período',
    icon: 'calendar',
    hint: 'Ano da matrícula e quando o formulário abre',
  },
  {
    id: 'formulario',
    label: 'Formulário',
    icon: 'edit',
    direcao: true,
    hint: 'Editar as perguntas dos dois formulários',
  },
  {
    id: 'excecoes',
    label: 'Exceções',
    icon: 'shield',
    direcao: true,
    hint: 'Liberar um aluno fora do período',
  },
  {
    id: 'aprovados',
    label: 'Aprovados',
    icon: 'file',
    direcao: true,
    hint: 'Lista para conferir na matrícula',
  },
  { id: 'diploma', label: 'Diploma', icon: 'school', direcao: true, bar: true },
  { id: 'usuarios', label: 'Usuários', icon: 'user', direcao: true, hint: 'Quem entra no painel' },
];

export default function AdminApp() {
  /** Um painel só para as duas modalidades: cada uma tem a sua planilha e a sua sessão. */
  const [modalidade, setModalidade] = useState<Modalidade>(() => initialModalidade());
  const [sessions, setSessions] = useState<Sessions>(loadSessions);
  const cfg = useMemo(() => configFor(modalidade), [modalidade]);
  const url = cfg.appsScriptUrl;
  const session = sessions[modalidade];
  /** Sessão de qualquer uma das duas: com ela, o painel já aparece (e pede o login da outra). */
  const anySession = session ?? sessions.Integrado ?? sessions.Subsequente;
  const [data, setData] = useState<PanelData | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(() => !!session);
  /** Aba e formulário abertos vêm do endereço (/admin/graficos, /admin/formularios/...). */
  const [route, setRoute] = useState<AdminRoute>(() => parseAdminPath(window.location.pathname));
  const tab = route.tab;
  /** Filtros dos gráficos (?bairro=...&sexo=...): valem para gráficos, visão geral e matrículas. */
  const [filtros, setFiltros] = useState<Filters>(() => parseFilters(window.location.search));
  useEffect(() => {
    const onPop = () => {
      setRoute(parseAdminPath(window.location.pathname));
      setFiltros(parseFilters(window.location.search));
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  /** Vai para a aba (e troca os filtros, se vierem); sem filtros novos, mantém os do endereço. */
  const go = useCallback((next: AdminRoute, f?: Filters, replace = false) => {
    const keep = f ?? parseFilters(window.location.search);
    const url = adminPath(next, window.location.pathname) + filterQuery(keep);
    // Digitar na busca troca o endereço sem encher o histórico (o voltar não volta letra a letra).
    if (url !== window.location.pathname + window.location.search)
      window.history[replace ? 'replaceState' : 'pushState'](null, '', url);
    setRoute(next);
    setFiltros(keep);
  }, []);
  const setFilter = (f: Filters, replace = false) => go(route, f, replace);
  const [open, setOpen] = useState<string | null>(null);
  const [aba, setAba] = useState<SheetTab>('matricula');
  const openSheet = (id: string, tab: SheetTab = 'matricula') => {
    setAba(tab);
    setOpen(id);
  };
  const [more, setMore] = useState(false);
  /** Ano ou semestre escolhido no painel ('' = o mais novo). */
  const [periodo, setPeriodo] = useState('');

  /** Sai das duas planilhas. */
  const logout = useCallback((message = '') => {
    for (const m of MODALIDADES) clearSession(FORMULARIOS[m].slug);
    setMore(false);
    setSessions({ Integrado: null, Subsequente: null });
    setData(null);
    setError(message);
  }, []);

  /** A sessão desta planilha acabou: só ela pede login de novo. */
  const expire = useCallback(
    (message: string) => {
      clearSession(cfg.slug);
      setSessions((all) => ({ ...all, [modalidade]: null }));
      setData(null);
      setLoading(false);
      setError(message);
    },
    [cfg.slug, modalidade],
  );

  const pickModalidade = (m: Modalidade) => {
    if (m === modalidade) return;
    try {
      localStorage.setItem(MODALIDADE_KEY, m);
    } catch {
      /* sem armazenamento */
    }
    // A aba Formulário pode ter entrado na outra planilha: relê as sessões guardadas.
    const all = loadSessions();
    setSessions(all);
    setModalidade(m);
    setData(null);
    setPeriodo('');
    setOpen(null);
    setError('');
    setLoading(!!all[m]);
  };

  /** Aplica a resposta do pedido "painel". */
  const applyPanel = useCallback(
    (r: ApiReply) => {
      setLoading(false);
      if (r.status === 'ok') {
        setData(r as unknown as PanelData);
        setError('');
      } else if (r.status === 'sessao_expirada') expire(replyMessage(r));
      else setError(replyMessage(r));
    },
    [expire],
  );

  const load = useCallback(
    async (s: Session) => {
      setLoading(true);
      applyPanel(await api('painel', periodo ? { periodo } : {}, s.sessao, fetch, url));
    },
    [applyPanel, periodo, url],
  );

  // Sem sessão guardada, o login vem primeiro: acorda o script enquanto a pessoa digita a senha.
  useEffect(() => {
    if (anySession) return;
    for (const m of MODALIDADES) {
      if (FORMULARIOS[m].appsScriptUrl) void warmUp(FORMULARIOS[m].appsScriptUrl);
    }
    // Só na primeira vez: depois do login não precisa mais.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!session) return;
    let alive = true;
    void api('painel', periodo ? { periodo } : {}, session.sessao, fetch, url).then((r) => {
      if (alive) applyPanel(r);
    });
    return () => {
      alive = false;
    };
  }, [session, applyPanel, periodo, url]);

  const run = useCallback(
    async (action: string, body: object): Promise<ApiReply> => {
      if (!session) return { status: 'sessao_expirada' };
      // As ações valem para a aba do período que está aberto no painel.
      const r = await api(
        action,
        { periodo: data?.periodo_aba, ...body },
        session.sessao,
        fetch,
        url,
      );
      if (r.status === 'sessao_expirada') expire(replyMessage(r));
      else if (r.status === 'ok') {
        // O script devolve o painel já atualizado na própria resposta (uma viagem só). Se vier
        // sem ele (script antigo), pede de novo como antes.
        if (r.painel && typeof r.painel === 'object') applyPanel(r.painel as ApiReply);
        else await load(session);
      }
      return r;
    },
    [session, load, expire, applyPanel, data?.periodo_aba, url],
  );

  const recs = useMemo(() => (data ? toRecords(data.cabecalho, data.linhas) : []), [data]);
  const shown = useMemo(
    () => (data ? filterRecs(data.cabecalho, recs, filtros) : []),
    [data, recs, filtros],
  );
  const st = useMemo(() => stats(shown), [shown]);
  const diploma = useMemo(() => withDefaults(data?.diploma, cfg.cursos), [data, cfg]);
  const registros = useMemo(() => {
    const i = data?.cabecalho.indexOf('Registro escolar') ?? -1;
    return i >= 0 ? recs.map((r) => String(r.row[i] ?? '')) : [];
  }, [data, recs]);
  const direcao = session?.papel === 'direcao';
  const tabs = TABS.filter((t) => !t.direcao || direcao);
  const current = tabs.some((t) => t.id === tab) ? tab : 'geral';
  // Diploma, ficha e comprovante seguem as perguntas publicadas na aba Formulário.
  const formDados = data?.formulario?.dados;
  // O formulário de fábrica da modalidade; o editado (aba Formulário) vem da planilha com o painel.
  const base = useMemo(() => buildSteps(cfg), [cfg]);
  const STEPS = useMemo(() => applyForm(base, parseOverride(formDados)), [base, formDados]);
  const openRec: Rec | undefined = recs.find((r) => r.id === open);
  const [abaLista, setAbaLista] = useState<string>();
  const select = (t: Tab, lista?: string) => {
    setAbaLista(lista);
    go({ tab: t, form: null });
    window.scrollTo({ top: 0 });
  };

  const login = (m: Modalidade, s: Session) => {
    saveSession(s, FORMULARIOS[m].slug);
    setSessions((all) => ({ ...all, [m]: s }));
    setError('');
    if (m === modalidade) setLoading(true);
  };
  // No login de entrada, tenta as planilhas ligadas ao site (as duas, normalmente).
  const ligadas = MODALIDADES.filter((m) => FORMULARIOS[m].appsScriptUrl);
  const entrada = ligadas.length ? ligadas : [modalidade];

  return (
    <PanelConfig.Provider value={cfg}>
      <div
        className={clsx('min-h-dvh', anySession && 'lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]')}
      >
        {anySession && (
          <Sidebar
            tabs={tabs}
            current={current}
            onSelect={select}
            session={anySession}
            onLogout={() => logout()}
          />
        )}
        <div className="min-w-0">
          <TopBar>{!anySession && <ThemeToggle />}</TopBar>
          {!anySession && (
            <header className="paper-blue hidden text-cream lg:block">
              <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-8 py-4">
                <BrandLogo />
                <ThemeToggle />
              </div>
            </header>
          )}
          <main
            className={clsx(
              'mx-auto px-4 py-5',
              // Visão geral, Gráficos e Matrículas usam a largura toda; as outras abas são de leitura e campos.
              anySession && (current === 'geral' || current === 'graficos' || current === 'alunos')
                ? 'space-y-4 sm:px-6'
                : 'max-w-5xl space-y-5 sm:px-8 sm:py-8',
              anySession && 'pb-[calc(var(--nav-space)+1.5rem)] lg:pb-10',
            )}
          >
            {anySession && <ModalidadePicker value={modalidade} onPick={pickModalidade} />}
            {!anySession ? (
              <>
                <Notice tone="error">{error}</Notice>
                <Login
                  urls={entrada.map((m) => FORMULARIOS[m].appsScriptUrl)}
                  onLogin={(s, i) => login(entrada[i], s)}
                />
              </>
            ) : !session ? (
              <div className="space-y-4">
                <Notice tone="error">{error}</Notice>
                <p className="mx-auto max-w-sm text-sm text-fg-muted">
                  O {modalidade} fica na planilha dele, com os usuários de lá. Entre uma vez com o
                  seu login daquela planilha.
                </p>
                <Login
                  key={modalidade}
                  url={url}
                  title={`Entrar no ${modalidade}`}
                  onLogin={(s) => login(modalidade, s)}
                />
              </div>
            ) : !data ? (
              <div className="space-y-4">
                <Notice tone="error">{error}</Notice>
                <p className="flex items-center gap-2 text-fg-muted" role="status">
                  {loading && (
                    <Icon name="refresh" size={18} className="motion-safe:animate-spin" />
                  )}
                  {loading ? 'Carregando a planilha…' : ''}
                </p>
                {!loading && error && (
                  <button
                    type="button"
                    onClick={() => void load(session)}
                    className="font-semibold text-primary underline underline-offset-4"
                  >
                    Tentar de novo
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h1 className="font-display text-4xl font-extrabold">
                    {tabs.find((t) => t.id === current)?.label}
                  </h1>
                  <button
                    type="button"
                    onClick={() => void load(session)}
                    disabled={loading}
                    aria-label={loading ? 'Atualizando' : 'Atualizar'}
                    className="inline-flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-xl px-3 font-semibold text-primary hover:bg-muted disabled:opacity-60"
                  >
                    <Icon
                      name="refresh"
                      size={18}
                      className={clsx(loading && 'motion-safe:animate-spin')}
                    />
                    <span className="max-sm:sr-only" aria-hidden="true">
                      {loading ? 'Atualizando…' : 'Atualizar'}
                    </span>
                  </button>
                </div>
                <Notice tone="error">{error}</Notice>
                {(current === 'geral' || current === 'graficos' || current === 'alunos') &&
                  (data.periodos?.length ?? 0) > 1 && (
                    <PeriodPicker
                      periodos={data.periodos ?? []}
                      atual={data.periodo_aba ?? ''}
                      disabled={loading}
                      onPick={(p) => {
                        setLoading(true);
                        setPeriodo(p === data.periodos?.[0] ? '' : p);
                      }}
                    />
                  )}
                {(current === 'geral' || current === 'graficos' || current === 'alunos') && (
                  <FilterBar
                    filters={filtros}
                    shown={shown.filter((r) => r.status !== 'Cancelado').length}
                    total={recs.filter((r) => r.status !== 'Cancelado').length}
                    canceladas={shown.filter((r) => r.status === 'Cancelado').length}
                    dica={current === 'graficos' ? 'Clique em um gráfico para filtrar.' : undefined}
                    onRemove={(d) => setFilter({ ...filtros, [d]: undefined })}
                    onClear={() => setFilter({})}
                  />
                )}
                {current === 'graficos' && (
                  <Charts
                    header={data.cabecalho}
                    recs={recs}
                    locais={data.locais ?? {}}
                    comparativo={data.comparativo ?? []}
                    periodo={data.periodo_aba ?? ''}
                    filters={filtros}
                    onFilter={(d, v, replace) => setFilter({ ...filtros, [d]: v }, replace)}
                    onOpen={(r) => openSheet(r.id)}
                  />
                )}
                {current === 'geral' && (
                  <Overview
                    stats={st}
                    recs={shown}
                    onOpen={(r) => openSheet(r.id)}
                    onList={(status) => select('alunos', status)}
                  />
                )}
                {current === 'alunos' && (
                  <Students
                    recs={shown}
                    abaInicial={abaLista}
                    header={data.cabecalho}
                    onOpen={(r) => openSheet(r.id)}
                    onDiploma={async (r) => {
                      const fill = fillFromSaved(STEPS, data.cabecalho, r.row, r.cpf, diploma);
                      // Falta algo (ex.: SISTEC)? A ficha abre mostrando o quê.
                      if (fill.missing.length) return openSheet(r.id, 'diploma');
                      try {
                        await downloadDiploma(fill, fill.values.nome || r.nome);
                      } catch (e) {
                        setError(
                          e instanceof Error ? e.message : 'Não foi possível gerar o diploma.',
                        );
                      }
                    }}
                  />
                )}
                {current === 'periodo' && (
                  <div className="space-y-6">
                    <EnrollmentYear atual={data.periodo_matricula ?? ''} run={run} />
                    {direcao && (
                      <>
                        <Period
                          key={`${data.periodo.inicio}|${data.periodo.fim}`}
                          periodo={data.periodo}
                          hoje={data.hoje}
                          run={run}
                        />
                        <NextSteps
                          key={data.proximos ?? ''}
                          texto={data.proximos ?? ''}
                          run={run}
                        />
                      </>
                    )}
                  </div>
                )}
                {current === 'formulario' && session && (
                  <FormTab
                    session={session}
                    chosen={route.form}
                    onChoose={(form) => go({ tab: 'formulario', form })}
                    onExpired={() => logout('Sua sessão acabou. Entre de novo.')}
                    onPublished={(r) => {
                      if (r.painel && typeof r.painel === 'object')
                        applyPanel(r.painel as ApiReply);
                    }}
                  />
                )}
                {current === 'excecoes' && (
                  <Exceptions list={data.excecoes ?? []} hoje={data.hoje} run={run} />
                )}
                {current === 'aprovados' && <Approved list={data.aprovados ?? []} run={run} />}
                {current === 'diploma' && (
                  <DiplomaSettings
                    key={JSON.stringify(data.diploma ?? null)}
                    cfg={diploma}
                    run={run}
                  />
                )}
                {current === 'usuarios' && <Users list={data.usuarios ?? []} run={run} />}
              </>
            )}
          </main>
        </div>

        {anySession && (
          <BottomNav
            tabs={tabs}
            current={current}
            onSelect={select}
            onMore={() => setMore(true)}
            moreOpen={more}
          />
        )}
        {anySession && more && (
          <MoreSheet
            tabs={tabs}
            current={current}
            onSelect={select}
            onClose={() => setMore(false)}
            session={anySession}
            onLogout={() => logout()}
          />
        )}

        {openRec && data && (
          <StudentSheet
            key={openRec.id}
            rec={openRec}
            aba={aba}
            header={data.cabecalho}
            steps={STEPS}
            run={run}
            onClose={() => setOpen(null)}
            diploma={diploma}
            registrosUsados={registros}
            proximos={data.proximos ?? ''}
            repetidos={recs.filter((r) => r.protocolo === openRec.protocolo && r.id !== openRec.id)}
            liberado={(data.liberados ?? []).includes(openRec.protocolo)}
          />
        )}
      </div>
    </PanelConfig.Provider>
  );
}

/** Integrado ou Subsequente: cada um é uma planilha; o painel todo (e os gráficos) segue a escolha. */
function ModalidadePicker({
  value,
  onPick,
}: {
  value: Modalidade;
  onPick: (m: Modalidade) => void;
}) {
  return (
    <div role="group" aria-label="Modalidade" className="flex flex-wrap items-center gap-2">
      <span className="text-sm font-semibold text-fg-muted">Modalidade:</span>
      {MODALIDADES.map((m) => (
        <button
          key={m}
          type="button"
          aria-pressed={m === value}
          onClick={() => onPick(m)}
          className={clsx(
            'min-h-11 rounded-xl border-2 px-4 font-semibold transition',
            m === value
              ? 'border-primary bg-primary text-on-primary'
              : 'border-fg/25 hover:border-fg',
          )}
        >
          {m}
        </button>
      ))}
    </div>
  );
}

/** Botões para trocar o ano ou semestre mostrado (abas da planilha). */
function PeriodPicker({
  periodos,
  atual,
  disabled,
  onPick,
}: {
  periodos: string[];
  atual: string;
  disabled: boolean;
  onPick: (p: string) => void;
}) {
  return (
    <div role="group" aria-label="Ano ou semestre" className="flex flex-wrap items-center gap-2">
      <span className="text-sm font-semibold text-fg-muted">Ano/semestre:</span>
      {periodos.map((p) => (
        <button
          key={p}
          type="button"
          aria-pressed={p === atual}
          disabled={disabled}
          onClick={() => onPick(p)}
          className={clsx(
            'min-h-11 rounded-xl border-2 px-4 font-semibold tabular-nums transition disabled:opacity-60',
            p === atual
              ? 'border-primary bg-primary text-on-primary'
              : 'border-fg/25 hover:border-fg',
          )}
        >
          {p}
        </button>
      ))}
    </div>
  );
}
