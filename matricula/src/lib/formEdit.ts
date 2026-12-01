import type { Modalidade } from '@/config';
import { toRow } from './row';
import type { Cond, Field, FieldKind, Step, Values } from './schema';

/**
 * Edição do formulário pelo painel (aba Formulário). O formulário "de fábrica" está no código
 * (schema.ts); a escola guarda na planilha só o que mudou por cima dele (FormOverride), e o site
 * aplica ao abrir. Assim, pergunta nova no código continua aparecendo e nada se perde.
 */

/** Tipos de pergunta que dá para criar no painel. */
export type CustomKind =
  'text' | 'longtext' | 'choice' | 'multi' | 'select' | 'date' | 'cellphone' | 'email';

export const CUSTOM_KINDS: { kind: CustomKind; label: string; hint: string }[] = [
  { kind: 'text', label: 'Resposta curta', hint: 'Uma linha de texto' },
  { kind: 'longtext', label: 'Parágrafo', hint: 'Texto longo' },
  { kind: 'choice', label: 'Escolha uma', hint: 'Bolinhas: só uma opção' },
  { kind: 'multi', label: 'Caixas de seleção', hint: 'Marca várias opções' },
  { kind: 'select', label: 'Lista', hint: 'Lista para escolher uma (boa para muitas opções)' },
  { kind: 'date', label: 'Data', hint: 'dd/mm/aaaa' },
  { kind: 'cellphone', label: 'Celular', hint: '(81) 9 9999-9999' },
  { kind: 'email', label: 'E-mail', hint: 'Confere o formato' },
];

/** Nome do tipo de pergunta, para os cards do editor. */
export const KIND_LABEL: Record<FieldKind, string> = {
  text: 'Resposta curta',
  longtext: 'Parágrafo',
  name: 'Nome',
  cpf: 'CPF',
  rg: 'RG',
  date: 'Data',
  cellphone: 'Celular',
  phone: 'Telefone',
  email: 'E-mail',
  cep: 'CEP',
  choice: 'Escolha uma',
  select: 'Lista',
  uf: 'Estado',
  city: 'Cidade',
  multi: 'Caixas de seleção',
  grid: 'Grade',
  consent: 'Concordo',
};

export const hasOptions = (k: FieldKind) =>
  k === 'choice' || k === 'multi' || k === 'select' || k === 'grid';

/** Uma opção editada; `from` é o texto de fábrica dela (para as regras do código seguirem valendo). */
export interface OptionEdit {
  text: string;
  from?: string;
}

export interface FieldPatch {
  /** Pergunta criada no painel (não existe no código). */
  custom?: boolean;
  kind?: CustomKind;
  label?: string;
  hint?: string;
  placeholder?: string;
  options?: OptionEdit[];
  /** Linhas da grade. */
  rows?: string[];
  required?: boolean;
  other?: boolean;
  /** Regra de exibição nova: uma regra, ou null para "sempre aparece". */
  show?: Cond | null;
  removed?: boolean;
}

export interface StepPatch {
  id: string;
  custom?: boolean;
  title?: string;
  short?: string;
  description?: string;
  show?: Cond | null;
  removed?: boolean;
  /** Perguntas da etapa, na ordem (inclusive as excluídas). */
  fields: string[];
}

export interface FormOverride {
  v: 1;
  /** Etapas na ordem. */
  steps: StepPatch[];
  fields: Record<string, FieldPatch>;
}

/**
 * Perguntas que o sistema usa por dentro (conferência, curso, distância, diploma, lista): no
 * editor, só o texto e a dica mudam.
 */
export const PROTECTED = new Set([
  'consentimento',
  'aluno_cpf',
  'aluno_nascimento',
  'modalidade',
  'curso',
  'aluno_nome',
  'end_cep',
  'end_bairro',
  'end_uf',
  'end_cidade',
]);

/** Perguntas cuja coluna na planilha não muda com o texto (o sistema e os gráficos leem por ela). */
export const FIXED_COLUMN = new Set([...PROTECTED, 'aluno_sexo', 'aluno_cor', 'renda', 'em_tipo']);

/** Textos de coluna que já são do sistema (uma pergunta não pode ter esse nome). */
export const SYSTEM_COLUMNS = [
  'Enviado em',
  'Protocolo',
  'Status',
  'Observação',
  'Alterado por',
  'Alterado em',
  'CPF do aluno',
  'Lista de aprovados',
  'Distância da escola (km)',
  'Ano de ingresso',
  'Consentimento LGPD',
];

