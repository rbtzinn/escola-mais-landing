import { Icon } from '@/components/icons';
import type { Rec, Stats } from '@/lib/adminData';
import { soft } from './ChartKit';
import { ATIVAS } from './Students';
import { Card } from './ui';

const VERDE = soft('var(--ok)');
const AMARELO = 'var(--accent)';
const AZUL = soft('var(--chart-1)');

/** "Integrado · Farmácia" vira "Farmácia" quando só há uma modalidade na tela. */
function semModalidade(cursos: string[]) {
  const uma = new Set(cursos.map((c) => c.split(' · ')[0])).size === 1;
  return (c: string) => (uma && c.split(' · ').slice(1).join(' · ')) || c;
}

export function Overview({
  stats,
  recs,
  onOpen,
  onList,
}: {
  stats: Stats;
  recs: Rec[];
  onOpen: (r: Rec) => void;
  /** Abre a aba Matrículas já no status clicado. */
  onList: (status: string) => void;
}) {
  const max = Math.max(1, ...stats.porCurso.map((c) => c.ativos));
  const days = stats.porDia.slice(-21);
  const maxDay = Math.max(1, ...days.map((d) => d.n));
  const pend = recs.filter((r) => r.status === 'Pendente');
  const nome = semModalidade(stats.porCurso.map((c) => c.curso));
  const partes = [
    {
      id: 'Matriculado',
      n: stats.matriculados,
      label: stats.matriculados === 1 ? 'matriculado' : 'matriculados',
      cor: 'bg-ok',
    },
    {
      id: 'Pendente',
      n: stats.pendentes,
      label: stats.pendentes === 1 ? 'pendente' : 'pendentes',
      cor: 'bg-accent',
    },
    {
      id: 'Cancelado',
      n: stats.cancelados,
      label: stats.cancelados === 1 ? 'cancelada' : 'canceladas',
      cor: 'bg-fg/30',
    },
  ];
  return (
    <div className="space-y-4">
      <section aria-label="Resumo" className="pb-2">
        <button
          type="button"
          onClick={() => onList(ATIVAS)}
          className="group flex items-end gap-3 rounded-xl text-left"
        >
          <span className="font-display text-8xl leading-[0.8] font-extrabold text-primary tabular-nums sm:text-9xl sm:leading-[0.8]">
            {stats.ativos}
          </span>{' '}
          <span className="text-lg font-semibold underline-offset-4 group-hover:underline sm:text-xl">
            {stats.ativos === 1 ? 'matrícula ativa' : 'matrículas ativas'}
          </span>
        </button>
        <ul className="mt-4 -ml-2 flex flex-wrap gap-x-2">
          {partes.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => onList(p.id)}
                className="flex min-h-11 items-center gap-2 rounded-lg px-2 transition-colors hover:bg-muted"
              >
                <span aria-hidden="true" className={`size-2.5 rounded-full ${p.cor}`} />
                <span>
                  <strong className="tabular-nums">{p.n}</strong> {p.label}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Por curso" dense>
          {stats.porCurso.length === 0 ? (
            <p className="text-fg-muted">Nenhuma matrícula ainda.</p>
          ) : (
            <ul className="space-y-4">
              {stats.porCurso.map((c) => (
                <li key={c.curso}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span>{nome(c.curso)}</span>
                    <span className="shrink-0 tabular-nums">
                      {c.pendentes > 0 && (
                        <span className="text-fg-muted">
                          {c.pendentes} pendente{c.pendentes > 1 ? 's' : ''} ·{' '}
                        </span>
                      )}
                      <strong>{c.ativos}</strong>
                    </span>
                  </div>
                  <div
                    className="mt-1.5 flex h-3.5 overflow-hidden rounded-full bg-fg/5"
                    aria-hidden="true"
                  >
                    <div
                      className="h-full"
                      style={{
                        width: `${((c.ativos - c.pendentes) / max) * 100}%`,
                        background: VERDE,
                      }}
                    />
                    <div
                      className="h-full"
                      style={{ width: `${(c.pendentes / max) * 100}%`, background: AMARELO }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Envios por dia" dense>
          {days.length === 0 ? (
            <p className="text-fg-muted">Nenhum envio ainda.</p>
          ) : (
            <div
              className="flex justify-center gap-1 sm:gap-2"
              role="img"
              aria-label={days.map((d) => `${d.dia}: ${d.n}`).join(', ')}
            >
              {days.map((d, i) => (
                <div
                  key={d.dia}
                  title={`${d.dia}: ${d.n}`}
                  className="flex max-w-12 min-w-0 flex-1 flex-col items-center"
                >
                  <div className="flex h-40 w-full flex-col items-center justify-end gap-1 border-b border-fg/20">
                    <span className="text-xs font-bold tabular-nums">{d.n}</span>
                    <div
                      className="w-full rounded-t-lg"
                      style={{
                        height: Math.max(4, Math.round((d.n / maxDay) * 130)),
                        background: AZUL,
                      }}
                    />
                  </div>
                  <span className="mt-1.5 h-4 text-xs whitespace-nowrap text-fg-muted">
                    {days.length <= 8 || i === 0 || i === days.length - 1 ? d.dia : ''}
                  </span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card
        title="Pendentes"
        dense
        action={<span className="text-lg font-bold tabular-nums">{pend.length}</span>}
      >
        {pend.length === 0 ? (
          <p className="text-fg-muted">Nenhuma matrícula pendente.</p>
        ) : (
          <ul className="divide-y divide-fg/10">
            {pend.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => onOpen(r)}
                  className="-mx-2.5 grid w-[calc(100%+1.25rem)] grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 rounded-lg px-2.5 py-3 text-left transition-colors hover:bg-muted lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)_minmax(0,1.6fr)_auto]"
                >
                  <span className="truncate font-semibold">{r.nome || r.protocolo}</span>
                  <span className="col-start-1 truncate text-sm text-fg-muted lg:col-start-auto">
                    {r.curso}
                  </span>
                  <span className="col-start-1 text-sm lg:col-start-auto">
                    {r.observacao || <span className="text-fg-muted">Sem motivo anotado</span>}
                  </span>
                  <Icon
                    name="arrow"
                    size={18}
                    className="col-start-2 row-span-3 row-start-1 text-fg-muted lg:col-start-auto lg:row-span-1 lg:row-start-auto"
                  />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
