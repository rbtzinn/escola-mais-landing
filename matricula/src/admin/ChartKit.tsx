import clsx from 'clsx';
import type { CSSProperties } from 'react';
import { isGroupBar, type Bar } from '@/lib/charts';

/**
 * Gráficos do painel, feitos à mão (SVG e CSS, sem biblioteca): rosca, colunas, barras e colunas
 * agrupadas. O número fica escrito na barra; nome completo e porcentagem aparecem ao passar o mouse
 * e no leitor de tela.
 *
 * `base` são as barras sem nenhum filtro: definem o espaço, a ordem e as cores. Ao filtrar, o
 * gráfico não muda de tamanho, só as barras se mexem.
 */

/** Cor do gráfico misturada com o fundo do cartão, mais suave. */
export const soft = (v: string) => `color-mix(in oklab, ${v} 82%, var(--color-surface))`;
const color = (i: number) => soft(`var(--chart-${(i % 8) + 1})`);
const pct = (n: number, total: number) => (total ? Math.round((n / total) * 100) : 0);
const MOVE = 'motion-safe:duration-500 motion-safe:ease-out';

/** "Menos de 1 salário (menos de R$ 1.518)" → "Menos de 1 salário". */
const semParenteses = (s: string) => s.replace(/\s*\([^)]*\)\s*$/, '') || s;

/** Nome curto de cada barra: sem parênteses e, no bairro, sem a cidade (se o nome não se repete). */
export function shortLabels(labels: string[]): string[] {
  const first = labels.map((l) => l.split(' · ')[0]);
  return labels.map((l, i) =>
    semParenteses(first.filter((f) => f === first[i]).length > 1 ? l : first[i]),
  );
}

const resumo = (bars: Bar[], total: number) =>
  bars.map((b) => `${b.label}: ${b.n} (${pct(b.n, total)}%)`).join('; ');

/** Clicar numa barra filtra o painel; clicar de novo na escolhida tira o filtro. */
export interface Pickable {
  /** Barra escolhida (as outras ficam apagadas). */
  selected?: string;
  onPick?: (label: string) => void;
}

interface ChartProps extends Pickable {
  bars: Bar[];
  /** As barras sem filtro (padrão: as próprias). */
  base?: Bar[];
  total: number;
  title: string;
}

const canPick = (b: Bar, onPick?: (l: string) => void) =>
  !!onPick && b.n > 0 && !isGroupBar(b.label);
const faded = (b: Bar, selected?: string) => !!selected && selected !== b.label && 'opacity-35';
const pickLabel = (b: Bar, total: number, selected?: string) =>
  `${b.label}: ${b.n} (${pct(b.n, total)}%). ${selected === b.label ? 'Tirar filtro' : 'Filtrar o painel'}`;
const tip = (b: Bar, total: number) => `${b.label}: ${b.n} (${pct(b.n, total)}%)`;
const PICK_BTN =
  'cursor-pointer rounded-lg transition hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

/** Respiro do sombreado nas laterais, sem tirar o texto e as barras do alinhamento do cartão. */
const BLEED = '-mx-2.5 w-[calc(100%+1.25rem)] px-2.5';

/** Mesmas categorias e ordem de `base`, com os números de agora (0 se sumiram no filtro). */
function fixed(bars: Bar[], base: Bar[]): Bar[] {
  const now = new Map(bars.map((b) => [b.label, b.n]));
  const known = new Set(base.map((b) => b.label));
  return [
    ...base.filter((b) => b.n > 0).map((b) => ({ label: b.label, n: now.get(b.label) ?? 0 })),
    ...bars.filter((b) => b.n > 0 && !known.has(b.label)),
  ];
}

