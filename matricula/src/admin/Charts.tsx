import clsx from 'clsx';
import type { Rec } from '@/lib/adminData';
import {
  compareYears,
  FAIXAS,
  filteredCharts,
  filterRecs,
  type Bar,
  type Dim,
  type Filters,
  type Point,
} from '@/lib/charts';
import { Columns, Donut, GroupedColumns, HBars } from './ChartKit';
import { ChartFilters, ChartTable } from './ChartTable';
import { Card } from './ui';

const km = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 });

type Kind = 'donut' | 'columns' | 'hbars';

/** Clicar numa barra: liga, troca ou (na mesma barra) tira o filtro daquele gráfico. */
export type OnFilter = (dim: Dim, value: string | undefined, replace?: boolean) => void;

/** Um gráfico num cartão: pizza, colunas ou barras com eixo. Clicar numa barra filtra o painel. */
function ChartCard({
  title,
  bars,
  total,
  kind,
  fill,
  note,
  dim,
  filters,
  onFilter,
}: {
  title: string;
  bars: Bar[];
  total: number;
  kind: Kind;
  fill?: string;
  note?: string;
  dim: Dim;
  filters: Filters;
  onFilter: OnFilter;
}) {
  if (!bars.some((b) => b.n > 0)) return null;
  const selected = filters[dim];
  const pick = {
    selected,
    onPick: (label: string) => onFilter(dim, label === selected ? undefined : label),
  };
  return (
    <Card title={title}>
      {note && <p className="-mt-1 mb-3 text-sm text-fg-muted">{note}</p>}
      {kind === 'donut' && <Donut bars={bars} total={total} title={title} {...pick} />}
      {kind === 'columns' && (
        <Columns bars={bars} total={total} title={title} fill={fill} {...pick} />
      )}
      {kind === 'hbars' && <HBars bars={bars} total={total} title={title} fill={fill} {...pick} />}
    </Card>
  );
}

/**
 * Mapa simples: a escola no centro, anéis de 2, 5, 10 e 20 km e um círculo por bairro (maior quanto
 * mais alunos). Sem mapa de ruas por baixo: mostra direção e distância, não o endereço.
 */
function DistanceMap({ pontos, escola }: { pontos: Point[]; escola: [number, number] }) {
  const [lat0, lng0] = escola;
  const xy = (p: { lat: number; lng: number }) => ({
    x: (p.lng - lng0) * 111.32 * Math.cos((lat0 * Math.PI) / 180),
    y: -(p.lat - lat0) * 110.57,
  });
  const placed = pontos.map((p) => ({ ...p, ...xy(p), d: Math.hypot(xy(p).x, xy(p).y) }));
  // Escala até o anel que cobre quase todos (quem mora muito longe fica na borda, com seta).
  const sorted = placed.map((p) => p.d).sort((a, b) => a - b);
  const p90 = sorted[Math.floor(sorted.length * 0.9)] ?? 5;
  const R = [5, 10, 20, 50, 100].find((r) => r >= p90) ?? 100;
  const rings = [2, 5, 10, 20, 50, 100].filter((r) => r <= R);
  const S = 150 / R; // 150 = raio do desenho
  const maxN = Math.max(1, ...placed.map((p) => p.n));
  const top = [...placed].sort((a, b) => b.n - a.n).slice(0, 5);
  const resumo = top.map((p) => `${p.label}: ${p.n} aluno(s), ${km(p.d)} km`).join('; ');

  return (
    <figure>
      <svg
        viewBox="-170 -170 340 340"
        className="mx-auto block w-full max-w-md"
        role="img"
        aria-label={`Mapa de distância até a escola. Bairros com mais alunos: ${resumo}.`}
      >
        {rings.map((r) => (
          <g key={r}>
            <circle r={r * S} className="fill-none stroke-fg/20" strokeDasharray="3 4" />
            <text x={4} y={-r * S - 3} className="fill-fg-muted text-[9px]">
              {r} km
            </text>
          </g>
        ))}
        <text x={0} y={-160} textAnchor="middle" className="fill-fg-muted text-[10px] font-bold">
          N
        </text>
        {placed.map((p) => {
          const far = p.d > R;
          const k = far ? (R * S) / (p.d * S) : 1;
          return (
            <circle
              key={p.label}
              cx={p.x * S * k}
              cy={p.y * S * k}
              r={4 + 10 * Math.sqrt(p.n / maxN)}
              className={clsx('stroke-surface', far ? 'fill-pink/70' : 'fill-primary/60')}
            >
              <title>{`${p.label}: ${p.n} aluno(s), ${km(p.d)} km`}</title>
            </circle>
          );
        })}
        {top.map((p) => {
          const k = p.d > R ? R / p.d : 1;
          return (
            <text
              key={p.label}
              x={p.x * S * k}
              y={p.y * S * k - 12 - 8 * Math.sqrt(p.n / maxN)}
              textAnchor="middle"
              className="fill-fg text-[9px] font-semibold"
            >
              {p.label.split(' · ')[0]}
            </text>
          );
        })}
        <rect x={-6} y={-6} width={12} height={12} rx={2} className="fill-accent stroke-fg" />
      </svg>
      <figcaption className="mt-2 text-sm text-fg-muted">
        O quadrado amarelo é a escola. Cada círculo é um bairro (maior = mais alunos); os rosa moram
        além do último anel. Distância em linha reta, pelo bairro.
      </figcaption>
    </figure>
  );
}

