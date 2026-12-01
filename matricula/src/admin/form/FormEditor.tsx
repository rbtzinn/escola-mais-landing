import clsx from 'clsx';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { configFor, FORMULARIOS, type Modalidade } from '@/config';
import { Icon } from '@/components/icons';
import { api, replyMessage, type ApiReply } from '@/lib/adminApi';
import { previewKey } from '@/lib/draft';
import {
  CUSTOM_KINDS,
  PROTECTED,
  addField,
  addStep,
  applyForm,
  columnRenames,
  columnsById,
  describeChanges,
  formProblems,
  hasOptions,
  moveStep,
  normalize,
  otherModality,
  parseOverride,
  patchField,
  patchStep,
  resolveField,
  resolveStep,
  sameForm,
  type FormOverride,
  type StepPatch,
} from '@/lib/formEdit';
import { buildSteps, type Cond, type Field, type Step } from '@/lib/schema';
import { Button, Card, Notice, TextField } from '../ui';
import { IconButton, TextArea } from './parts';
import { MoveButtons, QuestionCard } from './QuestionCard';
import { RuleEditor, ruleSummary } from './RuleEditor';

interface Version {
  versao: number;
  em: string;
  por: string;
  resumo: string;
}

interface Server {
  versao: number;
  dados: string;
  historico: Version[];
}

function toServer(r: ApiReply): Server | null {
  if (r.status !== 'ok') return null;
  return {
    versao: Number(r.versao) || 0,
    dados: String(r.dados ?? ''),
    historico: (r.historico as Version[]) ?? [],
  };
}

const draftKey = (slug: string) => `admin:form-rascunho:${slug}`;

function loadDraft(slug: string): { base: number; ov: FormOverride } | null {
  try {
    const d = JSON.parse(localStorage.getItem(draftKey(slug)) ?? 'null') as {
      base: number;
      ov: unknown;
    } | null;
    const ov = d ? parseOverride(d.ov) : null;
    return d && ov ? { base: Number(d.base) || 0, ov } : null;
  } catch {
    return null;
  }
}

function store(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* sem armazenamento: o rascunho vale só enquanto a página está aberta */
  }
}

