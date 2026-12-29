import { courseKey, filterRecords, type Rec } from './adminData';
import { normalizeText } from './text';

/**
 * Números dos gráficos do painel, a partir das matrículas ativas (sem as canceladas) de um
 * período. Funções puras: a tela só desenha.
 */

export interface Bar {
  label: string;
  n: number;
}

export const DIST_COLUMN = 'Distância da escola (km)';

/** Faixas de distância até a escola, em linha reta. */
export const FAIXAS = [
  { label: 'Até 2 km', max: 2 },
  { label: '2 a 5 km', max: 5 },
  { label: '5 a 10 km', max: 10 },
  { label: '10 a 20 km', max: 20 },
  { label: 'Mais de 20 km', max: Infinity },
];

export const IDADES = [
  { label: 'Até 14', max: 14 },
  { label: '15', max: 15 },
  { label: '16', max: 16 },
  { label: '17', max: 17 },
  { label: '18 a 20', max: 20 },
  { label: '21 a 29', max: 29 },
  { label: '30 ou mais', max: Infinity },
];

/** Chave do lugar igual à do script da planilha: "bairro|cidade|uf", sem acento e minúsculo. */
export function placeKey(bairro: string, cidade: string, uf: string): string {
  return [bairro, cidade, uf].map((x) => normalizeText(x).replace(/\s+/g, ' ')).join('|');
}

/** "12,3" ou "12.3" → 12.3; vazio ou inválido → null. */
export function parseKm(s: string): number | null {
  const t = String(s ?? '')
    .trim()
    .replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** Idade na data de hoje, por "dd/mm/aaaa". */
export function ageAtToday(nasc: string, today: Date): number | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(nasc ?? '').trim());
  if (!m) return null;
  let age = today.getFullYear() - Number(m[3]);
  const d = today.getMonth() + 1 - Number(m[2]);
  if (d < 0 || (d === 0 && today.getDate() < Number(m[1]))) age--;
  return age >= 0 && age < 120 ? age : null;
}

/** Conta os valores e ordena do maior para o menor; acima de `top`, o resto vira "Outros". */
export function countBars(values: string[], top = Infinity, outros = 'Outros'): Bar[] {
  const m = new Map<string, number>();
  for (const v of values) {
    const k = v.trim();
    if (k) m.set(k, (m.get(k) ?? 0) + 1);
  }
  const all = [...m.entries()]
    .map(([label, n]) => ({ label, n }))
    .sort((a, b) => b.n - a.n || a.label.localeCompare(b.label, 'pt-BR'));
  if (all.length <= top) return all;
  const rest = all.slice(top).reduce((s, b) => s + b.n, 0);
  return [...all.slice(0, top), { label: outros, n: rest }];
}

/**
 * Conta os valores nas barras de `base`, na mesma ordem (0 se sumiram); o que não tem barra própria
 * entra na de "Outros". Assim, ao filtrar, nenhuma barra some nem troca de lugar.
 */
export function countOnBase(values: string[], base: Bar[]): Bar[] {
  const out = base.map((b) => ({ label: b.label, n: 0 }));
  const byLabel = new Map(out.map((b) => [b.label, b]));
  const group = out.find((b) => isGroupBar(b.label));
  for (const v of values) {
    const k = v.trim();
    const bar = k ? (byLabel.get(k) ?? group) : undefined;
    if (bar) bar.n++;
  }
  return out;
}

const SEM = 'Sem informação';

/** Nome da faixa de um número ("2 a 5 km"), ou "Sem informação". */
function bandLabel(v: number | null, faixas: { label: string; max: number }[]): string {
  return v == null ? SEM : (faixas.find((f) => v <= f.max)?.label ?? SEM);
}

