import clsx from 'clsx';
import type { Rec } from '@/lib/adminData';
import { charts, compareYears, FAIXAS, type Bar, type Point } from '@/lib/charts';
import { Card } from './ui';

const pct = (n: number, total: number) => (total ? Math.round((n / total) * 100) : 0);
const km = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 1 });

/** Barras horizontais com o número e a porcentagem escritos (o gráfico não depende só da cor). */
function BarList({
  bars,
  total,
  tone = 'primary',
}: {
  bars: Bar[];
  total: number;
  tone?: 'primary' | 'pink' | 'ok';
}) {
  const max = Math.max(1, ...bars.map((b) => b.n));
  return (
    <ul className="space-y-2.5">
      {bars.map((b) => (
        <li key={b.label}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 font-semibold break-words">{b.label}</span>
            <span className="shrink-0 tabular-nums">
              <strong>{b.n}</strong> <span className="text-fg-muted">· {pct(b.n, total)}%</span>
            </span>
          </div>
          <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-fg/10" aria-hidden="true">
            <div
              className={clsx(
                'h-full rounded-full',
                tone === 'primary' && 'bg-primary',
                tone === 'pink' && 'bg-pink',
                tone === 'ok' && 'bg-ok',
              )}
              style={{ width: `${(b.n / max) * 100}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

function ChartCard({
  title,
  bars,
  total,
  tone,
  note,
}: {
  title: string;
  bars: Bar[];
  total: number;
  tone?: 'primary' | 'pink' | 'ok';
  note?: string;
}) {
  if (!bars.some((b) => b.n > 0)) return null;
  return (
    <Card title={title}>
      {note && <p className="-mt-1 mb-3 text-sm text-fg-muted">{note}</p>}
      <BarList bars={bars} total={total} tone={tone} />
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
  const anos = compareYears(rows);
  if (anos.length === 0) return null;
  const cursos = [...new Set(anos.flatMap((a) => a.cursos.map((c) => c.label)))].sort();
  const max = Math.max(1, ...anos.flatMap((a) => a.cursos.map((c) => c.n)));
  return (
    <Card title="Comparar anos">
      <p className="-mt-1 mb-3 text-sm text-fg-muted">
        Matrículas ativas por curso em cada ano ou semestre.
      </p>
      <div className="space-y-5">
        {cursos.map((curso) => (
          <div key={curso}>
            <p className="text-sm font-bold">{curso}</p>
            <ul className="mt-1.5 space-y-1.5">
              {anos.map((a) => {
                const n = a.cursos.find((c) => c.label === curso)?.n ?? 0;
                return (
                  <li
                    key={a.periodo}
                    className="grid grid-cols-[4rem_minmax(0,1fr)_2.5rem] items-center gap-2 text-sm"
                  >
                    <span className="text-fg-muted tabular-nums">{a.periodo}</span>
                    <span
                      className="h-2.5 overflow-hidden rounded-full bg-fg/10"
                      aria-hidden="true"
                    >
                      <span
                        className="block h-full rounded-full bg-primary"
                        style={{ width: `${(n / max) * 100}%` }}
                      />
                    </span>
                    <strong className="text-right tabular-nums">{n}</strong>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
        <p className="border-t border-fg/10 pt-3 text-sm">
          Total:{' '}
          {anos.map((a, i) => (
            <span key={a.periodo}>
              {i > 0 && ' · '}
              {a.periodo} <strong className="tabular-nums">{a.total}</strong>
            </span>
          ))}
        </p>
      </div>
    </Card>
  );
}

export function Charts({
  header,
  recs,
  locais,
  comparativo,
  periodo,
}: {
  header: string[];
  recs: Rec[];
  locais: Record<string, [number, number]>;
  comparativo: unknown[][];
  periodo: string;
}) {
  const c = charts(header, recs, locais);
  const escola = locais.escola;
  const semDistancia = c.distancia.find((b) => b.label === 'Sem informação')?.n ?? 0;
  return (
    <div className="space-y-6">
      {c.total === 0 ? (
        <Card>
          <p className="text-fg-muted">
            Nenhuma matrícula ativa{periodo ? ` em ${periodo}` : ''} ainda.
          </p>
        </Card>
      ) : (
        <>
          <section aria-labelledby="g-onde" className="space-y-4">
            <h2 id="g-onde" className="font-display text-3xl font-extrabold">
              Onde moram
            </h2>
            <div className="grid gap-6 lg:grid-cols-2">
              <ChartCard title="Por cidade" bars={c.cidades} total={c.total} />
              <ChartCard title="Por bairro" bars={c.bairros} total={c.total} tone="pink" />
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
                <BarList bars={c.distancia} total={c.total} tone="ok" />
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
              <ChartCard title="Idade" bars={c.idade} total={c.total} note="Idade hoje." />
              <ChartCard title="Sexo" bars={c.sexo} total={c.total} tone="pink" />
              <ChartCard title="Cor ou raça" bars={c.cor} total={c.total} />
              <ChartCard title="Renda da família" bars={c.renda} total={c.total} tone="ok" />
              <ChartCard
                title="Onde fez o ensino médio"
                bars={c.escola}
                total={c.total}
                tone="pink"
              />
            </div>
          </section>
        </>
      )}
      <CompareYears rows={comparativo} />
    </div>
  );
}
