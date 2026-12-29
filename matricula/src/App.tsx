import clsx from 'clsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CONFIG, periodoValido, tituloFor } from '@/config';
import { ClosedGate } from '@/components/ClosedGate';
import { FieldView } from '@/components/FieldView';
import { BrandLogo, Credit } from '@/components/Brand';
import { Icon } from '@/components/icons';
import { useTheme } from '@/hooks/useTheme';
import { hideCpf, onlyDigits } from '@/lib/cpf';
import {
  clearDraft,
  loadDraft,
  loadForm,
  loadPeriod,
  loadPreview,
  saveDraft,
  saveForm,
  savePeriod,
} from '@/lib/draft';
import { toRow } from '@/lib/row';
import {
  CONFERIDO_CHAVE,
  OUTRO,
  buildSteps,
  isStepVisible,
  isVisible,
  type Field,
  type Step,
  type Values,
} from '@/lib/schema';
import { applyForm, parseOverride } from '@/lib/formEdit';
import {
  blockedMessage,
  checkInicio,
  submitMatricula,
  warmUp,
  type Janela,
  type SubmitResult,
} from '@/lib/submit';
import { firstInvalidStep, validateStep } from '@/lib/validate';

type Phase = 'form' | 'review' | 'done';
type Sending = 'idle' | 'sending' | Exclude<SubmitResult, { status: 'ok' }>;

/** O formulário de fábrica; o editado no painel vem da planilha ao abrir (applyForm). */
const BASE = buildSteps(CONFIG);
/** "Ver como o aluno vê", aberto pelo editor do painel: usa o rascunho e não envia nada. */
const PREVIA =
  typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('previa');
/** O link já define a modalidade (Integrado ou Subsequente): ela vem marcada. */
const FIXAS: Values = { modalidade: CONFIG.modalidade };
/** Colunas da planilha que o aluno não responde. */
const fixedColumns = (periodo: string) => ({ 'Ano de ingresso': periodo });
const IDENT_FIELDS = ['aluno_cpf', 'aluno_nascimento'];

/** Chave do que já foi conferido no começo: muda se o aluno trocar CPF ou nascimento. */
const identKey = (v: Values) =>
  `${onlyDigits(String(v.aluno_cpf ?? ''))}|${String(v.aluno_nascimento ?? '').trim()}`;

/** Data e hora de agora ("26/11/2026 10:30"), caso a planilha não devolva a do envio. */
function nowStamp(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Valor legível de um campo, para a revisão. */
function display(f: Field, v: Values): string {
  const t = (id: string) => (typeof v[id] === 'string' ? (v[id] as string).trim() : '');
  if (f.kind === 'consent') return t(f.id) === 'sim' ? 'Concordo' : '';
  if (f.kind === 'grid')
    return (f.rows ?? []).map((r) => `${r}: ${t(`${f.id}:${r}`) || '—'}`).join(' · ');
  if (f.kind === 'multi') {
    const sel = Array.isArray(v[f.id]) ? (v[f.id] as string[]) : [];
    return sel.map((s) => (s === OUTRO ? `Outro: ${t(`${f.id}_outro`)}` : s)).join(', ');
  }
  const val = t(f.id);
  return f.other && val === OUTRO ? `Outro: ${t(`${f.id}_outro`)}` : val;
}

/** Baixa as respostas em CSV (quando a planilha ainda não foi ligada). */
function downloadCsv(steps: Step[], values: Values, periodo: string) {
  const { columns, row } = toRow(steps, values, fixedColumns(periodo));
  const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const csv = `\uFEFF${columns.map(esc).join(';')}\n${row.map(esc).join(';')}\n`;
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'matricula.csv';
  a.click();
  URL.revokeObjectURL(url);
}

function ThemeToggle() {
  const { theme, toggle } = useTheme();
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={theme === 'dark'}
      aria-label="Modo escuro"
      className="flex size-11 items-center justify-center rounded-full text-cream hover:bg-cream/15"
    >
      <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
    </button>
  );
}

