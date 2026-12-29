import clsx from 'clsx';
import { useMemo, useState, type ReactNode } from 'react';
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
  children,
}: {
  dim: Dim;
  value: string;
  shown?: string;
  children?: ReactNode;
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
      title={shown}
      onClick={() => onFilter(dim, on ? undefined : value)}
      className={clsx(
        'block max-w-full truncate rounded-sm text-left underline-offset-4 hover:text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary',
        on && 'font-bold text-primary',
      )}
    >
      {children ?? shown}
    </button>
  );
}

/**
 * Tabela dos alunos que batem com os filtros, embaixo dos gráficos. Clicar no curso, status,
 * bairro, idade ou sexo filtra; no nome, abre a ficha. Como nos gráficos, as canceladas ficam de
 * fora, a não ser que o filtro de status peça.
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
  const soCanceladas = filters.status === 'Cancelado';
  const sorted = useMemo(
    () =>
      recs
        .filter((r) => soCanceladas || r.status !== 'Cancelado')
        .sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR', { numeric: true })),
    [recs, soCanceladas],
  );
  const escondidas = recs.length - sorted.length;
  // Uma modalidade só (o normal no painel): o nome dela em toda linha não diz nada.
  const umaModalidade = new Set(recs.map((r) => r.modalidade)).size === 1;
  const curso = (r: Rec) => (umaModalidade && r.curso) || courseKey(r);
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
        <p className="flex flex-wrap items-baseline gap-x-2 text-sm text-fg-muted">
          <span role="status">
            {sorted.length} {sorted.length === 1 ? 'matrícula' : 'matrículas'}
          </span>
          {escondidas > 0 && (
            <button
              type="button"
              onClick={() => onFilter('status', 'Cancelado')}
              className="font-semibold text-primary underline-offset-4 hover:underline"
            >
              Ver {escondidas} {escondidas === 1 ? 'cancelada' : 'canceladas'}
            </button>
          )}
        </p>
      </div>
      <p className="text-sm text-fg-muted">
        Clique no curso, status, bairro, idade ou sexo para filtrar; no nome, para abrir a ficha.
      </p>
      {sorted.length === 0 ? (
        <p className="rounded-2xl border-2 border-dashed border-fg/20 p-6 text-center text-fg-muted">
          Nenhuma matrícula com esses filtros.
        </p>
      ) : (
        <>
          {/* Celular e telas estreitas: cartões. */}
          <ul className="grid gap-2 md:grid-cols-2 xl:hidden">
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
                  <Pick dim="curso" value={courseKey(r)} shown={curso(r)} {...f} />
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
          <div className="hidden overflow-x-auto rounded-2xl border-2 border-fg/15 bg-surface xl:block">
            <table className="w-full table-fixed text-left">
              <colgroup>
                <col />
                <col className="w-40" />
                <col className="w-30" />
                <col className="w-[21%]" />
                <col className="w-15" />
                <col className="w-24" />
              </colgroup>
              <thead className="border-b-2 border-fg/10 text-xs font-bold text-fg-muted uppercase">
                <tr>
                  <th className="py-2 pr-3 pl-4">Aluno</th>
                  <th className="py-2 pr-3">Curso</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2 pr-3">Bairro</th>
                  <th className="py-2 pr-3">Idade</th>
                  <th className="py-2 pr-4">Sexo</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr
                    key={r.protocolo}
                    className="border-b border-fg/10 last:border-0 hover:bg-muted"
                  >
                    <td className="py-3 pr-3 pl-4">
                      <button
                        type="button"
                        title={r.nome}
                        onClick={() => onOpen(r)}
                        className="block max-w-full truncate text-left font-semibold hover:underline"
                      >
                        {r.nome || '(sem nome)'}
                      </button>
                    </td>
                    <td className="py-3 pr-3">
                      <Pick dim="curso" value={courseKey(r)} shown={curso(r)} {...f} />
                    </td>
                    <td className="py-3 pr-3">
                      <Pick dim="status" value={r.status} {...f}>
                        <StatusBadge status={r.status} />
                      </Pick>
                    </td>
                    <td className="py-3 pr-3 text-sm text-fg-muted">
                      <Pick dim="bairro" value={b.bairro(r)} {...f} />
                    </td>
                    <td className="py-3 pr-3 text-sm text-fg-muted tabular-nums">
                      <Pick
                        dim="idade"
                        value={idade(r) ? b.idade(r) : ''}
                        shown={idade(r)}
                        {...f}
                      />
                    </td>
                    <td className="py-3 pr-4 text-sm text-fg-muted">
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