/** Conta em faixas fixas (na ordem das faixas), mais "Sem informação" se houver. */
function bands(values: (number | null)[], faixas: { label: string; max: number }[]): Bar[] {
  const out = faixas.map((f) => ({ label: f.label, n: 0 }));
  let sem = 0;
  for (const v of values) {
    if (v == null) {
      sem++;
      continue;
    }
    const i = faixas.findIndex((f) => v <= f.max);
    out[i].n++;
  }
  return sem ? [...out, { label: SEM, n: sem }] : out;
}

export interface Point {
  label: string;
  n: number;
  lat: number;
  lng: number;
}

export interface Charts {
  total: number;
  cidades: Bar[];
  bairros: Bar[];
  distancia: Bar[];
  /** Média da distância (km) de quem tem distância calculada. */
  mediaKm: number | null;
  idade: Bar[];
  sexo: Bar[];
  cor: Bar[];
  renda: Bar[];
  escola: Bar[];
  /** Bairros com coordenadas, para o mapa (com quantos alunos cada). */
  pontos: Point[];
}

/** Gráficos que filtram o painel ao clicar (e o nome deles no endereço: ?bairro=...). */
export const DIMS = [
  'busca',
  'curso',
  'status',
  'cidade',
  'bairro',
  'distancia',
  'idade',
  'sexo',
  'cor',
  'renda',
  'escola',
] as const;
export type Dim = (typeof DIMS)[number];
/** Filtros ativos: gráfico → barra escolhida. Vários somam (aluno precisa bater em todos). */
export type Filters = Partial<Record<Dim, string>>;

export const DIM_LABEL: Record<Dim, string> = {
  busca: 'Busca',
  curso: 'Curso',
  status: 'Status',
  cidade: 'Cidade',
  bairro: 'Bairro',
  distancia: 'Distância',
  idade: 'Idade',
  sexo: 'Sexo',
  cor: 'Cor ou raça',
  renda: 'Renda',
  escola: 'Ensino médio',
};

/** Barras que juntam vários valores ("Outros"): não filtram. */
export const isGroupBar = (label: string) =>
  label === 'Outros' || label === 'Outras cidades' || label === 'Outros bairros';

const colOf = (header: string[], name: string) => {
  const i = header.indexOf(name);
  return (r: Rec) => (i >= 0 ? String(r.row[i] ?? '').trim() : '');
};

/**
 * Em que barra de cada gráfico o aluno cai (o mesmo nome que a barra mostra). "busca" não é
 * barra: é o texto digitado (nome, CPF ou protocolo, como na aba Matrículas).
 */
export function buckets(header: string[], today = new Date()): Record<Dim, (r: Rec) => string> {
  const col = (name: string) => colOf(header, name);
  const bairro = col('Bairro');
  const cidade = col('Cidade (Endereço)');
  const dist = col(DIST_COLUMN);
  const nasc = col('Data de nascimento');
  return {
    busca: (r) => r.nome,
    curso: courseKey,
    status: (r) => r.status,
    cidade,
    bairro: (r) => (bairro(r) && cidade(r) ? `${bairro(r)} · ${cidade(r)}` : ''),
    distancia: (r) => bandLabel(parseKm(dist(r)), FAIXAS),
    idade: (r) => bandLabel(ageAtToday(nasc(r), today), IDADES),
    sexo: col('Sexo'),
    cor: col('Cor ou raça'),
    renda: col('Renda da família por mês'),
    escola: col('Essa escola era'),
  };
}

/** Só as matrículas que batem com todos os filtros. */
export function filterRecs(
  header: string[],
  recs: Rec[],
  filters: Filters,
  today = new Date(),
): Rec[] {
  const on = DIMS.filter((d) => d !== 'busca' && filters[d]);
  const found = filters.busca
    ? filterRecords(recs, { busca: filters.busca, curso: '', status: '' })
    : recs;
  if (!on.length) return found;
  const b = buckets(header, today);
  return found.filter((r) => on.every((d) => b[d](r) === filters[d]));
}

const FIELD: Partial<Record<Dim, keyof Charts>> = {
  cidade: 'cidades',
  bairro: 'bairros',
  distancia: 'distancia',
  idade: 'idade',
  sexo: 'sexo',
  cor: 'cor',
  renda: 'renda',
  escola: 'escola',
};