export default function App() {
  const draft = useMemo(() => loadDraft(CONFIG.slug), []);
  /** Ano ou semestre da matrícula: o do painel (lido da planilha ao abrir) ou o padrão do código. */
  const [periodo, setPeriodo] = useState(() => {
    const salvo = loadPeriod(CONFIG.slug);
    return periodoValido(CONFIG.modalidade, salvo) ? salvo : CONFIG.periodo;
  });
  const [values, setValues] = useState<Values>({ ...draft?.values, ...FIXAS });
  /** Formulário editado no painel (JSON): o da prévia, o último guardado ou o de fábrica. */
  const [form, setForm] = useState<string | null>(() =>
    PREVIA ? loadPreview(CONFIG.slug) : (loadForm(CONFIG.slug)?.dados ?? null),
  );
  /** Sem formulário guardado, espera a planilha um pouco antes de mostrar as perguntas. */
  const [waiting, setWaiting] = useState(() => form === null && !!CONFIG.appsScriptUrl);
  const STEPS = useMemo(() => applyForm(BASE, parseOverride(form)), [form]);
  const [step, setStep] = useState(Math.min(draft?.step ?? 0, BASE.length - 1));
  const [phase, setPhase] = useState<Phase>('form');
  const [touched, setTouched] = useState<Set<string>>(new Set());
  const [showAll, setShowAll] = useState(false);
  const [returnToReview, setReturnToReview] = useState(false);
  const [sending, setSending] = useState<Sending>('idle');
  const [protocolo, setProtocolo] = useState('');
  /** Do envio, para o comprovante: data e hora e os próximos passos da escola. */
  const [recibo, setRecibo] = useState({ enviadoEm: '', proximos: '', periodo: '' });
  const [pdf, setPdf] = useState<'' | 'gerando' | 'erro'>('');
  const [confirmReset, setConfirmReset] = useState(false);
  const [checking, setChecking] = useState(false);
  /** A planilha está congestionada e o site está tentando de novo sozinho. */
  const [retrying, setRetrying] = useState(false);
  const [checkMsg, setCheckMsg] = useState('');
  /** Período de inscrição, lido ao abrir: fora dele, o formulário já abre bloqueado. */
  const [janela, setJanela] = useState<Janela | null>(null);
  /** Liberado pela escola (exceção) na tela de bloqueio. */
  const [liberado, setLiberado] = useState(false);
  const checkRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  // Etapas que valem agora (o responsável some para maiores de idade; o ensino médio só no Subsequente).
  const visible = STEPS.map((_, i) => i).filter((i) => isStepVisible(STEPS[i], values));
  const pos = Math.max(
    0,
    visible.findIndex((i) => i >= step),
  );
  const current = STEPS[visible[pos]];
  const last = visible[visible.length - 1];
  const errors = useMemo(() => validateStep(current, values), [current, values]);
  const shown = Object.fromEntries(
    Object.entries(errors).filter(([id]) => showAll || touched.has(id)),
  );

  // Acorda o script da planilha enquanto o aluno lê a primeira tela e pega o ano escolhido no painel.
  useEffect(() => {
    let alive = true;
    // Planilha lenta: depois de 8 segundos, segue com o último formulário conhecido.
    const timer = setTimeout(() => setWaiting(false), 8000);
    void warmUp(CONFIG.appsScriptUrl).then(({ periodo: p, formulario, matricula }) => {
      if (!alive) return;
      setWaiting(false);
      setJanela(matricula ?? null);
      if (formulario && !PREVIA) {
        setForm(formulario.dados);
        saveForm(CONFIG.slug, formulario);
      }
      if (!periodoValido(CONFIG.modalidade, p)) return;
      setPeriodo(p);
      savePeriod(CONFIG.slug, p);
    });
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    document.title = tituloFor(CONFIG.modalidade, periodo);
  }, [periodo]);

  useEffect(() => {
    if (phase !== 'done') saveDraft(CONFIG.slug, { values, step });
  }, [values, step, phase]);

  // Recusa na conferência do começo (ex.: fora do período): rola até o aviso (no celular ele fica abaixo da dobra).
  useEffect(() => {
    if (checkMsg) checkRef.current?.scrollIntoView?.({ block: 'center' });
  }, [checkMsg]);

  // A cada troca de etapa: volta ao topo e leva o foco ao título (leitor de tela anuncia a etapa).
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    window.scrollTo({ top: 0 });
    headingRef.current?.focus();
  }, [step, phase]);

  const onChange = (id: string, value: string | string[]) => {
    if (IDENT_FIELDS.includes(id)) setCheckMsg('');
    setValues((v) => ({ ...v, [id]: value }));
  };
  const onPatch = (patch: Values) => setValues((v) => ({ ...v, ...patch }));
  const onBlur = (id: string) => setTouched((t) => (t.has(id) ? t : new Set(t).add(id)));

  const goTo = (i: number) => {
    setStep(i);
    setShowAll(false);
    setTouched(new Set());
    setPhase('form');
  };

  /**
   * Confere, uma vez por combinação de CPF e nascimento, se a matrícula está aberta (período ou
   * exceção). A lista de aprovados não bloqueia ninguém: a coordenação vê o checklist na planilha.
   */
  const verify = async (): Promise<boolean> => {
    const key = identKey(values);
    if (PREVIA || values[CONFERIDO_CHAVE] === key) return true;
    setChecking(true);
    setCheckMsg('');
    const r = await checkInicio(
      CONFIG.appsScriptUrl,
      {
        token: CONFIG.token,
        periodo,
        cpf: String(values.aluno_cpf ?? ''),
        nascimento: String(values.aluno_nascimento ?? ''),
      },
      undefined,
      undefined,
      () => setRetrying(true),
    );
    setChecking(false);
    setRetrying(false);
    if (r.status === 'sem_configuracao') return true; // demonstração, sem planilha
    if (r.status !== 'ok') {
      setCheckMsg(blockedMessage(r));
      return false;
    }
    setValues((v) => ({ ...v, [CONFERIDO_CHAVE]: key }));
    return true;
  };

  const next = async () => {
    const ids = Object.keys(errors);
    if (ids.length) {
      setShowAll(true);
      document.getElementById(ids[0])?.focus();
      return;
    }
    if (current.id === 'identificacao' && !(await verify())) return;
    if (returnToReview) {
      setReturnToReview(false);
      setPhase('review');
      return;
    }
    if (visible[pos] === last) setPhase('review');
    else goTo(visible[pos + 1]);
  };

  const submit = async () => {
    const bad = firstInvalidStep(STEPS, values);
    if (bad >= 0) {
      goTo(bad);
      setShowAll(true);
      return;
    }
    if (PREVIA) {
      setSending({ status: 'erro', message: 'é só uma prévia: nada foi enviado' });
      return;
    }
    setSending('sending');
    const { columns, row, fieldIds } = toRow(STEPS, values, fixedColumns(periodo));
    const r = await submitMatricula(
      CONFIG.appsScriptUrl,
      {
        ids: fieldIds,
        token: CONFIG.token,
        periodo,
        cpf: String(values.aluno_cpf ?? ''),
        columns,
        row,
      },
      undefined,
      undefined,
      () => setRetrying(true),
    );
    setRetrying(false);
    if (r.status === 'ok') {
      setProtocolo(r.protocolo);
      setRecibo({ enviadoEm: r.enviadoEm || nowStamp(), proximos: r.proximos, periodo: r.periodo });
      clearDraft(CONFIG.slug);
      setPhase('done');
      setSending('idle');
    } else setSending(r);
  };

  /** Comprovante em PDF (o código do PDF só é baixado aqui, no clique). */
  const baixarComprovante = async () => {
    setPdf('gerando');
    try {
      const { downloadComprovante, fromValues, logoPng } = await import('@/lib/comprovante');
      await downloadComprovante(
        fromValues(STEPS, values, {
          cabecalho: CONFIG.cabecalho,
          ano: recibo.periodo || periodo,
          protocolo,
          enviadoEm: recibo.enviadoEm,
          proximos: recibo.proximos,
          logo: await logoPng(CONFIG.logo),
        }),
      );
      setPdf('');
    } catch {
      setPdf('erro');
    }
  };

  const reset = () => {
    clearDraft(CONFIG.slug);
    setValues(FIXAS);
    setConfirmReset(false);
    setSending('idle');
    goTo(0);
  };

  const progress = phase === 'form' ? pos / visible.length : 1;

  if (!PREVIA && janela && janela.status !== 'aberto' && !liberado && phase !== 'done')
    return (
      <div className="min-h-screen">
        <header className="paper-blue text-cream">
          <div className="mx-auto flex max-w-5xl items-center gap-4 px-5 py-8 sm:px-8">
            <img
              src={CONFIG.logo}
              alt={`Logo da ${CONFIG.escola}`}
              width={600}
              height={367}
              className="h-16 w-auto shrink-0 rounded-2xl sm:h-20"
            />
            <div className="min-w-0">
              <p className="font-display text-xl font-bold text-cream/85">{CONFIG.escola}</p>
              <h1 className="font-pixel text-4xl leading-[0.85] uppercase sm:text-6xl">
                Matrícula {periodo}{' '}
                <span className="font-display text-2xl font-bold text-pink normal-case">
                  {CONFIG.modalidade}
                </span>
              </h1>
            </div>
          </div>
        </header>
        <main className="px-5 py-10 sm:px-8">
          <ClosedGate
            janela={janela}
            periodo={periodo}
            onLiberado={(cpf, nasc) => {
              setValues((v) => ({
                ...v,
                aluno_cpf: cpf,
                aluno_nascimento: nasc,
                [CONFERIDO_CHAVE]: `${onlyDigits(cpf)}|${nasc}`,
              }));
              setLiberado(true);
            }}
          />
        </main>
        <footer className="px-5 pb-6 text-center text-fg-muted">
          <Credit className="hover:text-fg" />
        </footer>
      </div>
    );

  if (waiting)
    return (
      <div className="min-h-screen">
        <header className="paper-blue px-5 py-10 text-cream sm:px-8">
          <p className="mx-auto max-w-5xl font-display text-xl font-bold">{CONFIG.escola}</p>
        </header>
        <main className="mx-auto max-w-5xl px-5 py-12 sm:px-8">
          <p role="status" className="flex items-center gap-3 text-lg font-semibold">
            <span
              aria-hidden="true"
              className="size-5 animate-spin rounded-full border-2 border-primary border-t-transparent motion-reduce:animate-none"
            />
            Carregando o formulário…
          </p>
        </main>
      </div>
    );

  return (
    <div className="min-h-screen">
      {PREVIA && (
        <p className="bg-accent px-5 py-2 text-center text-sm font-bold text-fg">
          Prévia do rascunho do painel: é assim que o aluno vai ver. Nada é enviado.
        </p>
      )}
      <header className="paper-blue text-cream">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-5 py-3 sm:px-8">
          <BrandLogo compact />
          <ThemeToggle />
        </div>
        <div className="mx-auto flex max-w-5xl items-center gap-4 px-5 pt-2 pb-6 sm:gap-6 sm:px-8 sm:pb-8">
          <img
            src={CONFIG.logo}
            alt={`Logo da ${CONFIG.escola}`}
            width={600}
            height={367}
            className="h-20 w-auto shrink-0 rounded-2xl shadow-lg shadow-black/30 sm:h-28"
          />
          <div className="min-w-0">
            <p className="font-display text-xl font-bold text-cream/85">{CONFIG.escola}</p>
            <h1 className="font-pixel text-5xl leading-[0.85] uppercase sm:text-7xl">
              Matrícula {periodo}
              <span className="mt-2 block font-display text-2xl font-bold tracking-tight text-pink normal-case sm:text-3xl">
                {CONFIG.modalidade}
              </span>
            </h1>
          </div>
        </div>
        <div
          role="progressbar"
          aria-label="Progresso da matrícula"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
          className="h-2 bg-cream/20"
        >
          <div
            className="h-full bg-pink transition-[width] duration-300"
            style={{ width: `${progress * 100}%` }}
          />
        </div>
      </header>

      <div className="mx-auto grid max-w-5xl gap-8 px-5 py-8 sm:px-8 lg:grid-cols-[13rem_minmax(0,1fr)] lg:py-12">
        <nav aria-label="Etapas" className="hidden lg:block">
          <ol className="sticky top-6 space-y-1">
            {visible.map((i) => {
              const s = STEPS[i];
              const done = phase !== 'form' || i < visible[pos];
              const here = phase === 'form' && i === visible[pos];
              return (
                <li key={s.id}>
                  <button
                    type="button"
                    disabled={!done && !here}
                    onClick={() => goTo(i)}
                    aria-current={here ? 'step' : undefined}
                    className={clsx(
                      'flex w-full items-center gap-2.5 rounded-lg px-3 py-1.5 text-left text-sm transition-colors',
                      here
                        ? 'bg-primary font-semibold text-on-primary'
                        : done
                          ? 'hover:bg-muted'
                          : 'text-fg-muted',
                    )}
                  >
                    <span
                      className={clsx(
                        'flex size-5 shrink-0 items-center justify-center rounded-full text-[0.7rem] font-bold',
                        here
                          ? 'bg-on-primary text-primary'
                          : done
                            ? 'text-on-ok bg-ok'
                            : 'border border-fg/30',
                      )}
                    >
                      {done && !here ? (
                        <Icon name="check" size={12} strokeWidth={3} />
                      ) : (
                        visible.indexOf(i) + 1
                      )}
                    </span>
                    {s.short}
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        <main className="min-w-0">
          {phase === 'form' && (
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                if (!checking) void next();
              }}
              className="space-y-6"
            >
              <div>
                <p className="text-sm font-semibold text-fg-muted">
                  Etapa {pos + 1} de {visible.length}
                </p>
                <h2
                  ref={headingRef}
                  tabIndex={-1}
                  className="font-display text-4xl leading-tight font-extrabold outline-none"
                >
                  {current.title}
                </h2>
                {current.description && (
                  <p className="mt-2 max-w-prose leading-relaxed text-fg-muted">
                    {current.description}
                  </p>
                )}
              </div>

              <div className="space-y-5">
                {current.fields
                  .filter((f) => isVisible(f, values))
                  .map((f) => (
                    <FieldView
                      key={f.id}
                      field={f}
                      values={values}
                      error={shown[f.id]}
                      onChange={onChange}
                      onPatch={onPatch}
                      onBlur={onBlur}
                    />
                  ))}
              </div>

              <div ref={checkRef} role="status" aria-live="polite">
                {checkMsg && (
                  <p className="flex items-start gap-2 rounded-2xl border-2 border-danger/50 bg-danger/10 p-4 font-semibold">
                    <Icon name="alert" size={20} className="mt-0.5 shrink-0 text-danger" />
                    {checkMsg}
                  </p>
                )}
              </div>

              {showAll && Object.keys(errors).length > 0 && (
                <p
                  role="alert"
                  className="flex items-center gap-2 rounded-xl bg-danger/10 px-4 py-3 font-semibold text-danger"
                >
                  <Icon name="alert" size={20} />
                  Falta corrigir{' '}
                  {Object.keys(errors).length === 1
                    ? '1 campo'
                    : `${Object.keys(errors).length} campos`}{' '}
                  nesta etapa.
                </p>
              )}

              <div className="sticky bottom-0 -mx-5 flex gap-3 border-t border-fg/10 bg-bg/95 px-5 py-3 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0 sm:backdrop-blur-none">
                {pos > 0 && (
                  <button
                    type="button"
                    onClick={() => goTo(visible[pos - 1])}
                    className="inline-flex min-h-12 items-center gap-2 rounded-xl border-2 border-fg/25 px-5 font-semibold hover:border-fg"
                  >
                    <Icon name="back" size={20} />
                    Voltar
                  </button>
                )}
                <button
                  type="submit"
                  disabled={checking}
                  className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-6 font-semibold text-on-primary hover:brightness-110 disabled:opacity-60 sm:flex-none"
                >
                  {checking
                    ? retrying
                      ? 'Muita gente agora, tentando de novo…'
                      : 'Conferindo…'
                    : returnToReview
                      ? 'Voltar para a revisão'
                      : visible[pos] === last
                        ? 'Revisar'
                        : 'Continuar'}
                  <Icon name={checking ? 'refresh' : 'arrow'} size={20} />
                </button>
              </div>
            </form>
          )}

          {phase === 'review' && (
            <section aria-labelledby="revisao" className="space-y-6">
              <div>
                <h2
                  id="revisao"
                  ref={headingRef}
                  tabIndex={-1}
                  className="font-display text-4xl font-extrabold outline-none"
                >
                  Confira antes de enviar
                </h2>
                <p className="mt-2 text-fg-muted">
                  Depois de enviar, só a secretaria consegue mudar os dados.
                </p>
              </div>
              {visible.slice(1).map((i) => {
                const s = STEPS[i];
                const items = s.fields
                  .filter((f) => isVisible(f, values))
                  .map((f) => [f, display(f, values)] as const);
                return (
                  <section
                    key={s.id}
                    className="rounded-2xl border-2 border-fg/15 bg-surface p-4 sm:p-5"
                  >
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <h3 className="font-display text-2xl font-extrabold">{s.title}</h3>
                      <button
                        type="button"
                        aria-label={`Editar ${s.title}`}
                        onClick={() => {
                          goTo(i);
                          setReturnToReview(true);
                        }}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-primary hover:bg-muted"
                      >
                        <Icon name="edit" size={16} />
                        Editar
                      </button>
                    </div>
                    <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
                      {items.map(([f, val]) => (
                        <div
                          key={f.id}
                          className={clsx('min-w-0', f.kind === 'grid' && 'sm:col-span-2')}
                        >
                          <dt className="text-xs text-fg-muted">{f.label}</dt>
                          <dd className="font-medium break-words">{val || '—'}</dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                );
              })}

              <div role="status" aria-live="polite">
                {sending !== 'idle' && sending !== 'sending' && (
                  <div className="rounded-2xl border-2 border-danger/50 bg-danger/10 p-4">
                    {sending.status !== 'erro' && sending.status !== 'sem_configuracao' && (
                      <p className="font-semibold">
                        {blockedMessage(sending)} Suas respostas continuam salvas neste aparelho.
                      </p>
                    )}
                    {sending.status === 'erro' && (
                      <p className="font-semibold">
                        Não foi possível enviar agora ({sending.message}). Suas respostas estão
                        salvas: tente de novo em instantes.
                      </p>
                    )}
                    {sending.status === 'sem_configuracao' && (
                      <>
                        <p className="font-semibold">
                          Demonstração: a planilha da escola ainda não foi ligada a este formulário.
                        </p>
                        <button
                          type="button"
                          onClick={() => downloadCsv(STEPS, values, periodo)}
                          className="mt-2 font-semibold text-primary underline underline-offset-4"
                        >
                          Baixar as respostas (CSV)
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => goTo(last)}
                  className="inline-flex min-h-12 items-center gap-2 rounded-xl border-2 border-fg/25 px-5 font-semibold hover:border-fg"
                >
                  <Icon name="back" size={20} />
                  Voltar
                </button>
                <button
                  type="button"
                  onClick={() => void submit()}
                  disabled={sending === 'sending'}
                  className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-pink px-6 font-display text-xl font-extrabold text-cream disabled:opacity-60 sm:flex-none"
                >
                  <Icon name={sending === 'sending' ? 'refresh' : 'send'} size={20} />
                  {sending === 'sending'
                    ? retrying
                      ? 'Muita gente enviando agora, tentando de novo…'
                      : 'Enviando…'
                    : sending !== 'idle' && sending.status === 'erro'
                      ? 'Tentar de novo'
                      : 'Enviar matrícula'}
                </button>
              </div>
            </section>
          )}

          {phase === 'done' && (
            <section aria-labelledby="enviada" className="space-y-5 text-center">
              <span className="text-on-ok mx-auto flex size-16 items-center justify-center rounded-full bg-ok">
                <Icon name="check" size={36} strokeWidth={2.5} />
              </span>
              <h2
                id="enviada"
                ref={headingRef}
                tabIndex={-1}
                className="font-display text-4xl font-extrabold outline-none"
              >
                Matrícula enviada!
              </h2>
              <p className="text-lg">
                Protocolo <strong className="font-mono">{protocolo}</strong>
              </p>
              <p className="text-fg-muted">
                CPF {hideCpf(String(values.aluno_cpf ?? ''))}. Baixe o comprovante e guarde: ele tem
                todas as suas respostas. Se precisar corrigir algo, procure a secretaria.
              </p>
              <div className="flex flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={() => void baixarComprovante()}
                  disabled={pdf === 'gerando'}
                  className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-primary px-6 font-semibold text-on-primary hover:brightness-110 disabled:opacity-60"
                >
                  <Icon name={pdf === 'gerando' ? 'refresh' : 'download'} size={20} />
                  {pdf === 'gerando' ? 'Gerando comprovante…' : 'Baixar comprovante (PDF)'}
                </button>
                <p role="status" aria-live="polite" className="text-sm">
                  {pdf === 'erro' &&
                    'Não foi possível gerar o comprovante agora. Tente de novo ou tire um print desta tela.'}
                </p>
              </div>
              <button
                type="button"
                onClick={reset}
                className="inline-flex min-h-12 items-center gap-2 rounded-xl border-2 border-fg/25 px-5 font-semibold hover:border-fg"
              >
                Fazer outra matrícula neste aparelho
              </button>
            </section>
          )}

          {phase !== 'done' && (
            <div className="mt-10 border-t border-fg/10 pt-4 text-sm text-fg-muted">
              {confirmReset ? (
                <p className="flex flex-wrap items-center gap-3">
                  Apagar tudo o que foi preenchido neste aparelho?
                  <button
                    type="button"
                    onClick={reset}
                    className="font-semibold text-danger underline underline-offset-4"
                  >
                    Sim, apagar
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="font-semibold underline underline-offset-4"
                  >
                    Não
                  </button>
                </p>
              ) : (
                <p>
                  Suas respostas ficam salvas neste aparelho até enviar.{' '}
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    className="font-semibold underline underline-offset-4"
                  >
                    Começar de novo
                  </button>
                </p>
              )}
            </div>
          )}
        </main>
      </div>
      <footer className="px-5 pb-6 text-center text-fg-muted">
        <Credit className="hover:text-fg" />
      </footer>
    </div>
  );
}