function CompareYears({ rows }: { rows: unknown[][] }) {
  const anos = [...compareYears(rows)].sort((a, b) => periodKey(a.periodo) - periodKey(b.periodo));
  if (anos.length === 0) return null;
  const cursos = [...new Set(anos.flatMap((a) => a.cursos.map((c) => c.label)))].sort();
  return (
    <Card title="Comparar anos">
      <p className="-mt-1 mb-3 text-sm text-fg-muted">
        Matrículas ativas por curso em cada ano ou semestre.
      </p>
      <GroupedColumns
        title="Matrículas por curso em cada ano"
        series={cursos}
        groups={anos.map((a) => ({
          label: a.periodo,
          values: cursos.map((c) => a.cursos.find((x) => x.label === c)?.n ?? 0),
        }))}
      />
      <p className="mt-3 border-t border-fg/10 pt-3 text-sm">
        Total:{' '}
        {anos.map((a, i) => (
          <span key={a.periodo}>
            {i > 0 && ' · '}
            {a.periodo} <strong className="tabular-nums">{a.total}</strong>
          </span>
        ))}
      </p>
    </Card>
  );
}

const periodKey = (p: string) =>
  Number(p.slice(0, 4)) * 10 + (p.length > 4 ? Number(p.slice(5)) : 0);

