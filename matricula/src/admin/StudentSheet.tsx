import clsx from 'clsx';
import { useRef, useState, type KeyboardEvent } from 'react';
import { Icon } from '@/components/icons';
import { FieldLabel, fieldClasses } from '@/components/ui/Field';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { replyMessage } from '@/lib/adminApi';
import { STATUS, ficha, type Rec } from '@/lib/adminData';
import type { DiplomaConfig } from '@/lib/diplomaConfig';
import type { Step } from '@/lib/schema';
import { DiplomaSection } from './DiplomaSection';
import { ReceiptButton } from './ReceiptButton';
import type { Run } from './types';
import { Button, Notice, StatusBadge } from './ui';

const ABAS = [
  { id: 'matricula', label: 'Matrícula' },
  { id: 'diploma', label: 'Diploma' },
  { id: 'dados', label: 'Dados' },
] as const;
export type SheetTab = (typeof ABAS)[number]['id'];

function Dados({ items }: { items: { label: string; value: string }[] }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
      {items.map((it) => (
        <div key={it.label} className="min-w-0">
          <dt className="text-xs text-fg-muted">{it.label}</dt>
          <dd className="font-medium break-words">{it.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Ficha do aluno num painel lateral (sem <dialog>), em abas: matrícula, diploma e dados. */
export function StudentSheet({
  rec,
  aba: inicial = 'matricula',
  header,
  steps,
  run,
  onClose,
  diploma,
  registrosUsados,
  proximos = '',
  liberado = false,
  repetidos = [],
}: {
  rec: Rec;
  /** Aba que abre primeiro. */
  aba?: SheetTab;
  header: string[];
  steps: Step[];
  run: Run;
  onClose: () => void;
  diploma: DiplomaConfig;
  registrosUsados: string[];
  /** Próximos passos do comprovante (aba Período). */
  proximos?: string;
  /** Cancelada cujo CPF já foi liberado para mandar o formulário de novo. */
  liberado?: boolean;
  /** Outras linhas da planilha com o mesmo protocolo (não deveria haver). */
  repetidos?: Rec[];
}) {
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(ref, true, onClose);
  const [aba, setAba] = useState<SheetTab>(inicial);
  const [status, setStatus] = useState(rec.status);
  const [obs, setObs] = useState(rec.observacao);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const changed = status !== rec.status || obs.trim() !== rec.observacao;
  const sections = ficha(steps, header, rec.row);
  const matricula = sections.find((s) => s.title === 'Matrícula')?.items ?? [];
  if (rec.alteradoPor)
    matricula.push({
      label: 'Última mudança de status',
      value: `${rec.alteradoPor}, ${rec.alteradoEm}`,
    });

  const onTabKey = (e: KeyboardEvent) => {
    const i = ABAS.findIndex((t) => t.id === aba);
    const to = {
      ArrowRight: (i + 1) % ABAS.length,
      ArrowLeft: (i + ABAS.length - 1) % ABAS.length,
      Home: 0,
      End: ABAS.length - 1,
    }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    setAba(ABAS[to].id);
    document.getElementById(`ficha-aba-${ABAS[to].id}`)?.focus();
  };
  const painel = (id: SheetTab) => ({
    id: `ficha-${id}`,
    role: 'tabpanel',
    'aria-labelledby': `ficha-aba-${id}`,
    hidden: aba !== id,
  });

  const save = async () => {
    if (status !== 'Matriculado' && !obs.trim()) {
      setMsg({
        tone: 'error',
        text:
          status === 'Pendente'
            ? 'Escreva o motivo da pendência.'
            : 'Escreva o motivo do cancelamento.',
      });
      document.getElementById('motivo')?.focus();
      return;
    }
    setBusy(true);
    setMsg(null);
    const r = await run('status', {
      protocolo: rec.protocolo,
      status,
      observacao: status === 'Matriculado' ? '' : obs.trim(),
    });
    setBusy(false);
    setMsg(
      r.status === 'ok'
        ? { tone: 'ok', text: 'Status salvo.' }
        : { tone: 'error', text: replyMessage(r) },
    );
  };

  /** Cancelada bloqueia o CPF no período; este botão deixa o aluno mandar de novo. */
  const liberar = async () => {
    setBusy(true);
    setMsg(null);
    const r = await run('liberar_cpf', { protocolo: rec.protocolo });
    setBusy(false);
    setMsg(
      r.status === 'ok'
        ? { tone: 'ok', text: 'Liberado: o aluno já pode mandar o formulário de novo.' }
        : { tone: 'error', text: replyMessage(r) },
    );
  };

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div
        className="fade-in absolute inset-0 bg-ink/40 backdrop-blur-sm"
        aria-hidden="true"
        onClick={onClose}
      />
      <div
        ref={ref}
        role="region"
        aria-labelledby="ficha-titulo"
        className="sheet-enter sheet-enter-side relative flex h-full w-full max-w-xl flex-col overflow-y-auto bg-bg shadow-2xl"
      >
        <div className="sticky top-0 z-10 border-b border-fg/10 bg-bg/95 backdrop-blur">
          <div className="flex items-start gap-2 px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2 sm:gap-3 sm:px-6 sm:pt-5">
            {/* No celular a ficha é uma tela: volta pela seta à esquerda. */}
            <button
              type="button"
              onClick={onClose}
              aria-label="Voltar para a lista"
              className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-muted sm:hidden"
            >
              <Icon name="back" />
            </button>
            <div className="min-w-0 flex-1">
              <h2
                id="ficha-titulo"
                className="font-display text-2xl leading-tight font-extrabold text-balance sm:text-3xl"
              >
                {rec.nome || '(sem nome)'}
              </h2>
              <p className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-fg-muted">
                <StatusBadge status={rec.status} />
                {rec.curso}
              </p>
              {repetidos.length > 0 && (
                <p
                  role="note"
                  className="mt-2 rounded-xl border-2 border-danger/50 bg-danger/10 p-3 text-sm"
                >
                  <strong>Protocolo repetido na planilha.</strong> Também está em:{' '}
                  {repetidos.map((r) => `${r.nome || '(sem nome)'} (${r.status})`).join(', ')}.
                  Confira na planilha antes de mudar o status: a mudança pode cair na outra linha.
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar ficha"
              className="hidden size-11 shrink-0 items-center justify-center rounded-full hover:bg-muted sm:flex"
            >
              <Icon name="close" />
            </button>
          </div>
          <div role="tablist" aria-label="Partes da ficha" className="flex px-3 sm:px-6">
            {ABAS.map((t) => (
              <button
                key={t.id}
                id={`ficha-aba-${t.id}`}
                type="button"
                role="tab"
                aria-selected={aba === t.id}
                aria-controls={`ficha-${t.id}`}
                tabIndex={aba === t.id ? 0 : -1}
                onClick={() => setAba(t.id)}
                onKeyDown={onTabKey}
                className={clsx(
                  'min-h-11 flex-1 border-b-3 px-4 font-semibold transition-colors sm:flex-none',
                  aba === t.id
                    ? 'border-primary text-primary'
                    : 'border-transparent text-fg-muted hover:text-fg',
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="px-4 pt-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6">
          <div {...painel('matricula')} className="space-y-6">
            <section aria-labelledby="status-titulo" className="space-y-3">
              <h3 id="status-titulo" className="text-sm font-semibold">
                Status
              </h3>
              <div
                role="radiogroup"
                aria-labelledby="status-titulo"
                className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1"
              >
                {STATUS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    role="radio"
                    aria-checked={status === s}
                    onClick={() => setStatus(s)}
                    className={clsx(
                      'min-h-11 rounded-lg px-2 font-semibold transition-colors',
                      status === s
                        ? 'bg-primary text-on-primary'
                        : 'text-fg-muted hover:bg-surface hover:text-fg',
                    )}
                  >
                    {s}
                  </button>
                ))}
              </div>
              {status !== 'Matriculado' && (
                <div>
                  <FieldLabel id="motivo">
                    {status === 'Pendente' ? 'Motivo da pendência' : 'Motivo do cancelamento'}
                  </FieldLabel>
                  <textarea
                    id="motivo"
                    rows={2}
                    value={obs}
                    maxLength={500}
                    onChange={(e) => setObs(e.target.value)}
                    placeholder={
                      status === 'Pendente'
                        ? 'Ex.: falta comprovante de endereço'
                        : 'Ex.: documentação errada, desclassificado'
                    }
                    className={clsx(fieldClasses(false), 'resize-y')}
                  />
                </div>
              )}
              {rec.status === 'Cancelado' && status === 'Cancelado' && (
                <div className="rounded-xl bg-muted p-3 text-sm">
                  {liberado ? (
                    <p className="flex items-start gap-2 font-semibold">
                      <Icon name="check" size={18} className="mt-0.5 shrink-0 text-ok" />
                      Novo envio liberado: este CPF já pode mandar o formulário de novo.
                    </p>
                  ) : (
                    <>
                      <p>Este CPF não consegue mandar o formulário de novo neste período.</p>
                      <Button
                        variant="ghost"
                        icon="refresh"
                        className="mt-2"
                        disabled={busy}
                        onClick={() => void liberar()}
                      >
                        Liberar novo envio
                      </Button>
                    </>
                  )}
                </div>
              )}
              <Notice tone={msg?.tone}>{msg?.text}</Notice>
              {/* Só aparece com mudança por salvar; no celular vai para a barra fixa embaixo. */}
              {changed && (
                <Button
                  onClick={() => void save()}
                  disabled={busy}
                  icon={busy ? 'refresh' : 'check'}
                  className="max-sm:hidden"
                >
                  {busy ? 'Salvando…' : 'Salvar status'}
                </Button>
              )}
            </section>
            <div className="space-y-5 border-t border-fg/10 pt-5">
              <Dados items={matricula} />
              <ReceiptButton rec={rec} header={header} steps={steps} proximos={proximos} />
            </div>
          </div>

          <div {...painel('diploma')}>
            <DiplomaSection
              rec={rec}
              header={header}
              steps={steps}
              cfg={diploma}
              registrosUsados={registrosUsados}
              run={run}
            />
          </div>

          <div {...painel('dados')} tabIndex={0} className="space-y-6">
            {sections
              .filter((s) => s.title !== 'Matrícula')
              .map((s) => (
                <section
                  key={s.title}
                  className="border-t border-fg/10 pt-5 first:border-0 first:pt-0"
                >
                  <h3 className="mb-3 font-display text-xl font-extrabold">{s.title}</h3>
                  <Dados items={s.items} />
                </section>
              ))}
          </div>
        </div>
        {changed && aba === 'matricula' && (
          <div className="sticky bottom-0 z-10 mt-auto border-t border-fg/10 bg-surface/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:hidden">
            <Button
              onClick={() => void save()}
              disabled={busy}
              icon={busy ? 'refresh' : 'check'}
              className="w-full"
            >
              {busy ? 'Salvando…' : `Salvar status: ${status}`}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