/** Rosca com legenda (cor, nome, número e %). */
export function Donut({ bars, base = bars, total, title, selected, onPick }: ChartProps) {
  const shown = fixed(bars, base);
  const names = shortLabels(shown.map((b) => b.label));
  const sum = shown.reduce((s, b) => s + b.n, 0) || 1;
  const many = shown.filter((b) => b.n > 0).length > 1;
  return (
    <div className="flex flex-wrap items-center gap-5">
      <svg
        viewBox="-90 -90 180 180"
        className="size-36 shrink-0"
        role="img"
        aria-label={`${title}: ${resumo(
          shown.filter((b) => b.n > 0),
          total,
        )}`}
      >
        {shown.map((b, i) => {
          const start = (shown.slice(0, i).reduce((s, x) => s + x.n, 0) / sum) * 100;
          const len = (b.n / sum) * 100;
          const gap = many ? Math.min(0.8, len / 2) : 0;
          return (
            <circle
              key={b.label}
              r={70}
              pathLength={100}
              strokeWidth={22}
              transform="rotate(-90)"
              onClick={canPick(b, onPick) ? () => onPick!(b.label) : undefined}
              className={clsx(
                'fill-none motion-safe:transition-[stroke-dasharray,stroke-dashoffset,opacity]',
                MOVE,
                canPick(b, onPick) && 'cursor-pointer',
                faded(b, selected),
              )}
              style={{
                stroke: color(i),
                strokeDasharray: `${len - gap} ${100 - len + gap}`,
                strokeDashoffset: -start,
                pointerEvents: b.n ? 'stroke' : 'none',
                visibility: b.n ? undefined : 'hidden',
              }}
            >
              <title>{tip(b, total)}</title>
            </circle>
          );
        })}
        <text
          y={10}
          textAnchor="middle"
          className="fill-fg font-display text-[32px] font-extrabold"
        >
          {total}
        </text>
      </svg>
      <ul
        className="min-w-0 flex-1 space-y-0.5 text-sm"
        aria-hidden={onPick ? undefined : true}
        aria-label={onPick ? `${title}: escolha para filtrar` : undefined}
      >
        {shown.map((b, i) => {
          const inner = (
            <>
              <span className="size-2.5 shrink-0 rounded-full" style={{ background: color(i) }} />
              <span className="min-w-0 flex-1 break-words">{names[i]}</span>
              <span className="shrink-0 tabular-nums">
                <strong>{b.n}</strong>{' '}
                <span className="inline-block w-9 text-right text-fg-muted">
                  {pct(b.n, total)}%
                </span>
              </span>
            </>
          );
          const row = clsx(BLEED, 'flex min-h-8 items-center gap-2');
          return (
            <li
              key={b.label}
              className={clsx('transition-opacity', b.n ? faded(b, selected) : 'opacity-50')}
            >
              {canPick(b, onPick) ? (
                <button
                  type="button"
                  aria-pressed={selected === b.label}
                  aria-label={pickLabel(b, total, selected)}
                  onClick={() => onPick!(b.label)}
                  className={clsx(PICK_BTN, row, 'text-left', selected === b.label && 'font-bold')}
                >
                  {inner}
                </button>
              ) : (
                <span className={row}>{inner}</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Colunas verticais, com o número em cima de cada uma. */
export function Columns({
  bars,
  base = bars,
  total,
  title,
  fill = 'var(--chart-1)',
  selected,
  onPick,
}: ChartProps & { fill?: string }) {
  const shown = fixed(bars, base);
  const top = Math.max(1, ...shown.map((b) => b.n));
  return (
    <figure
      role={onPick ? undefined : 'img'}
      aria-label={`${title}: ${resumo(shown, total)}`}
      className="m-0 flex grow flex-col"
    >
      <div
        aria-hidden="true"
        className="flex min-h-44 grow items-end justify-around gap-2 border-b border-fg/15"
      >
        {shown.map((b) => (
          <div
            key={b.label}
            title={tip(b, total)}
            onClick={canPick(b, onPick) ? () => onPick!(b.label) : undefined}
            className={clsx(
              'relative min-w-0 flex-1 self-stretch transition-opacity',
              canPick(b, onPick) && 'cursor-pointer',
              faded(b, selected),
            )}
          >
            <div
              className={clsx(
                'absolute inset-x-0 bottom-0 mx-auto max-w-12 rounded-t-xl motion-safe:transition-[height]',
                MOVE,
              )}
              style={{
                height: `calc((100% - 1.5rem) * ${b.n / top})`,
                background: soft(fill),
              }}
            >
              <span className="absolute inset-x-0 bottom-full mb-0.5 text-center text-sm font-bold tabular-nums">
                {b.n}
              </span>
            </div>
          </div>
        ))}
      </div>
      <div aria-hidden={onPick ? undefined : true} className="flex justify-around gap-2 pt-1">
        {shown.map((b) => {
          const box =
            'flex min-h-11 min-w-0 flex-1 items-center justify-center text-center text-xs leading-tight sm:text-sm';
          return canPick(b, onPick) ? (
            <button
              key={b.label}
              type="button"
              aria-pressed={selected === b.label}
              aria-label={pickLabel(b, total, selected)}
              onClick={() => onPick!(b.label)}
              className={clsx(
                PICK_BTN,
                box,
                faded(b, selected),
                selected === b.label && 'font-bold',
              )}
            >
              {b.label}
            </button>
          ) : (
            <span key={b.label} className={clsx(box, 'text-fg-muted')}>
              {b.label}
            </span>
          );
        })}
      </div>
    </figure>
  );
}

/** Barras horizontais: boas para nomes longos (cidade, bairro, renda). */
export function HBars({
  bars: now,
  base = now,
  total,
  title,
  fill = 'var(--chart-1)',
  selected,
  onPick,
}: ChartProps & { fill?: string }) {
  const bars = fixed(now, base);
  const top = Math.max(1, ...bars.map((b) => b.n));
  const names = shortLabels(bars.map((b) => b.label));
  const slots = Math.max(bars.length, 1);
  const grade: CSSProperties = {
    gridTemplateRows: `repeat(${slots}, minmax(2rem, 1fr))`,
    maxHeight: `${slots * 3}rem`,
  };
  return (
    <figure
      role={onPick ? undefined : 'img'}
      aria-label={`${title}: ${resumo(bars, total)}`}
      className="m-0 flex grow flex-col justify-center"
    >
      <div aria-hidden={onPick ? undefined : true} className="grid grow" style={grade}>
        {bars.map((b, i) => {
          const pick = canPick(b, onPick);
          const row = clsx(
            BLEED,
            'grid grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)_2rem] items-center gap-3 text-left text-sm transition-opacity sm:grid-cols-[minmax(0,9rem)_minmax(0,1fr)_2rem]',
            pick && PICK_BTN,
            b.n ? faded(b, selected) : 'opacity-50',
          );
          const inner = (
            <>
              <span className={clsx('truncate', selected === b.label && 'font-bold')}>
                {names[i]}
              </span>
              <span aria-hidden="true" className="block h-3.5 rounded-full bg-fg/5">
                <span
                  className={clsx('block h-full rounded-full motion-safe:transition-[width]', MOVE)}
                  style={{
                    width: `${(b.n / top) * 100}%`,
                    background: soft(fill),
                    minWidth: b.n ? '0.875rem' : undefined,
                  }}
                />
              </span>
              <strong className="text-right tabular-nums">{b.n}</strong>
            </>
          );
          return pick ? (
            <button
              key={b.label}
              type="button"
              title={tip(b, total)}
              aria-pressed={selected === b.label}
              aria-label={pickLabel(b, total, selected)}
              onClick={() => onPick!(b.label)}
              className={row}
            >
              {inner}
            </button>
          ) : (
            <div key={b.label} title={tip(b, total)} className={row}>
              {inner}
            </div>
          );
        })}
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
  const top = Math.max(1, ...groups.flatMap((g) => g.values));
  const desc = groups
    .map((g) => `${g.label}: ${series.map((s, i) => `${s} ${g.values[i]}`).join(', ')}`)
    .join('; ');
  // "Integrado · Farmácia" → "Farmácia" quando só há uma modalidade.
  const umaModalidade = new Set(series.map((s) => s.split(' · ')[0])).size === 1;
  return (
    <figure role="img" aria-label={`${title}: ${desc}`} className="m-0 flex grow flex-col gap-3">
      <ul aria-hidden="true" className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {series.map((s, i) => (
          <li key={s} className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full" style={{ background: color(i) }} />
            {umaModalidade ? s.split(' · ').slice(1).join(' · ') || s : s}
          </li>
        ))}
      </ul>
      <div
        aria-hidden="true"
        className="flex min-h-44 grow items-end justify-around gap-3 border-b border-fg/15"
      >
        {groups.map((g) => (
          <div key={g.label} className="flex min-w-0 flex-1 justify-center gap-1.5 self-stretch">
            {g.values.map((v, i) => (
              <div key={series[i]} className="relative max-w-12 min-w-0 flex-1">
                <div
                  className={clsx(
                    'absolute inset-x-0 bottom-0 rounded-t-xl motion-safe:transition-[height]',
                    MOVE,
                  )}
                  style={{ height: `calc((100% - 1.5rem) * ${v / top})`, background: color(i) }}
                >
                  <span className="absolute inset-x-0 bottom-full mb-0.5 text-center text-sm font-bold tabular-nums">
                    {v}
                  </span>
                </div>
              </div>
            ))}
          </div>
        ))}
      </div>
      <div aria-hidden="true" className="-mt-1 flex justify-around gap-3">
        {groups.map((g) => (
          <span key={g.label} className="min-w-0 flex-1 text-center text-sm tabular-nums">
            {g.label}
          </span>
        ))}
      </div>
    </figure>
  );
}