/** Coluna da planilha de cada pergunta (id → coluna; grades: "id:linha"). */
export function columnsById(steps: Step[]): Map<string, string> {
  const { columns, fieldIds } = toRow(steps, {});
  const out = new Map<string, string>();
  fieldIds.forEach((id, i) => id && out.set(id, columns[i]));
  return out;
}

/** O formulário de fábrica como edição "vazia": todas as etapas e perguntas, na ordem. */
export function normalize(base: Step[], ov?: FormOverride | null): FormOverride {
  const out: FormOverride = { v: 1, steps: [], fields: { ...(ov?.fields ?? {}) } };
  const listed = new Set<string>();
  const stepIds = new Set<string>();
  for (const sp of ov?.steps ?? []) {
    out.steps.push({ ...sp, fields: [...sp.fields] });
    stepIds.add(sp.id);
    sp.fields.forEach((f) => listed.add(f));
  }
  // O que veio do código depois da última edição entra no lugar dele.
  base.forEach((bs, bi) => {
    let sp = out.steps.find((s) => s.id === bs.id);
    if (!sp) {
      sp = { id: bs.id, fields: [] };
      const prev = base
        .slice(0, bi)
        .reverse()
        .find((s) => stepIds.has(s.id));
      const at = prev ? out.steps.findIndex((s) => s.id === prev.id) + 1 : 0;
      out.steps.splice(at, 0, sp);
      stepIds.add(bs.id);
    }
    bs.fields.forEach((f, fi) => {
      if (listed.has(f.id)) return;
      const prev = bs.fields
        .slice(0, fi)
        .reverse()
        .find((p) => sp.fields.includes(p.id));
      const at = prev ? sp.fields.indexOf(prev.id) + 1 : 0;
      sp.fields.splice(at, 0, f.id);
      listed.add(f.id);
    });
  });
  return out;
}

/** Texto novo de cada opção de fábrica (null: a opção foi tirada). */
function optionMaps(base: Step[], ov: FormOverride) {
  const fwd = new Map<string, Map<string, string | null>>();
  const back = new Map<string, Map<string, string>>();
  for (const s of base)
    for (const f of s.fields) {
      const p = ov.fields[f.id];
      if (!p?.options || !f.options) continue;
      const m = new Map<string, string | null>();
      for (const o of f.options) m.set(o, p.options.find((e) => e.from === o)?.text ?? null);
      fwd.set(f.id, m);
      const b = new Map<string, string>();
      for (const e of p.options)
        if (e.from !== undefined && e.from !== e.text) b.set(e.text, e.from);
      if (b.size) back.set(f.id, b);
    }
  return { fwd, back };
}

/**
 * Uma pergunta com as edições aplicadas (também as excluídas, para o editor mostrar). Sem a
 * pergunta no código nem criada no painel, null.
 */
export function resolveField(
  base: Step[],
  ov: FormOverride,
  id: string,
  maps = optionMaps(base, ov),
  baseCols = columnsById(base),
): Field | null {
  const b = base.flatMap((s) => s.fields).find((f) => f.id === id);
  const p = ov.fields[id] ?? {};
  if (!b && !p.custom) return null;
  // As regras do código comparam com o texto de fábrica: as respostas voltam a ele antes.
  const canon = (v: Values): Values => {
    if (!maps.back.size) return v;
    const out: Values = { ...v };
    maps.back.forEach((m, fid) => {
      const a = v[fid];
      if (typeof a === 'string') out[fid] = m.get(a) ?? a;
      else if (Array.isArray(a)) out[fid] = a.map((x) => m.get(x) ?? x);
    });
    return out;
  };
  const translate = (c: Cond): Cond => {
    const m = maps.fwd.get(c.field);
    if (!m) return c;
    return {
      field: c.field,
      values: c.values.map((x) => (m.has(x) ? m.get(x) : x)).filter((x): x is string => !!x),
    };
  };

  const f: Field = b ? { ...b } : { id, kind: p.kind ?? 'text', label: '', required: true };
  if (b) {
    const showIf = b.showIf;
    if (showIf) f.showIf = (v) => showIf(canon(v));
    const req = b.required;
    if (typeof req === 'function') f.required = (v) => req(canon(v));
    if (b.when) f.when = translate(b.when);
  }
  if (p.label !== undefined) f.label = p.label;
  if (p.hint !== undefined) f.hint = p.hint || undefined;
  if (p.placeholder !== undefined) f.placeholder = p.placeholder || undefined;
  if (p.options) {
    f.options = p.options.map((o) => o.text);
    if (b?.exclusive) f.exclusive = maps.fwd.get(id)?.get(b.exclusive) ?? undefined;
  }
  if (p.rows) f.rows = p.rows;
  if (p.required !== undefined) {
    f.required = p.required;
    f.requiredRule = undefined;
  }
  if (p.other !== undefined) f.other = p.other;
  if (p.show !== undefined) {
    f.showIf = undefined;
    f.rule = undefined;
    f.when = p.show ?? undefined;
  }
  if (FIXED_COLUMN.has(id) && baseCols.has(id)) f.column = baseCols.get(id);
  return f;
}

