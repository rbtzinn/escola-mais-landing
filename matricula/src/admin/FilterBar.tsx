import { Icon } from '@/components/icons';
import { DIM_LABEL, DIMS, type Dim, type Filters } from '@/lib/charts';

/** Faixa no topo quando há filtro dos gráficos: quantos alunos aparecem e como tirar cada filtro. */
export function FilterBar({
  filters,
  shown,
  total,
  onRemove,
  onClear,
}: {
  filters: Filters;
  shown: number;
  total: number;
  onRemove: (dim: Dim) => void;
  onClear: () => void;
}) {
  const on = DIMS.filter((d) => filters[d]);
  if (!on.length) return null;
  return (
    <div
      role="region"
      aria-label="Filtros ativos"
      className="flex flex-wrap items-center gap-2 rounded-2xl border-2 border-primary/40 bg-primary/10 px-3 py-2.5"
    >
      <p className="mr-1 font-semibold">
        <Icon name="search" size={16} className="mr-1.5 inline align-[-2px]" />
        Mostrando <span className="tabular-nums">{shown}</span> de{' '}
        <span className="tabular-nums">{total}</span> {total === 1 ? 'matrícula' : 'matrículas'}
      </p>
      <ul className="flex flex-wrap gap-2">
        {on.map((d) => (
          <li key={d}>
            <button
              type="button"
              onClick={() => onRemove(d)}
              aria-label={`Tirar filtro ${DIM_LABEL[d]}: ${filters[d]}`}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-full border-2 border-fg/20 bg-surface px-3 text-sm font-semibold hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              <span className="text-fg-muted">{DIM_LABEL[d]}:</span> {filters[d]}
              <Icon name="close" size={14} />
            </button>
          </li>
        ))}
      </ul>
      {on.length > 1 && (
        <button
          type="button"
          onClick={onClear}
          className="min-h-9 px-2 text-sm font-semibold text-primary underline underline-offset-4"
        >
          Limpar filtros
        </button>
      )}
    </div>
  );
}