/**
 * Gráficos com filtros: tudo segue os filtros, menos o próprio gráfico filtrado, que segue os
 * outros filtros (assim dá para ver a barra escolhida entre as demais e trocar de barra).
 * `totais` traz o total de cada gráfico filtrado (para a porcentagem).
 */
export function filteredCharts(
  header: string[],
  recs: Rec[],
  filters: Filters,
  locais: Record<string, [number, number]> = {},
  today = new Date(),
): Charts & { totais: Partial<Record<Dim, number>> } {
  const out = charts(header, filterRecs(header, recs, filters, today), locais, today);
  const totais: Partial<Record<Dim, number>> = {};
  for (const d of DIMS) {
    const field = FIELD[d];
    if (!filters[d] || !field) continue;
    const rest = { ...filters, [d]: undefined };
    const c = charts(header, filterRecs(header, recs, rest, today), locais, today);
    Object.assign(out, { [field]: c[field] });
    totais[d] = c.total;
  }
  return { ...out, totais };
}

export function charts(
  header: string[],
  recs: Rec[],
  locais: Record<string, [number, number]> = {},
  today = new Date(),
): Charts {
  const ativos = recs.filter((r) => r.status !== 'Cancelado');
  const col = (name: string) => colOf(header, name);
  const b = buckets(header, today);
  const bairro = col('Bairro');
  const cidade = col('Cidade (Endereço)');
  const uf = col('Estado (Endereço)');
  const dist = col(DIST_COLUMN);
  const kms = ativos.map((r) => parseKm(dist(r)));
  const known = kms.filter((k): k is number => k != null);

  const pontos = new Map<string, Point>();
  for (const r of ativos) {
    const c = cidade(r);
    if (!c) continue;
    const u = uf(r) || 'PE';
    const b = bairro(r);
    const kb = placeKey(b, c, u);
    const kc = placeKey('', c, u);
    const key = b && locais[kb] ? kb : locais[kc] ? kc : '';
    if (!key) continue;
    const p = pontos.get(key);
    if (p) p.n++;
    else
      pontos.set(key, {
        label: key === kb ? `${b} · ${c}` : c,
        n: 1,
        lat: locais[key][0],
        lng: locais[key][1],
      });
  }

  return {
    total: ativos.length,
    cidades: countBars(ativos.map(b.cidade), 8, 'Outras cidades'),
    bairros: countBars(ativos.map(b.bairro), 10, 'Outros bairros'),
    distancia: bands(kms, FAIXAS),
    mediaKm: known.length ? known.reduce((s, k) => s + k, 0) / known.length : null,
    idade: bands(
      ativos.map((r) => ageAtToday(col('Data de nascimento')(r), today)),
      IDADES,
    ),
    sexo: countBars(ativos.map(b.sexo)),
    cor: countBars(ativos.map(b.cor)),
    renda: countBars(ativos.map(b.renda)),
    escola: countBars(ativos.map(b.escola)),
    pontos: [...pontos.values()].sort((a, b) => b.n - a.n),
  };
}

/** Comparativo entre períodos: [período, modalidade, curso, matrículas, pendentes] da planilha. */
export function compareYears(
  rows: unknown[][],
): { periodo: string; cursos: Bar[]; total: number }[] {
  const by = new Map<string, Bar[]>();
  for (const r of rows) {
    const [periodo, modalidade, curso, n] = r as [string, string, string, number];
    const list = by.get(String(periodo)) ?? [];
    list.push({ label: [modalidade, curso].filter(Boolean).join(' · '), n: Number(n) || 0 });
    by.set(String(periodo), list);
  }
  return [...by.entries()]
    .sort(([a], [b]) => a.localeCompare(b, 'pt-BR', { numeric: true }))
    .map(([periodo, cursos]) => ({ periodo, cursos, total: cursos.reduce((s, c) => s + c.n, 0) }));
}