/** Uma etapa com as edições (sem as perguntas). */
export function resolveStep(
  base: Step[],
  sp: StepPatch,
  maps?: ReturnType<typeof optionMaps>,
): Step {
  const b = base.find((s) => s.id === sp.id);
  const st: Step = b
    ? { ...b, fields: [] }
    : { id: sp.id, title: 'Nova etapa', short: 'Nova etapa', fields: [] };
  if (b?.when && maps) {
    const m = maps.fwd.get(b.when.field);
    if (m)
      st.when = {
        field: b.when.field,
        values: b.when.values.map((x) => (m.has(x) ? m.get(x) : x)).filter((x): x is string => !!x),
      };
  }
  if (sp.title !== undefined) st.title = sp.title;
  if (sp.short !== undefined) st.short = sp.short;
  if (sp.description !== undefined) st.description = sp.description || undefined;
  if (sp.show !== undefined) {
    st.showIf = undefined;
    st.rule = undefined;
    st.when = sp.show ?? undefined;
  }
  return st;
}

/** O formulário que o aluno vê: o de fábrica com as edições da escola. */
export function applyForm(base: Step[], raw?: FormOverride | null): Step[] {
  if (!raw || raw.v !== 1 || !Array.isArray(raw.steps)) return base;
  const ov = normalize(base, raw);
  const maps = optionMaps(base, ov);
  const baseCols = columnsById(base);
  const out: Step[] = [];
  for (const sp of ov.steps) {
    if (sp.removed) continue;
    const st = resolveStep(base, sp, maps);
    st.fields = sp.fields
      .filter((id) => !ov.fields[id]?.removed)
      .map((id) => resolveField(base, ov, id, maps, baseCols))
      .filter(
        (f): f is Field =>
          !!f && (!hasOptions(f.kind) || (f.options ?? []).length > 0 || f.id === 'curso'),
      );
    if (st.fields.length) out.push(st);
  }
  return out;
}

/** Colunas que mudaram de nome entre dois formulários (para a planilha renomear o cabeçalho). */
export function columnRenames(before: Step[], after: Step[]): { de: string; para: string }[] {
  const a = columnsById(before);
  const b = columnsById(after);
  const out: { de: string; para: string }[] = [];
  a.forEach((col, id) => {
    const novo = b.get(id);
    if (novo && novo !== col) out.push({ de: col, para: novo });
  });
  return out;
}

