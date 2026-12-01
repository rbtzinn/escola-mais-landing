import type { Values } from './schema';

const OLD_KEY = 'matricula:rascunho';
/** Um rascunho por formulário (Integrado e Subsequente não se misturam). */
const key = (slug: string) => `${OLD_KEY}:${slug}`;

export interface Draft {
  values: Values;
  step: number;
}

/** Rascunho salvo neste aparelho. Sem armazenamento (modo privado), simplesmente não salva. */
export function loadDraft(slug: string): Draft | null {
  try {
    // O rascunho de antes da separação era do formulário único: vale para o Integrado.
    const raw =
      localStorage.getItem(key(slug)) ??
      (slug === 'integrado' ? localStorage.getItem(OLD_KEY) : null);
    if (!raw) return null;
    const d = JSON.parse(raw) as Draft;
    return d && typeof d === 'object' && d.values ? d : null;
  } catch {
    return null;
  }
}

export function saveDraft(slug: string, d: Draft) {
  try {
    localStorage.setItem(key(slug), JSON.stringify(d));
  } catch {
    // Sem espaço ou sem permissão: segue sem rascunho.
  }
}

export function clearDraft(slug: string) {
  try {
    localStorage.removeItem(key(slug));
    localStorage.removeItem(OLD_KEY);
  } catch {
    // nada a fazer
  }
}

/** Último ano ou semestre que a planilha informou, para o título já abrir certo na próxima vez. */
export function loadPeriod(slug: string): string {
  try {
    return localStorage.getItem(`matricula:periodo:${slug}`) ?? '';
  } catch {
    return '';
  }
}

export function savePeriod(slug: string, periodo: string) {
  try {
    localStorage.setItem(`matricula:periodo:${slug}`, periodo);
  } catch {
    // Sem armazenamento: o título usa o ano padrão até a planilha responder.
  }
}
