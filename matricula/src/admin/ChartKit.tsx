import clsx from 'clsx';
import { isGroupBar, type Bar } from '@/lib/charts';

/**
 * Gráficos do painel, feitos à mão (SVG e CSS, sem biblioteca): pizza (rosca), colunas, barras
 * com eixo e colunas agrupadas. Número e porcentagem ficam escritos, para ler no celular e no print.
 */

const color = (i: number) => `var(--chart-${(i % 8) + 1})`;
const pct = (n: number, total: number) => (total ? Math.round((n / total) * 100) : 0);

/** Teto "redondo" do eixo e as marcas (0, 5, 10…). */
export function niceTicks(max: number, count = 4): number[] {
  if (max <= 0) return [0, 1];
  const raw = max / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw;
  const step1 = Math.max(1, step);
  const top = Math.ceil(max / step1) * step1;
  return Array.from({ length: Math.round(top / step1) + 1 }, (_, i) => i * step1);
}

const resumo = (bars: Bar[], total: number) =>
  bars.map((b) => `${b.label}: ${b.n} (${pct(b.n, total)}%)`).join('; ');

/** Clicar numa barra filtra o painel; clicar de novo na escolhida tira o filtro. */
export interface Pickable {
  /** Barra escolhida (as outras ficam apagadas). */
  selected?: string;
  onPick?: (label: string) => void;
}

const canPick = (b: Bar, onPick?: (l: string) => void) =>
  !!onPick && b.n > 0 && !isGroupBar(b.label);
const faded = (b: Bar, selected?: string) => !!selected && selected !== b.label && 'opacity-35';
const pickLabel = (b: Bar, total: number, selected?: string) =>
  `${b.label}: ${b.n} (${pct(b.n, total)}%). ${selected === b.label ? 'Tirar filtro' : 'Filtrar o painel'}`;
const PICK_BTN =
  'cursor-pointer rounded-lg transition hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