const q = (s: string) => `“${s.length > 40 ? `${s.slice(0, 38)}…` : s}”`;
const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** O que mudou, em frases curtas (vai para o histórico: "Maria tirou a pergunta X"). */
export function describeChanges(before: Step[], after: Step[]): string[] {
  const out: string[] = [];
  const fb = new Map(before.flatMap((s) => s.fields.map((f) => [f.id, { f, s: s.id }] as const)));
  const fa = new Map(after.flatMap((s) => s.fields.map((f) => [f.id, { f, s: s.id }] as const)));
  const sb = new Map(before.map((s) => [s.id, s]));
  const sa = new Map(after.map((s) => [s.id, s]));
  sa.forEach((s, id) => {
    const o = sb.get(id);
    if (!o) out.push(`criou a etapa ${q(s.title)}`);
    else {
      if (o.title !== s.title) out.push(`mudou a etapa ${q(o.title)} para ${q(s.title)}`);
      if ((o.description ?? '') !== (s.description ?? ''))
        out.push(`mudou o texto da etapa ${q(s.title)}`);
      if (!same(o.when, s.when) || !!o.showIf !== !!s.showIf)
        out.push(`mudou quando aparece a etapa ${q(s.title)}`);
      const ob = o.fields.map((f) => f.id).filter((x) => fa.has(x) && fa.get(x)!.s === id);
      const nb = s.fields.map((f) => f.id).filter((x) => fb.has(x) && fb.get(x)!.s === id);
      if (!same(ob, nb)) out.push(`mudou a ordem das perguntas em ${q(s.title)}`);
    }
  });
  sb.forEach((s, id) => !sa.has(id) && out.push(`tirou a etapa ${q(s.title)}`));
  if (
    !same(
      before.map((s) => s.id).filter((x) => sa.has(x)),
      after.map((s) => s.id).filter((x) => sb.has(x)),
    )
  )
    out.push('mudou a ordem das etapas');
  fa.forEach(({ f }, id) => {
    const o = fb.get(id)?.f;
    if (!o) return void out.push(`criou a pergunta ${q(f.label)}`);
    if (o.label !== f.label) out.push(`mudou a pergunta ${q(o.label)} para ${q(f.label)}`);
    if ((o.hint ?? '') !== (f.hint ?? '') || (o.placeholder ?? '') !== (f.placeholder ?? ''))
      out.push(`mudou a dica de ${q(f.label)}`);
    if (!same(o.options, f.options) || !same(o.rows, f.rows) || !!o.other !== !!f.other)
      out.push(`mudou as opções de ${q(f.label)}`);
    if (typeof o.required !== 'function' || typeof f.required !== 'function')
      if ((o.required !== false) !== (f.required !== false))
        out.push(
          `${f.required === false ? 'deixou opcional' : 'deixou obrigatória'} ${q(f.label)}`,
        );
    if (!same(o.when, f.when) || !!o.showIf !== !!f.showIf)
      out.push(`mudou quando aparece ${q(f.label)}`);
    if (fb.get(id)!.s !== fa.get(id)!.s) out.push(`mudou ${q(f.label)} de etapa`);
  });
  fb.forEach(({ f }, id) => !fa.has(id) && out.push(`tirou a pergunta ${q(f.label)}`));
  return out;
}

/* ---------- Operações do editor (sempre devolvem uma cópia) ---------- */

const clone = (ov: FormOverride): FormOverride => JSON.parse(JSON.stringify(ov)) as FormOverride;

export function patchField(ov: FormOverride, id: string, patch: Partial<FieldPatch>): FormOverride {
  const o = clone(ov);
  o.fields[id] = { ...o.fields[id], ...patch };
  return o;
}

export function patchStep(ov: FormOverride, id: string, patch: Partial<StepPatch>): FormOverride {
  const o = clone(ov);
  o.steps = o.steps.map((s) => (s.id === id ? { ...s, ...patch } : s));
  return o;
}

/** Sobe (-1) ou desce (+1) uma pergunta dentro da etapa, pulando as excluídas. */
export function moveField(ov: FormOverride, stepId: string, id: string, dir: -1 | 1): FormOverride {
  const o = clone(ov);
  const st = o.steps.find((s) => s.id === stepId);
  if (!st) return o;
  const live = st.fields.filter((f) => !o.fields[f]?.removed);
  const i = live.indexOf(id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= live.length) return o;
  const a = st.fields.indexOf(id);
  const b = st.fields.indexOf(live[j]);
  [st.fields[a], st.fields[b]] = [st.fields[b], st.fields[a]];
  return o;
}

export function moveStep(ov: FormOverride, id: string, dir: -1 | 1): FormOverride {
  const o = clone(ov);
  const live = o.steps.filter((s) => !s.removed);
  const i = live.findIndex((s) => s.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= live.length) return o;
  const a = o.steps.indexOf(live[i]);
  const b = o.steps.indexOf(live[j]);
  [o.steps[a], o.steps[b]] = [o.steps[b], o.steps[a]];
  return o;
}

const newId = (prefix: string, taken: (id: string) => boolean) => {
  for (;;) {
    const id = `${prefix}${Math.random().toString(36).slice(2, 8)}`;
    if (!taken(id)) return id;
  }
};

/** Pergunta nova no fim da etapa. Devolve o formulário e o id dela. */
export function addField(
  ov: FormOverride,
  stepId: string,
  kind: CustomKind,
): [FormOverride, string] {
  const o = clone(ov);
  const id = newId('p_', (x) => x in o.fields || o.steps.some((s) => s.fields.includes(x)));
  o.fields[id] = {
    custom: true,
    kind,
    label: '',
    required: true,
    ...(hasOptions(kind) ? { options: [{ text: 'Opção 1' }, { text: 'Opção 2' }] } : {}),
  };
  o.steps.find((s) => s.id === stepId)?.fields.push(id);
  return [o, id];
}