/** Editor de um formulário (Integrado ou Subsequente), na planilha dele. */
export function FormEditor({
  modalidade,
  sessao,
  onExpired,
  onPublished,
  onBack,
}: {
  modalidade: Modalidade;
  sessao: string;
  onExpired: () => void;
  /** Depois de publicar (com o painel atualizado, se for a planilha deste painel). */
  onPublished?: (r: ApiReply) => void;
  onBack: () => void;
}) {
  const { slug, appsScriptUrl: url } = FORMULARIOS[modalidade];
  const BASE = useMemo(() => buildSteps(configFor(modalidade)), [modalidade]);
  const [server, setServer] = useState<Server | null>(null);
  const [error, setError] = useState('');
  const [ov, setOvState] = useState<FormOverride>(() => normalize(BASE));
  const [base, setBase] = useState(0);
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [conflict, setConflict] = useState<{ por: string; em: string } | null>(null);
  const [restoring, setRestoring] = useState<number | null>(null);
  const [recovered, setRecovered] = useState(false);

  const call = useCallback(
    async (action: string, body: object = {}) => {
      const r = await api(action, body, sessao, fetch, url);
      if (r.status === 'sessao_expirada') onExpired();
      return r;
    },
    [sessao, url, onExpired],
  );

  const load = useCallback(async () => {
    const r = await call('formulario');
    const s = toServer(r);
    if (s) setServer(s);
    else setError(replyMessage(r));
    return s;
  }, [call]);

  useEffect(() => {
    let alive = true;
    void call('formulario').then((r) => {
      if (!alive) return;
      const s = toServer(r);
      if (!s) return setError(replyMessage(r));
      setServer(s);
      const d = loadDraft(slug);
      if (d) {
        setOvState(normalize(BASE, d.ov));
        setBase(d.base);
        setRecovered(true);
      } else {
        setOvState(normalize(BASE, parseOverride(s.dados)));
        setBase(s.versao);
      }
    });
    return () => {
      alive = false;
    };
  }, [call, slug, BASE]);

  const published = useMemo(
    () => normalize(BASE, parseOverride(server?.dados ?? '')),
    [BASE, server?.dados],
  );
  const pubSteps = useMemo(() => applyForm(BASE, published), [BASE, published]);
  const curSteps = useMemo(() => applyForm(BASE, ov), [BASE, ov]);
  const changes = useMemo(() => describeChanges(pubSteps, curSteps), [pubSteps, curSteps]);
  const problems = useMemo(() => formProblems(curSteps), [curSteps]);
  const pubCols = useMemo(() => columnsById(pubSteps), [pubSteps]);
  const curCols = useMemo(() => columnsById(curSteps), [curSteps]);
  const dirty = !!server && !sameForm(ov, published);

  /** Toda edição passa por aqui: guarda o rascunho neste aparelho. */
  const setOv = useCallback(
    (fn: (o: FormOverride) => FormOverride) => {
      setOvState((o) => {
        const next = fn(o);
        store(draftKey(slug), JSON.stringify({ base, ov: next }));
        return next;
      });
      setMsg(null);
    },
    [slug, base],
  );

  const fieldById = useMemo(
    () => new Map(curSteps.flatMap((s) => s.fields.map((f) => [f.id, f] as const))),
    [curSteps],
  );
  const labelOf = (id: string) => fieldById.get(id)?.label;
  const resolved = (id: string): Field | null => fieldById.get(id) ?? resolveField(BASE, ov, id);

  // Steps e perguntas visíveis no editor (a etapa só da outra modalidade fica de fora).
  const visibleSteps = ov.steps.filter((sp) => {
    const b = BASE.find((s) => s.id === sp.id);
    return !(b && otherModality(b, modalidade));
  });
  const liveSteps = visibleSteps.filter((s) => !s.removed);
  const removedSteps = visibleSteps.filter((s) => s.removed);

  /** Perguntas de escolha antes de um ponto (as que podem abrir uma pergunta ou etapa). */
  const controllersBefore = (stepId: string, fieldId?: string): Field[] => {
    const out: Field[] = [];
    for (const sp of liveSteps) {
      for (const id of sp.fields) {
        if (sp.id === stepId && (id === fieldId || !fieldId)) return out;
        const f = fieldById.get(id);
        if (f && hasOptions(f.kind) && f.kind !== 'grid' && !f.locked && !ov.fields[id]?.removed)
          out.push(f);
      }
      if (sp.id === stepId) return out;
    }
    return out;
  };

  const writePreview = () => store(previewKey(slug), JSON.stringify(ov));

  const publish = async (o: FormOverride, resumo: string, forcar = false) => {
    setBusy(true);
    setMsg(null);
    const after = applyForm(BASE, o);
    const r = await call('formulario_publicar', {
      dados: JSON.stringify(o),
      base,
      resumo,
      renomear: columnRenames(pubSteps, after),
      // Liga cada cabeçalho à pergunta (mudar o nome na planilha muda o texto no site).
      colunas: [...columnsById(after)],
      forcar,
    });
    setBusy(false);
    setConfirm(false);
    setRestoring(null);
    if (r.status === 'conflito') {
      setConflict({ por: String(r.por ?? ''), em: String(r.em ?? '') });
      return;
    }
    if (r.status !== 'ok') {
      setMsg({ tone: 'error', text: replyMessage(r) });
      return;
    }
    setConflict(null);
    setRecovered(false);
    store(draftKey(slug), null);
    const v = Number(r.versao) || 0;
    setServer((s) => (s ? { ...s, versao: v, dados: JSON.stringify(o) } : s));
    setBase(v);
    setOvState(o);
    setMsg({ tone: 'ok', text: `Publicado (versão ${v}). Os alunos já veem o formulário novo.` });
    void load();
    onPublished?.(r);
  };

  const discard = () => {
    store(draftKey(slug), null);
    setOvState(published);
    setBase(server?.versao ?? 0);
    setRecovered(false);
    setConflict(null);
    setOpen(null);
  };

  /** Pega a versão que está no ar e descarta o rascunho (depois de um conflito). */
  const takeLatest = async () => {
    const s = await load();
    if (!s) return;
    store(draftKey(slug), null);
    setOvState(normalize(BASE, parseOverride(s.dados)));
    setBase(s.versao);
    setConflict(null);
    setRecovered(false);
  };

  const restore = async (versao: number) => {
    setBusy(true);
    const r =
      versao === 0 ? { status: 'ok', dados: '' } : await call('formulario_versao', { versao });
    setBusy(false);
    if (r.status !== 'ok') return setMsg({ tone: 'error', text: replyMessage(r as ApiReply) });
    const o = normalize(BASE, parseOverride(String(r.dados ?? '')));
    await publish(
      o,
      versao === 0 ? 'voltou para o formulário original' : `voltou para a versão ${versao}`,
    );
  };

  if (error)
    return (
      <div className="space-y-4">
        <BackButton onBack={onBack} />
        <Notice tone="error">{error}</Notice>
      </div>
    );
  if (!server)
    return (
      <div className="space-y-4">
        <BackButton onBack={onBack} />
        <p role="status" className="font-semibold">
          Carregando o formulário {modalidade}…
        </p>
      </div>
    );

  const last = server.historico[0];

  return (
    <div className="space-y-5">
      <BackButton onBack={onBack} />

      {dirty && !confirm && (
        <button
          type="button"
          onClick={() => {
            setConfirm(true);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="fixed right-4 bottom-24 z-20 inline-flex min-h-12 items-center gap-2 rounded-full bg-primary px-5 font-semibold text-on-primary shadow-xl shadow-black/20 sm:hidden"
        >
          <Icon name="send" size={18} /> Publicar{changes.length ? ` (${changes.length})` : ''}
        </button>
      )}
      <div className="-mx-1 rounded-2xl border-2 border-fg/15 bg-surface/95 p-3 shadow-lg shadow-black/5 backdrop-blur sm:sticky sm:top-0 sm:z-10 sm:p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="font-display text-2xl font-extrabold">Formulário {modalidade}</h2>
            <p className="text-sm text-fg-muted">
              {last
                ? `Versão ${server.versao}, publicada por ${last.por} em ${last.em}.`
                : 'Formulário original (ainda sem edições publicadas).'}
            </p>
          </div>
          <Button
            variant="ghost"
            icon="search"
            onClick={() => {
              writePreview();
              window.open(`/${slug}?previa=1`, '_blank', 'noopener');
            }}
          >
            Ver como o aluno vê
          </Button>
          <Button
            icon="send"
            disabled={!dirty || busy}
            onClick={() => setConfirm((c) => !c)}
            aria-expanded={confirm}
          >
            {dirty
              ? `Publicar${changes.length ? ` (${changes.length})` : ''}`
              : 'Nada para publicar'}
          </Button>
        </div>
        {dirty && !confirm && (
          <p className="mt-2 text-sm font-semibold text-fg-muted">
            Rascunho salvo neste aparelho. Os alunos só veem depois de publicar.{' '}
            <button
              type="button"
              onClick={discard}
              className="text-primary underline underline-offset-2"
            >
              Descartar mudanças
            </button>
          </p>
        )}
        {confirm && (
          <div className="mt-3 space-y-3 border-t-2 border-fg/10 pt-3">
            <p className="font-semibold">O que muda para os alunos:</p>
            <ul className="max-h-48 list-disc space-y-1 overflow-auto pl-5 text-sm">
              {changes.map((c, i) => (
                <li key={i}>{c[0].toUpperCase() + c.slice(1)}</li>
              ))}
            </ul>
            {problems.length > 0 ? (
              <Notice tone="error">Antes de publicar, arrume: {problems.join(' ')}</Notice>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button
                  icon="check"
                  disabled={busy}
                  onClick={() => void publish(ov, changes.join('; '))}
                >
                  {busy ? 'Publicando…' : 'Sim, publicar'}
                </Button>
                <Button variant="ghost" onClick={() => setConfirm(false)}>
                  Continuar editando
                </Button>
              </div>
            )}
          </div>
        )}
      </div>

      {recovered && dirty && (
        <Notice>Seu rascunho deste aparelho foi recuperado. Publique quando terminar.</Notice>
      )}
      {conflict && (
        <div
          role="alert"
          className="space-y-3 rounded-2xl border-2 border-danger/50 bg-danger/10 p-4"
        >
          <p className="font-semibold">
            {conflict.por || 'Outra pessoa'} publicou o formulário em {conflict.em}, depois que você
            começou a editar. Publicar agora apagaria a mudança dele.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" onClick={() => void takeLatest()}>
              Ver a versão nova (descarta as minhas mudanças)
            </Button>
            <Button
              variant="danger"
              disabled={busy}
              onClick={() => void publish(ov, changes.join('; '), true)}
            >
              Publicar as minhas por cima
            </Button>
          </div>
        </div>
      )}
      <Notice tone={msg?.tone}>{msg?.text}</Notice>

      <p className="text-sm text-fg-muted">
        Clique numa pergunta para editar. O ✕ exclui (dá para restaurar depois). Perguntas com{' '}
        <Icon name="key" size={14} className="inline" /> o sistema usa: só o texto muda.
      </p>

      <ol className="space-y-6">
        {liveSteps.map((sp, si) => {
          const st = curSteps.find((s) => s.id === sp.id) ?? resolveStep(BASE, sp);
          const liveIds = sp.fields.filter((id) => !ov.fields[id]?.removed && resolved(id));
          const removed = sp.fields.filter((id) => ov.fields[id]?.removed);
          const stepOpen = open === `step:${sp.id}`;
          const locked = sp.fields.some((id) => PROTECTED.has(id));
          return (
            <li key={sp.id} className="space-y-3">
              <StepHeader
                sp={sp}
                st={st}
                n={si + 1}
                open={stepOpen}
                locked={locked}
                first={si === 0}
                last={si === liveSteps.length - 1}
                onToggle={() => setOpen(stepOpen ? null : `step:${sp.id}`)}
                setOv={setOv}
                controllers={controllersBefore(sp.id)}
                labelOf={labelOf}
                hasSystemRule={!!BASE.find((b) => b.id === sp.id && (b.when || b.showIf))}
              />
              <ul className="space-y-2.5 sm:pl-4">
                {liveIds.map((id, i) => {
                  const f = resolved(id)!;
                  const b = BASE.flatMap((s) => s.fields).find((x) => x.id === id);
                  return (
                    <QuestionCard
                      key={id}
                      field={f}
                      ov={ov}
                      setOv={setOv}
                      stepId={sp.id}
                      open={open === id}
                      onToggle={() => setOpen(open === id ? null : id)}
                      first={i === 0}
                      last={i === liveIds.length - 1}
                      controllers={controllersBefore(sp.id, id)}
                      labelOf={labelOf}
                      hasSystemRule={!!(b && (b.when || b.showIf))}
                      sheetColumn={pubCols.get(id)}
                      newColumn={curCols.get(id)}
                      dependents={curSteps
                        .flatMap((s) => s.fields)
                        .filter((x) => x.when?.field === id)}
                    />
                  );
                })}
              </ul>
              <div className="sm:pl-4">
                {adding === sp.id ? (
                  <div className="rounded-2xl border-2 border-dashed border-primary/50 p-3">
                    <p className="mb-2 font-semibold">Que tipo de pergunta?</p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {CUSTOM_KINDS.map((k) => (
                        <button
                          key={k.kind}
                          type="button"
                          onClick={() => {
                            const [next, id] = addField(ov, sp.id, k.kind);
                            setOv(() => next);
                            setAdding(null);
                            setTimeout(() => {
                              setOpen(id);
                              document.getElementById(`q-${id}-label`)?.focus();
                            });
                          }}
                          className="rounded-xl border-2 border-fg/15 p-3 text-left hover:border-primary"
                        >
                          <span className="block font-semibold">{k.label}</span>
                          <span className="block text-sm text-fg-muted">{k.hint}</span>
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => setAdding(null)}
                      className="mt-2 min-h-11 px-2 font-semibold text-fg-muted"
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setAdding(sp.id)}
                    className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 font-semibold text-primary hover:bg-primary/10"
                  >
                    <Icon name="plus" size={18} /> Pergunta em “{st.title}”
                  </button>
                )}
                {removed.length > 0 && (
                  <Removed
                    title={`Excluídas desta etapa (${removed.length})`}
                    items={removed.map((id) => ({
                      id,
                      label: resolveField(BASE, ov, id)?.label || 'Pergunta sem texto',
                    }))}
                    onRestore={(id) => setOv((o) => patchField(o, id, { removed: false }))}
                  />
                )}
              </div>
            </li>
          );
        })}
      </ol>

      <div className="space-y-3">
        <Button
          variant="ghost"
          icon="plus"
          onClick={() => {
            const [next, id] = addStep(ov, liveSteps.at(-1)?.id ?? '');
            setOv(() => next);
            setOpen(`step:${id}`);
          }}
        >
          Nova etapa
        </Button>
        {removedSteps.length > 0 && (
          <Removed
            title={`Etapas excluídas (${removedSteps.length})`}
            items={removedSteps.map((sp) => ({ id: sp.id, label: resolveStep(BASE, sp).title }))}
            onRestore={(id) => setOv((o) => patchStep(o, id, { removed: false }))}
          />
        )}
      </div>

      <Card title="Histórico">
        <p className="-mt-1 mb-3 text-sm text-fg-muted">
          Cada publicação fica com quem fez, quando e o que mudou. Voltar a uma versão publica ela
          de novo (as respostas já enviadas não mudam).
        </p>
        {server.historico.length === 0 ? (
          <p className="text-fg-muted">Nenhuma edição publicada ainda.</p>
        ) : (
          <ol className="divide-y-2 divide-fg/10">
            {server.historico.map((h, i) => (
              <li key={h.versao} className="py-3">
                <p className="font-semibold">
                  Versão {h.versao} · {h.por}{' '}
                  <span className="font-normal text-fg-muted">· {h.em}</span>
                  {i === 0 && (
                    <span className="ml-2 rounded-full bg-ok px-2 py-0.5 text-xs font-bold text-cream">
                      no ar
                    </span>
                  )}
                </p>
                <p className="text-sm break-words text-fg-muted">{h.resumo}</p>
                {i > 0 && (
                  <RestoreButton
                    label={`Voltar para a versão ${h.versao}`}
                    asking={restoring === h.versao}
                    busy={busy}
                    onAsk={() => setRestoring(h.versao)}
                    onCancel={() => setRestoring(null)}
                    onConfirm={() => void restore(h.versao)}
                  />
                )}
              </li>
            ))}
          </ol>
        )}
        {server.versao > 0 && (
          <div className="mt-3 border-t-2 border-fg/10 pt-3">
            <RestoreButton
              label="Voltar ao formulário original"
              asking={restoring === 0}
              busy={busy}
              onAsk={() => setRestoring(0)}
              onCancel={() => setRestoring(null)}
              onConfirm={() => void restore(0)}
            />
          </div>
        )}
      </Card>
    </div>
  );
}

function BackButton({ onBack }: { onBack: () => void }) {
  return (
    <button
      type="button"
      onClick={onBack}
      className="inline-flex min-h-11 items-center gap-2 rounded-xl px-2 font-semibold text-primary hover:bg-primary/10"
    >
      <Icon name="back" size={18} /> Formulários
    </button>
  );
}

function RestoreButton({
  label,
  asking,
  busy,
  onAsk,
  onCancel,
  onConfirm,
}: {
  label: string;
  asking: boolean;
  busy: boolean;
  onAsk: () => void;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (!asking)
    return (
      <button
        type="button"
        onClick={onAsk}
        className="mt-1 inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-primary"
      >
        <Icon name="refresh" size={16} /> {label}
      </button>
    );
  return (
    <span className="mt-2 flex flex-wrap items-center gap-2">
      <span className="text-sm font-semibold">Publica na hora para os alunos. Continuar?</span>
      <Button disabled={busy} onClick={onConfirm}>
        {busy ? 'Voltando…' : 'Sim, voltar'}
      </Button>
      <Button variant="ghost" onClick={onCancel}>
        Não
      </Button>
    </span>
  );
}

function Removed({
  title,
  items,
  onRestore,
}: {
  title: string;
  items: { id: string; label: string }[];
  onRestore: (id: string) => void;
}) {
  return (
    <details className="mt-2 rounded-xl border-2 border-dashed border-fg/20 px-3 py-2">
      <summary className="min-h-10 cursor-pointer py-2 font-semibold text-fg-muted">
        {title}
      </summary>
      <ul className="space-y-1 pb-2">
        {items.map((it) => (
          <li key={it.id} className="flex items-center justify-between gap-3">
            <span className="min-w-0 break-words text-fg-muted line-through">{it.label}</span>
            <button
              type="button"
              onClick={() => onRestore(it.id)}
              className="min-h-10 shrink-0 rounded-xl px-3 font-semibold text-primary hover:bg-primary/10"
            >
              Restaurar
            </button>
          </li>
        ))}
      </ul>
    </details>
  );
}

function StepHeader({
  sp,
  st,
  n,
  open,
  locked,
  first,
  last,
  onToggle,
  setOv,
  controllers,
  labelOf,
  hasSystemRule,
}: {
  sp: StepPatch;
  st: Step;
  n: number;
  open: boolean;
  locked: boolean;
  first: boolean;
  last: boolean;
  onToggle: () => void;
  setOv: (fn: (o: FormOverride) => FormOverride) => void;
  controllers: Field[];
  labelOf: (id: string) => string | undefined;
  hasSystemRule: boolean;
}) {
  const set = (p: Partial<StepPatch>) => setOv((o) => patchStep(o, sp.id, p));
  const id = `e-${sp.id}`;
  return (
    <div
      className={clsx(
        'rounded-2xl border-2 bg-muted/60',
        open ? 'border-primary' : 'border-transparent',
      )}
    >
      <div className="flex items-start gap-1 p-1.5">
        <button
          type="button"
          aria-expanded={open}
          onClick={onToggle}
          className="min-w-0 flex-1 rounded-xl px-2.5 py-2 text-left"
        >
          <span className="text-xs font-bold text-fg-muted uppercase">Etapa {n}</span>
          <span className="block font-display text-xl font-extrabold break-words">
            {st.title || <em className="text-danger">Etapa sem título</em>}
          </span>
          {st.description && (
            <span className="mt-0.5 block text-sm text-fg-muted">{st.description}</span>
          )}
          {(st.when || st.showIf) && (
            <span className="mt-0.5 block text-sm text-fg-muted">{ruleSummary(st, labelOf)}</span>
          )}
        </button>
        <IconButton icon="edit" label={`Editar a etapa “${st.title}”`} onClick={onToggle} />
        {!locked && (
          <IconButton
            icon="close"
            tone="danger"
            label={`Excluir a etapa “${st.title}”`}
            onClick={() => set({ removed: true })}
          />
        )}
      </div>
      {open && (
        <div className="space-y-4 border-t-2 border-fg/10 px-4 pt-4 pb-4">
          <div className="grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <TextField
              id={`${id}-title`}
              label="Título da etapa"
              value={st.title}
              onChange={(title) => set({ title })}
            />
            <TextField
              id={`${id}-short`}
              label="Nome curto (barra de etapas)"
              value={st.short}
              onChange={(short) => set({ short })}
            />
          </div>
          <TextArea
            id={`${id}-desc`}
            label="Texto de apoio (embaixo do título)"
            value={st.description ?? ''}
            onChange={(description) => set({ description })}
          />
          <RuleEditor
            id={id}
            what="esta etapa"
            item={st}
            overridden={sp.show !== undefined}
            hasSystemRule={hasSystemRule}
            controllers={controllers}
            labelOf={labelOf}
            onChange={(show: Cond | null | undefined) =>
              setOv((o) => ({
                ...o,
                steps: o.steps.map((s) => {
                  if (s.id !== sp.id) return s;
                  const next = { ...s };
                  if (show === undefined) delete next.show;
                  else next.show = show;
                  return next;
                }),
              }))
            }
          />
          {locked && (
            <p className="text-sm text-fg-muted">
              Esta etapa tem perguntas que o sistema usa: não dá para excluir.
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2 border-t-2 border-fg/10 pt-3">
            <MoveButtons
              label={st.title}
              first={first}
              last={last}
              onMove={(dir) => setOv((o) => moveStep(o, sp.id, dir))}
            />
            <span className="flex-1" />
            <Button icon="check" onClick={onToggle}>
              Pronto
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
