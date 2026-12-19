import clsx from 'clsx';
import { useMemo, useState } from 'react';
import { Icon } from '@/components/icons';
import { Listbox } from '@/components/ui/Listbox';
import { ageAtToday, buckets, DIM_LABEL, type Dim, type Filters } from '@/lib/charts';
import { courseKey, STATUS, type Rec } from '@/lib/adminData';
import type { OnFilter } from './Charts';
import { StatusBadge, TextField } from './ui';

const PAGE = 20;

/**
 * Filtros que não são barras (busca, curso e status). No celular ficam recolhidos num botão
 * "Filtros"; no computador, sempre abertos.
 */
export function ChartFilters({
  recs,
  filters,
  onFilter,
}: {
  recs: Rec[];
  filters: Filters;
  onFilter: OnFilter;
}) {
  const [open, setOpen] = useState(false);
  const cursos = useMemo(() => [...new Set(recs.map(courseKey))].sort(), [recs]);
  const n = (['busca', 'curso', 'status'] as const).filter((d) => filters[d]).length;
  return (
    <div className="rounded-2xl border-2 border-fg/15 bg-surface p-3 sm:p-4">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="filtros-graficos"
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-11 w-full items-center justify-between gap-2 font-semibold lg:hidden"
      >
        <span className="flex items-center gap-2">
          <Icon name="search" size={18} /> Filtros{n ? ` (${n})` : ''}
        </span>
        <Icon
          name="arrow"
          size={18}
          className={clsx('transition', open ? '-rotate-90' : 'rotate-90')}
        />
      </button>
      <div
        id="filtros-graficos"
        className={clsx(
          'grid gap-3 max-lg:mt-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,1.3fr)_minmax(0,1fr)]',
          open ? 'grid' : 'max-lg:hidden',
        )}
      >
        <TextField
          id="busca-graficos"
          label="Buscar aluno"
          value={filters.busca ?? ''}
          onChange={(v) => onFilter('busca', v.trim() ? v : undefined, true)}
          placeholder="Nome, CPF ou protocolo"
          type="search"
        />
        <Listbox
          id="graficos-curso"
          name="graficos-curso"
          label="Curso"
          value={filters.curso ?? ''}
          onChange={(v) => onFilter('curso', v || undefined)}
          options={[
            { value: '', label: 'Todos os cursos' },
            ...cursos.map((c) => ({ value: c, label: c })),
          ]}
        />
        <Listbox
          id="graficos-status"
          name="graficos-status"
          label="Status"
          value={filters.status ?? ''}
          onChange={(v) => onFilter('status', v || undefined)}
          options={[{ value: '', label: 'Todos' }, ...STATUS.map((s) => ({ value: s, label: s }))]}
        />
      </div>
    </div>
  );
}

/** Valor que filtra ao clicar (fica destacado quando é o filtro ativo). */
function Pick({
  dim,
  value,
  shown = value,
  filters,
  onFilter,
}: {
  dim: Dim;
  value: string;
  shown?: string;
  filters: Filters;
  onFilter: OnFilter;
}) {
  if (!value || value === 'Sem informação') return <span className="text-fg-muted">—</span>;
  const on = filters[dim] === value;
  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={`${on ? 'Tirar filtro' : 'Filtrar'} ${DIM_LABEL[dim]}: ${value}`}
      onClick={() => onFilter(dim, on ? undefined : value)}
      className={clsx(
        'rounded-md px-1 text-left underline decoration-fg/25 decoration-dotted underline-offset-4 hover:bg-muted hover:decoration-primary focus-visible:outline-2 focus-visible:outline-primary',
        on && 'font-bold text-primary decoration-primary',
      )}
    >
      {shown}
    </button>
  );
}

/**
 * Tabela dos alunos que batem com os filtros, embaixo dos gráficos. Clicar no curso, status,
 * bairro, idade ou sexo filtra; no nome, abre a ficha.
 */