/** Etapa nova logo depois de `afterId`. */
export function addStep(ov: FormOverride, afterId: string): [FormOverride, string] {
  const o = clone(ov);
  const id = newId('e_', (x) => o.steps.some((s) => s.id === x));
  const at = o.steps.findIndex((s) => s.id === afterId) + 1;
  o.steps.splice(at || o.steps.length, 0, {
    id,
    custom: true,
    title: 'Nova etapa',
    short: 'Nova etapa',
    fields: [],
  });
  return [o, id];
}

/**
 * Troca o texto de uma opção. As regras do painel que usavam o texto antigo passam a usar o novo
 * (as do código seguem valendo pelo texto de fábrica).
 */
export function renameOption(
  ov: FormOverride,
  field: Field,
  index: number,
  text: string,
): FormOverride {
  const current = optionEdits(ov, field);
  const old = current[index]?.text;
  const opts = current.map((e, i) => (i === index ? { ...e, text } : e));
  const o = patchField(ov, field.id, { options: opts });
  if (old === undefined) return o;
  const fix = (c: Cond | null | undefined) =>
    c && c.field === field.id ? { ...c, values: c.values.map((x) => (x === old ? text : x)) } : c;
  for (const p of Object.values(o.fields)) if (p.show) p.show = fix(p.show);
  for (const s of o.steps) if (s.show) s.show = fix(s.show);
  return o;
}

/** As opções como estão no editor (com o texto de fábrica de cada uma). */
export function optionEdits(ov: FormOverride, field: Field): OptionEdit[] {
  return ov.fields[field.id]?.options ?? (field.options ?? []).map((t) => ({ text: t, from: t }));
}

/** Perguntas que dependem desta (para avisar antes de excluir). */
export function dependents(steps: Step[], id: string): Field[] {
  return steps.flatMap((s) => s.fields).filter((f) => f.when?.field === id);
}

/** A edição mudou alguma coisa? */
export const sameForm = (a: FormOverride, b: FormOverride) =>
  JSON.stringify(a) === JSON.stringify(b);

/** Lê com segurança o que veio da planilha. */
export function parseOverride(raw: unknown): FormOverride | null {
  try {
    const o = (typeof raw === 'string' ? JSON.parse(raw) : raw) as FormOverride;
    return o && o.v === 1 && Array.isArray(o.steps) && o.fields && typeof o.fields === 'object'
      ? o
      : null;
  } catch {
    return null;
  }
}

/** A etapa é só da outra modalidade (o editor deste formulário não mostra). */
export const otherModality = (s: Step, m: Modalidade) => !!s.only && s.only !== m;

/** Problemas que impedem publicar (pergunta sem texto, opção vazia...). */
export function formProblems(steps: Step[]): string[] {
  const out: string[] = [];
  const seen = new Map<string, string>();
  for (const s of steps) {
    if (!s.title.trim()) out.push('Tem uma etapa sem título.');
    if (s.when && !s.when.values.length)
      out.push(
        `A etapa “${s.title}” nunca aparece: na regra, marque a resposta que abre ou escolha “Sempre”.`,
      );
    for (const f of s.fields) {
      if (!f.label.trim()) out.push(`Tem uma pergunta sem texto na etapa “${s.title}”.`);
      if (hasOptions(f.kind) && f.id !== 'curso' && f.id !== 'modalidade') {
        if ((f.options ?? []).some((x) => !x.trim())) out.push(`“${f.label}” tem uma opção vazia.`);
        if (new Set(f.options).size !== (f.options ?? []).length)
          out.push(`“${f.label}” tem opções repetidas.`);
      }
      if (SYSTEM_COLUMNS.includes(f.label.trim()))
        out.push(`“${f.label}” é nome de coluna do sistema; use outro texto.`);
      if (f.when && !f.when.values.length)
        out.push(
          `“${f.label}” nunca aparece: na regra, marque a resposta que abre ou escolha “Sempre”.`,
        );
    }
  }
  for (const [id, col] of columnsById(steps)) {
    const other = seen.get(col);
    if (other && other !== id)
      out.push(`Duas perguntas viram a mesma coluna “${col}”; mude o texto de uma delas.`);
    seen.set(col, id);
  }
  return [...new Set(out)];
}