export function Charts({
  header,
  recs,
  locais,
  comparativo,
  periodo,
  filters,
  onFilter,
  onOpen,
}: {
  header: string[];
  /** Todas as matrículas do período (o filtro é aplicado aqui, gráfico por gráfico). */
  recs: Rec[];
  locais: Record<string, [number, number]>;
  comparativo: unknown[][];
  periodo: string;
  filters: Filters;
  onFilter: OnFilter;
  onOpen: (r: Rec) => void;
}) {
  const c = filteredCharts(header, recs, filters, locais);
  const f = { filters, onFilter };
  const tot = (d: Dim) => c.totais[d] ?? c.total;
  const filtrando = Object.values(filters).some(Boolean);
  const escola = locais.escola;
  const semDistancia = c.distancia.find((b) => b.label === 'Sem informação')?.n ?? 0;
  return (
    <div className="space-y-6">
      <ChartFilters recs={recs} filters={filters} onFilter={onFilter} />
      {c.total === 0 ? (
        <Card>
          <p className="text-fg-muted">
            {filtrando
              ? 'Nenhuma matrícula ativa com esses filtros.'
              : `Nenhuma matrícula ativa${periodo ? ` em ${periodo}` : ''} ainda.`}
          </p>
        </Card>
      ) : (
        <>
          <p className="text-sm text-fg-muted">
            Clique numa barra ou fatia para filtrar o painel todo (gráficos, visão geral e
            matrículas). Clique de novo para tirar.
          </p>
          <section aria-labelledby="g-onde" className="space-y-4">
            <h2 id="g-onde" className="font-display text-3xl font-extrabold">
              Onde moram
            </h2>
            <div className="grid gap-6 lg:grid-cols-2">
              <ChartCard
                title="Por cidade"
                bars={c.cidades}
                total={tot('cidade')}
                kind="hbars"
                dim="cidade"
                {...f}
              />
              <ChartCard
                title="Por bairro"
                bars={c.bairros}
                total={tot('bairro')}
                kind="hbars"
                fill="var(--chart-2)"
                dim="bairro"
                {...f}
              />
            </div>
          </section>

          <section aria-labelledby="g-dist" className="space-y-4">
            <h2 id="g-dist" className="font-display text-3xl font-extrabold">
              Distância da escola
            </h2>
            <div className="grid gap-6 lg:grid-cols-2">
              <Card title="Faixas de distância">
                {c.mediaKm != null && (
                  <p className="-mt-1 mb-3 text-sm text-fg-muted">
                    Em média, <strong className="text-fg">{km(c.mediaKm)} km</strong> em linha reta.
                  </p>
                )}
                <Columns
                  bars={c.distancia}
                  total={tot('distancia')}
                  title="Faixas de distância"
                  fill="var(--chart-3)"
                  selected={filters.distancia}
                  onPick={(l) => onFilter('distancia', l === filters.distancia ? undefined : l)}
                />
                {semDistancia > 0 && (
                  <p className="mt-3 text-sm text-fg-muted">
                    "Sem informação": matrícula antiga ou bairro que o mapa não achou. Na planilha,
                    rode <code className="font-mono">calcularDistancias</code> no Apps Script.
                  </p>
                )}
              </Card>
              {escola && c.pontos.length > 0 && (
                <Card title="Mapa">
                  <DistanceMap pontos={c.pontos} escola={escola} />
                </Card>
              )}
            </div>
            <p className="sr-only">Faixas usadas: {FAIXAS.map((f) => f.label).join(', ')}.</p>
          </section>

          <section aria-labelledby="g-perfil" className="space-y-4">
            <h2 id="g-perfil" className="font-display text-3xl font-extrabold">
              Perfil dos alunos
            </h2>
            <div className="grid gap-6 lg:grid-cols-2">
              <ChartCard
                title="Idade"
                bars={c.idade}
                total={tot('idade')}
                kind="columns"
                note="Idade hoje."
                dim="idade"
                {...f}
              />
              <ChartCard
                title="Sexo"
                bars={c.sexo}
                total={tot('sexo')}
                kind="donut"
                dim="sexo"
                {...f}
              />
              <ChartCard
                title="Cor ou raça"
                bars={c.cor}
                total={tot('cor')}
                kind="donut"
                dim="cor"
                {...f}
              />
              <ChartCard
                title="Onde fez o ensino médio"
                bars={c.escola}
                total={tot('escola')}
                kind="donut"
                dim="escola"
                {...f}
              />
              <ChartCard
                title="Renda da família"
                bars={c.renda}
                total={tot('renda')}
                kind="hbars"
                fill="var(--chart-3)"
                dim="renda"
                {...f}
              />
            </div>
          </section>
        </>
      )}
      <ChartTable
        header={header}
        recs={filterRecs(header, recs, filters)}
        filters={filters}
        onFilter={onFilter}
        onOpen={onOpen}
      />
      {filtrando && comparativo.length > 0 && (
        <p className="text-sm text-fg-muted">
          "Comparar anos" mostra todos os alunos, sem os filtros.
        </p>
      )}
      <CompareYears rows={comparativo} />
    </div>
  );
}
