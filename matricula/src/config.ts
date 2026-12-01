/**
 * Configuração da escola. A cada ano (ou semestre, no Subsequente), a secretaria troca o
 * período, os cursos e o salário mínimo aqui, sem mexer no resto do código.
 *
 * São dois formulários no mesmo site, cada um gravando na sua planilha:
 * - `/integrado` (e o endereço antigo, `/`) e `/integrado/admin`;
 * - `/subsequente` e `/subsequente/admin`.
 */

export type Modalidade = 'Integrado' | 'Subsequente';

/** Cursos por modalidade. Os dois ficam aqui porque o diploma e os anos antigos usam os dois. */
const CURSOS: Record<string, string[]> = {
  Integrado: ['Nutrição e Dietética', 'Farmácia'],
  Subsequente: ['Farmácia', 'Enfermagem'],
};

const env = import.meta.env as Record<string, string | undefined>;

/** O que muda de um formulário para o outro. */
export const FORMULARIOS = {
  Integrado: {
    slug: 'integrado',
    /**
     * Ano (Integrado) ou semestre (Subsequente) usado até o site ler o da planilha (trocado no
     * painel, aba Período). Vira o nome da aba na planilha.
     */
    periodo: '2027',
    appsScriptUrl: env.VITE_APPS_SCRIPT_URL_INTEGRADO || env.VITE_APPS_SCRIPT_URL || '',
    token: env.VITE_FORM_TOKEN_INTEGRADO || env.VITE_FORM_TOKEN || '',
  },
  Subsequente: {
    slug: 'subsequente',
    periodo: '2027.1',
    appsScriptUrl: env.VITE_APPS_SCRIPT_URL_SUBSEQUENTE || '',
    token: env.VITE_FORM_TOKEN_SUBSEQUENTE || env.VITE_FORM_TOKEN || '',
  },
} satisfies Record<
  Modalidade,
  { slug: string; periodo: string; appsScriptUrl: string; token: string }
>;

/** Título do formulário, da aba e da planilha: "2027 Matrícula Integrado ETE Chico Science". */
export function tituloFor(modalidade: Modalidade, periodo: string): string {
  return `${periodo} Matrícula ${modalidade} ETE Chico Science`;
}

/** Integrado vai por ano ("2028"); Subsequente, por semestre ("2028.1" ou "2028.2"). */
export function periodoValido(modalidade: Modalidade, periodo: unknown): periodo is string {
  const re = modalidade === 'Subsequente' ? /^\d{4}\.[12]$/ : /^\d{4}$/;
  return typeof periodo === 'string' && re.test(periodo);
}

/** Próximo ano ou semestre ("2027" → "2028"; "2027.1" → "2027.2"; "2027.2" → "2028.1"). */
export function proximoPeriodo(modalidade: Modalidade, periodo: string): string {
  const ano = Number(periodo.slice(0, 4));
  if (modalidade !== 'Subsequente') return String(ano + 1);
  return periodo.endsWith('.1') ? `${ano}.2` : `${ano + 1}.1`;
}

/** Modalidade pelo endereço: /subsequente... é o Subsequente; o resto (inclusive /) é o Integrado. */
export function modalidadeFromPath(path: string): Modalidade {
  return /^\/subsequente(\/|$)/i.test(path) ? 'Subsequente' : 'Integrado';
}

/** Endereço do painel: /admin, /integrado/admin ou /subsequente/admin. */
export function isAdminPath(path: string): boolean {
  return /^(\/(integrado|subsequente))?\/admin(\/|$)/i.test(path.replace(/\/+$/, '') || '/');
}

export function configFor(modalidade: Modalidade) {
  const f = FORMULARIOS[modalidade];
  return {
    escola: 'ETE Chico Science',
    /** Logo da escola (arquivo em public/). */
    logo: '/logo-ete.webp',
    modalidade,
    /** Parte do endereço deste formulário ("integrado" ou "subsequente"). */
    slug: f.slug,
    periodo: f.periodo,
    titulo: tituloFor(modalidade, f.periodo),
    /** Ano mais recente das listas de anos (o do período padrão, ou o de agora se já passou). */
    ano: Math.max(Number(f.periodo.slice(0, 4)), new Date().getFullYear()),
    /** Cabeçalho do comprovante de matrícula (o mesmo do diploma). */
    cabecalho: [
      'ESCOLA TÉCNICA ESTADUAL CHICO SCIENCE',
      'Avenida Brasil, s/n, Loteamento Rio Doce I/II Etapa, Lote C-2 – Rio Doce – Olinda/PE – CEP 53.150-470',
      'CNPJ 10.572.071/0616-85 · INEP 26.190.737 · Cadastro Escolar E-108102',
    ],
    /** Cursos das duas modalidades (o formulário só mostra os da sua). */
    cursos: CURSOS,
    /** Salário mínimo usado nas faixas de renda. */
    salarioMinimo: 1518,
    /** URL do app da web do Apps Script desta modalidade (variável de ambiente na Vercel). */
    appsScriptUrl: f.appsScriptUrl,
    /** Código simples contra envios de fora do formulário (não é senha; fica visível no site). */
    token: f.token,
  };
}

const path = typeof window === 'undefined' ? '/' : window.location.pathname;

export const CONFIG = configFor(modalidadeFromPath(path));

export type Config = ReturnType<typeof configFor>;