export function ChartTable({
  header,
  recs,
  filters,
  onFilter,
  onOpen,
}: {
  header: string[];
  /** Matrículas já filtradas. */
  recs: Rec[];
  filters: Filters;
  onFilter: OnFilter;
  onOpen: (r: Rec) => void;
}) {
  const [limit, setLimit] = useState(PAGE);
  const b = useMemo(() => buckets(header), [header]);
  const nascIdx = header.indexOf('Data de nascimento');
  const sorted = useMemo(
    () => [...recs].sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR', { numeric: true })),
    [recs],
  );
  const rows = sorted.slice(0, limit);
  const idade = (r: Rec) => {
    const a = nascIdx >= 0 ? ageAtToday(String(r.row[nascIdx] ?? ''), new Date()) : null;
    return a == null ? '' : String(a);
  };
  const f = { filters, onFilter };

  return (
    <section aria-labelledby="g-alunos" className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="g-alunos" className="font-display text-3xl font-extrabold">
          Alunos
        </h2>
        <p className="text-sm text-fg-muted" role="status">
          {recs.length} {recs.length === 1 ? 'matrícula' : 'matrículas'} (todas, inclusive
          canceladas)
        </p>
      </div>
      <p className="text-sm text-fg-muted">
        Clique no curso, status, bairro, idade ou sexo para filtrar; no nome, para abrir a ficha.
      </p>
      {recs.length === 0 ? (
        <p className="rounded-2xl border-2 border-dashed border-fg/20 p-6 text-center text-fg-muted">
          Nenhuma matrícula com esses filtros.
        </p>
      ) : (
        <>
          {/* Celular: cartões. */}
          <ul className="space-y-2 lg:hidden">
            {rows.map((r) => (
              <li
                key={r.protocolo}
                className="rounded-2xl border-2 border-fg/15 bg-surface px-3 py-2.5 text-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onOpen(r)}
                    className="min-w-0 text-left text-base font-semibold hover:underline"
                  >
                    {r.nome || '(sem nome)'}
                  </button>
                  <StatusBadge status={r.status} />
                </div>
                <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-fg-muted">
                  <Pick dim="curso" value={courseKey(r)} {...f} />
                  <Pick dim="bairro" value={b.bairro(r)} {...f} />
                  {idade(r) && (
                    <Pick dim="idade" value={b.idade(r)} shown={`${idade(r)} anos`} {...f} />
                  )}
                  <Pick dim="sexo" value={b.sexo(r)} {...f} />
                </p>
              </li>
            ))}
          </ul>
          {/* Computador: tabela. */}
          <div className="hidden overflow-x-auto rounded-2xl border-2 border-fg/15 bg-surface lg:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b-2 border-fg/10 text-xs font-bold text-fg-muted uppercase">
                <tr>
                  <th className="px-4 py-2">Aluno</th>
                  <th className="px-3 py-2">Curso</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Bairro</th>
                  <th className="px-3 py-2">Idade</th>
                  <th className="px-3 py-2">Sexo</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.protocolo} className="border-b border-fg/10 last:border-0">
                    <td className="px-4 py-2">
                      <button
                        type="button"
                        onClick={() => onOpen(r)}
                        className="text-left font-semibold hover:underline"
                      >
                        {r.nome || '(sem nome)'}
                      </button>
                    </td>
                    <td className="px-3 py-2">
                      <Pick dim="curso" value={courseKey(r)} {...f} />
                    </td>
                    <td className="px-3 py-2">
                      <Pick dim="status" value={r.status} {...f} />
                    </td>
                    <td className="px-3 py-2">
                      <Pick dim="bairro" value={b.bairro(r)} {...f} />
                    </td>
                    <td className="px-3 py-2 tabular-nums">
                      <Pick
                        dim="idade"
                        value={idade(r) ? b.idade(r) : ''}
                        shown={idade(r)}
                        {...f}
                      />
                    </td>
                    <td className="px-3 py-2">
                      <Pick dim="sexo" value={b.sexo(r)} {...f} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {sorted.length > limit && (
            <button
              type="button"
              onClick={() => setLimit((l) => l + PAGE)}
              className="min-h-11 w-full rounded-xl border-2 border-fg/15 font-semibold text-primary hover:bg-muted"
            >
              Mostrar mais ({sorted.length - limit} restantes)
            </button>
          )}
        </>
      )}
    </section>
  );
}