/** Pizza em rosca com legenda (cor, nome, número e %). */
export function Donut({
  bars,
  total,
  title,
  selected,
  onPick,
}: { bars: Bar[]; total: number; title: string } & Pickable) {
  const shown = bars.filter((b) => b.n > 0);
  const sum = shown.reduce((s, b) => s + b.n, 0) || 1;
  const R = 80;
  const r = 50;
  // Ângulo onde cada fatia começa (soma das anteriores).
  const starts = shown.map(
    (_, i) => -Math.PI / 2 + (shown.slice(0, i).reduce((s, x) => s + x.n, 0) / sum) * Math.PI * 2,
  );
  const arcs = shown.map((b, i) => {
    const a0 = starts[i];
    const a1 = a0 + (b.n / sum) * Math.PI * 2;
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const p = (rad: number, ang: number) => `${rad * Math.cos(ang)} ${rad * Math.sin(ang)}`;
    const d =
      shown.length === 1
        ? `M ${R} 0 A ${R} ${R} 0 1 1 ${-R} 0 A ${R} ${R} 0 1 1 ${R} 0 Z M ${r} 0 A ${r} ${r} 0 1 0 ${-r} 0 A ${r} ${r} 0 1 0 ${r} 0 Z`
        : `M ${p(R, a0)} A ${R} ${R} 0 ${large} 1 ${p(R, a1)} L ${p(r, a1)} A ${r} ${r} 0 ${large} 0 ${p(r, a0)} Z`;
    return { d, fill: color(i), b };
  });
  return (
    <div className="flex flex-wrap items-center gap-5">
      <svg
        viewBox="-90 -90 180 180"
        className="size-40 shrink-0"
        role="img"
        aria-label={`${title}: ${resumo(shown, total)}`}
      >
        {arcs.map((a) => (
          <path
            key={a.b.label}
            d={a.d}
            style={{ fill: a.fill }}
            onClick={canPick(a.b, onPick) ? () => onPick!(a.b.label) : undefined}
            className={clsx(
              'stroke-surface transition-opacity',
              canPick(a.b, onPick) && 'cursor-pointer',
              faded(a.b, selected),
            )}
            strokeWidth={2}
            fillRule="evenodd"
          >
            <title>{`${a.b.label}: ${a.b.n} (${pct(a.b.n, total)}%)`}</title>
          </path>
        ))}
        <text
          y={-2}
          textAnchor="middle"
          className="fill-fg font-display text-[26px] font-extrabold"
        >
          {total}
        </text>
        <text y={18} textAnchor="middle" className="fill-fg-muted text-[11px]">
          {total === 1 ? 'aluno' : 'alunos'}
        </text>
      </svg>
      <ul
        className="min-w-0 flex-1 space-y-1.5 text-sm"
        aria-hidden={onPick ? undefined : true}
        aria-label={onPick ? `${title}: escolha para filtrar` : undefined}
      >
        {shown.map((b, i) => {
          const inner = (
            <>
              <span className="size-3.5 shrink-0 rounded-sm" style={{ background: color(i) }} />
              <span className="min-w-0 flex-1 break-words">{b.label}</span>
              <span className="shrink-0 tabular-nums">
                <strong>{b.n}</strong> <span className="text-fg-muted">· {pct(b.n, total)}%</span>
              </span>
            </>
          );
          return (
            <li key={b.label} className={clsx('transition-opacity', faded(b, selected))}>
              {canPick(b, onPick) ? (
                <button
                  type="button"
                  aria-pressed={selected === b.label}
                  aria-label={pickLabel(b, total, selected)}
                  onClick={() => onPick!(b.label)}
                  className={clsx(
                    PICK_BTN,
                    '-mx-1.5 flex min-h-8 w-[calc(100%+0.75rem)] items-center gap-2 px-1.5 text-left',
                    selected === b.label && 'font-bold',
                  )}
                >
                  {inner}
                </button>
              ) : (
                <span className="flex items-center gap-2">{inner}</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Colunas verticais com eixo e o número em cima de cada uma. */
export function Columns({
  bars,
  total,
  title,
  fill = 'var(--chart-1)',
  selected,
  onPick,
}: {
  bars: Bar[];
  total: number;
  title: string;
  fill?: string;
} & Pickable) {
  const ticks = niceTicks(Math.max(...bars.map((b) => b.n), 1));
  const top = ticks.at(-1)!;
  return (
    <figure
      role={onPick ? undefined : 'img'}
      aria-label={`${title}: ${resumo(bars, total)}`}
      className="m-0"
    >
      <div className="flex gap-2 pt-3" aria-hidden={onPick ? undefined : true}>
        <div
          aria-hidden="true"
          className="relative h-44 w-6 shrink-0 self-start text-right text-xs text-fg-muted tabular-nums"
        >
          {ticks.map((t) => (
            <span
              key={t}
              className="absolute right-0 -translate-y-1/2"
              style={{ bottom: `${(t / top) * 100}%` }}
            >
              {t}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div aria-hidden="true" className="relative h-44 border-b-2 border-l-2 border-fg/30">
            {ticks.slice(1).map((t) => (
              <div
                key={t}
                className="absolute inset-x-0 border-t border-dashed border-fg/15"
                style={{ bottom: `${(t / top) * 100}%` }}
              />
            ))}
            <div className="absolute inset-0 flex items-end justify-around gap-1.5 px-1">
              {bars.map((b) => (
                <div
                  key={b.label}
                  onClick={canPick(b, onPick) ? () => onPick!(b.label) : undefined}
                  className={clsx(
                    'flex h-full min-w-0 flex-1 flex-col items-center justify-end transition-opacity',
                    canPick(b, onPick) && 'cursor-pointer',
                    faded(b, selected),
                  )}
                >
                  <span className="mb-0.5 text-xs font-bold tabular-nums">{b.n}</span>
                  <div
                    className="w-full max-w-14 rounded-t-md"
                    style={{
                      height: `${(b.n / top) * 100}%`,
                      background: fill,
                      minHeight: b.n ? 2 : 0,
                    }}
                  />
                </div>
              ))}
            </div>
          </div>
          <div className="flex justify-around gap-1.5 px-1 pt-1.5">
            {bars.map((b) =>
              canPick(b, onPick) ? (
                <button
                  key={b.label}
                  type="button"
                  aria-pressed={selected === b.label}
                  aria-label={pickLabel(b, total, selected)}
                  onClick={() => onPick!(b.label)}
                  className={clsx(
                    PICK_BTN,
                    'min-h-11 min-w-0 flex-1 text-center text-xs leading-tight',
                    faded(b, selected),
                    selected === b.label && 'font-bold',
                  )}
                >
                  <span className="block break-words">{b.label}</span>
                  <span className="text-fg-muted tabular-nums">{pct(b.n, total)}%</span>
                </button>
              ) : (
                <div
                  key={b.label}
                  className={clsx(
                    'min-w-0 flex-1 text-center text-xs leading-tight',
                    faded(b, selected),
                  )}
                >
                  <span className="block break-words">{b.label}</span>
                  <span className="text-fg-muted tabular-nums">{pct(b.n, total)}%</span>
                </div>
              ),
            )}
          </div>
        </div>
      </div>
    </figure>
  );
}

/** Barras horizontais com eixo: boas para nomes longos (cidade, bairro, renda). */
export function HBars({
  bars,
  total,
  title,
  fill = 'var(--chart-1)',
  selected,
  onPick,
}: {
  bars: Bar[];
  total: number;
  title: string;
  fill?: string;
} & Pickable) {
  const ticks = niceTicks(Math.max(...bars.map((b) => b.n), 1));
  const top = ticks.at(-1)!;
  return (
    <figure
      role={onPick ? undefined : 'img'}
      aria-label={`${title}: ${resumo(bars, total)}`}
      className="m-0 flex grow flex-col"
    >
      <div
        aria-hidden={onPick ? undefined : true}
        className="flex grow flex-col justify-center gap-2"
      >
        {bars.map((b) => {
          const pick = canPick(b, onPick);
          const row = clsx(
            'grid max-h-12 w-full grow grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)] items-center gap-2 text-left transition-opacity sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)]',
            pick && PICK_BTN,
            faded(b, selected),
          );
          const inner = (
            <>
              <span
                className={clsx(
                  'text-right text-sm leading-tight break-words',
                  selected === b.label && 'font-bold',
                )}
              >
                {b.label}
              </span>
              <span aria-hidden="true" className="relative block h-full min-h-7">
                {ticks.slice(1).map((t) => (
                  <span
                    key={t}
                    className="absolute inset-y-0 border-l border-dashed border-fg/15"
                    style={{ left: `${(t / top) * 100}%` }}
                  />
                ))}
                <span className="absolute inset-y-0 left-0 border-l-2 border-fg/30" />
                <span className="absolute inset-0 flex items-center gap-1.5">
                  <span
                    className="block h-full rounded-r-md"
                    style={{
                      width: `${(b.n / top) * 100}%`,
                      background: fill,
                      minWidth: b.n ? 3 : 0,
                    }}
                  />
                  <span className="shrink-0 text-xs tabular-nums">
                    <strong>{b.n}</strong> <span className="text-fg-muted">{pct(b.n, total)}%</span>
                  </span>
                </span>
              </span>
            </>
          );
          return pick ? (
            <button
              key={b.label}
              type="button"
              aria-pressed={selected === b.label}
              aria-label={pickLabel(b, total, selected)}
              onClick={() => onPick!(b.label)}
              className={row}
            >
              {inner}
            </button>
          ) : (
            <div key={b.label} className={row}>
              {inner}
            </div>
          );
        })}
        <div
          aria-hidden="true"
          className="grid grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)] gap-2 sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)]"
        >
          <span />
          <div className="relative h-4 text-xs text-fg-muted tabular-nums">
            {ticks.map((t) => (
              <span
                key={t}
                className="absolute -translate-x-1/2"
                style={{ left: `${(t / top) * 100}%` }}
              >
                {t}
              </span>
            ))}
          </div>
        </div>
      </div>
    </figure>
  );
}

/** Colunas agrupadas: um grupo por ano ou semestre, uma cor por curso. */
export function GroupedColumns({
  groups,
  series,
  title,
}: {
  groups: { label: string; values: number[] }[];
  series: string[];
  title: string;
}) {
  const ticks = niceTicks(Math.max(1, ...groups.flatMap((g) => g.values)));
  const top = ticks.at(-1)!;
  const desc = groups
    .map((g) => `${g.label}: ${series.map((s, i) => `${s} ${g.values[i]}`).join(', ')}`)
    .join('; ');
  return (
    <figure role="img" aria-label={`${title}: ${desc}`} className="m-0 space-y-3">
      <ul aria-hidden="true" className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {series.map((s, i) => (
          <li key={s} className="flex items-center gap-1.5">
            <span className="size-3.5 rounded-sm" style={{ background: color(i) }} />
            {s}
          </li>
        ))}
      </ul>
      <div className="flex gap-2 pt-3" aria-hidden="true">
        <div className="relative h-44 w-6 shrink-0 self-start text-right text-xs text-fg-muted tabular-nums">
          {ticks.map((t) => (
            <span
              key={t}
              className="absolute right-0 -translate-y-1/2"
              style={{ bottom: `${(t / top) * 100}%` }}
            >
              {t}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative h-44 border-b-2 border-l-2 border-fg/30">
            {ticks.slice(1).map((t) => (
              <div
                key={t}
                className="absolute inset-x-0 border-t border-dashed border-fg/15"
                style={{ bottom: `${(t / top) * 100}%` }}
              />
            ))}
            <div className="absolute inset-0 flex items-end justify-around gap-3 px-2">
              {groups.map((g) => (
                <div
                  key={g.label}
                  className="flex h-full min-w-0 flex-1 items-end justify-center gap-1"
                >
                  {g.values.map((v, i) => (
                    <div
                      key={series[i]}
                      className="flex h-full max-w-10 min-w-0 flex-1 flex-col items-center justify-end"
                    >
                      <span className="mb-0.5 text-[11px] font-bold tabular-nums">{v}</span>
                      <div
                        className="w-full rounded-t-md"
                        style={{
                          height: `${(v / top) * 100}%`,
                          background: color(i),
                          minHeight: v ? 2 : 0,
                        }}
                      />
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
          <div className="flex justify-around gap-3 px-2 pt-1.5">
            {groups.map((g) => (
              <span
                key={g.label}
                className="min-w-0 flex-1 text-center text-sm font-semibold tabular-nums"
              >
                {g.label}
              </span>
            ))}
          </div>
        </div>
      </div>
    </figure>
  );
}
