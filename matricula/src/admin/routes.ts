import type { Modalidade } from '@/config';
import { DIMS, type Filters } from '@/lib/charts';

/** Abas do painel; cada uma tem o seu endereço dentro de /admin. */
export type Tab =
  | 'geral'
  | 'graficos'
  | 'alunos'
  | 'periodo'
  | 'formulario'
  | 'excecoes'
  | 'aprovados'
  | 'diploma'
  | 'usuarios';

const TAB_PATH: Record<Tab, string> = {
  geral: '',
  graficos: 'graficos',
  alunos: 'matriculas',
  periodo: 'periodo',
  formulario: 'formularios',
  excecoes: 'excecoes',
  aprovados: 'aprovados',
  diploma: 'diploma',
  usuarios: 'usuarios',
};

const FORM_PATH: Record<Modalidade, string> = {
  Integrado: 'formulariointegrado',
  Subsequente: 'formulariosubsequente',
};

export interface AdminRoute {
  tab: Tab;
  /** Formulário aberto na aba Formulário (null = tela de escolha). */
  form: Modalidade | null;
}

/** Começo do endereço do painel: /admin, /integrado/admin ou /subsequente/admin. */
function base(path: string): string {
  return /^(\/(integrado|subsequente))?\/admin/i.exec(path)?.[0] ?? '/admin';
}

/** Lê a aba (e o formulário) do endereço. Endereço desconhecido cai na Visão geral. */
export function parseAdminPath(path: string): AdminRoute {
  const rest = path
    .slice(base(path).length)
    .split('/')
    .filter(Boolean)
    .map((p) => p.toLowerCase());
  const tab = (Object.keys(TAB_PATH) as Tab[]).find((t) => TAB_PATH[t] && TAB_PATH[t] === rest[0]);
  if (!tab) return { tab: 'geral', form: null };
  const form =
    tab === 'formulario'
      ? ((Object.keys(FORM_PATH) as Modalidade[]).find((m) => FORM_PATH[m] === rest[1]) ?? null)
      : null;
  return { tab, form };
}

/** Monta o endereço da aba mantendo o começo atual (/admin ou /integrado/admin...). */
export function adminPath(route: AdminRoute, current = '/admin'): string {
  const parts = [base(current), TAB_PATH[route.tab]];
  if (route.tab === 'formulario' && route.form) parts.push(FORM_PATH[route.form]);
  return parts.filter(Boolean).join('/');
}

/** Filtros dos gráficos no endereço: ?bairro=Rio+Doce+·+Olinda&sexo=Feminino. */
export function parseFilters(search: string): Filters {
  const q = new URLSearchParams(search);
  const out: Filters = {};
  for (const d of DIMS) {
    const v = q.get(d)?.trim();
    if (v) out[d] = v;
  }
  return out;
}

export function filterQuery(filters: Filters): string {
  const q = new URLSearchParams();
  for (const d of DIMS) if (filters[d]) q.set(d, filters[d]);
  const s = q.toString();
  return s ? `?${s}` : '';
}
