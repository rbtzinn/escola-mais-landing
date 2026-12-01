import { describe, expect, it } from 'vitest';
import { configFor } from '@/config';
import {
  addField,
  addStep,
  applyForm,
  columnRenames,
  columnsById,
  describeChanges,
  formProblems,
  moveField,
  normalize,
  optionEdits,
  parseOverride,
  patchField,
  patchStep,
  renameOption,
  resolveField,
} from './formEdit';
import { toRow } from './row';
import { buildSteps, isStepVisible, isVisible, type Field, type Step } from './schema';

const base = buildSteps(configFor('Integrado'));
const field = (steps: Step[], id: string) =>
  steps.flatMap((s) => s.fields).find((f) => f.id === id);
const stepOf = (steps: Step[], id: string) => steps.find((s) => s.fields.some((f) => f.id === id))!;

describe('edição do formulário pelo painel', () => {
  it('sem edição, o formulário é o de fábrica; normalize lista tudo na ordem', () => {
    expect(applyForm(base, null)).toBe(base);
    const ov = normalize(base);
    expect(ov.steps.map((s) => s.id)).toEqual(base.map((s) => s.id));
    expect(ov.steps[0].fields).toEqual(base[0].fields.map((f) => f.id));
    expect(toRow(applyForm(base, ov), {}).columns).toEqual(toRow(base, {}).columns);
  });

  it('muda texto e dica; a coluna segue o texto, menos nas do sistema', () => {
    let ov = normalize(base);
    ov = patchField(ov, 'uniforme', { label: 'Tamanho da farda', hint: 'Do P ao XG' });
    ov = patchField(ov, 'aluno_sexo', { label: 'Gênero' });
    const steps = applyForm(base, ov);
    expect(field(steps, 'uniforme')).toMatchObject({
      label: 'Tamanho da farda',
      hint: 'Do P ao XG',
    });
    const cols = columnsById(steps);
    expect(cols.get('uniforme')).toBe('Tamanho da farda');
    expect(cols.get('aluno_sexo')).toBe('Sexo');
    expect(cols.get('end_cidade')).toBe('Cidade (Endereço)');
    expect(columnRenames(base, steps)).toEqual([
      { de: 'Tamanho do uniforme', para: 'Tamanho da farda' },
    ]);
  });

  it('excluir e restaurar pergunta e etapa', () => {
    let ov = normalize(base);
    ov = patchField(ov, 'uniforme', { removed: true });
    ov = patchStep(ov, 'futuro', { removed: true });
    let steps = applyForm(base, ov);
    expect(field(steps, 'uniforme')).toBeUndefined();
    expect(steps.some((s) => s.id === 'futuro')).toBe(false);
    expect(describeChanges(base, steps)).toEqual(
      expect.arrayContaining([
        'tirou a etapa “Seu futuro”',
        'tirou a pergunta “Tamanho do uniforme”',
      ]),
    );
    ov = patchField(ov, 'uniforme', { removed: false });
    steps = applyForm(base, ov);
    expect(field(steps, 'uniforme')).toBeDefined();
  });

  it('renomear opção: a regra do código continua abrindo a pergunta seguinte', () => {
    let ov = normalize(base);
    const mae = field(base, 'mae_situacao')!;
    ov = renameOption(ov, mae, 0, 'Viva (mora comigo ou não)');
    const steps = applyForm(base, ov);
    const nome = field(steps, 'mae_nome')!;
    const cel = field(steps, 'mae_celular')!;
    const v = { mae_situacao: 'Viva (mora comigo ou não)', aluno_nascimento: '10/01/2012' };
    expect(isVisible(nome, v)).toBe(true);
    expect(isVisible(cel, v)).toBe(true);
    // A obrigatoriedade "só para menores" segue valendo.
    expect(typeof cel.required === 'function' && cel.required(v)).toBe(true);
    // Órgão do RG: regra do código (RG preenchido) junto com a da mãe.
    const org = field(steps, 'mae_rg_orgao')!;
    expect(isVisible(org, { ...v, mae_rg: '123' })).toBe(true);
    expect(isVisible(org, v)).toBe(false);
  });

  it('tirar opção que abria outra pergunta: a outra deixa de aparecer', () => {
    let ov = normalize(base);
    ov = patchField(ov, 'saude_alergia', { options: [{ text: 'Não', from: 'Não' }] });
    const steps = applyForm(base, ov);
    expect(field(steps, 'saude_alergia_qual')!.when).toEqual({
      field: 'saude_alergia',
      values: [],
    });
  });

  it('regra nova: "se escolher X, abre Y", e "sempre aparece"', () => {
    let ov = normalize(base);
    ov = patchField(ov, 'uniforme', { show: { field: 'aluno_sexo', values: ['Feminino'] } });
    ov = patchField(ov, 'saude_alergia_qual', { show: null });
    const steps = applyForm(base, ov);
    expect(isVisible(field(steps, 'uniforme')!, { aluno_sexo: 'Feminino' })).toBe(true);
    expect(isVisible(field(steps, 'uniforme')!, { aluno_sexo: 'Masculino' })).toBe(false);
    expect(isVisible(field(steps, 'saude_alergia_qual')!, {})).toBe(true);
    // Renomear a opção leva a regra junto.
    ov = renameOption(ov, field(base, 'aluno_sexo')!, 0, 'Mulher');
    expect(ov.fields.uniforme.show).toEqual({ field: 'aluno_sexo', values: ['Mulher'] });
  });

  it('etapa: regra do código (só menores) e regra nova', () => {
    const resp = applyForm(base, normalize(base)).find((s) => s.id === 'responsavel')!;
    expect(isStepVisible(resp, { aluno_nascimento: '10/01/2000' })).toBe(false);
    const ov = patchStep(normalize(base), 'responsavel', { show: null, title: 'Responsável' });
    const r2 = applyForm(base, ov).find((s) => s.id === 'responsavel')!;
    expect(isStepVisible(r2, { aluno_nascimento: '10/01/2000' })).toBe(true);
    expect(r2.title).toBe('Responsável');
  });

  it('pergunta nova, etapa nova e ordem', () => {
    const [ov1, id] = addField(normalize(base), 'saude', 'choice');
    const [ov2, eid] = addStep(patchField(ov1, id, { label: 'Usa óculos?' }), 'futuro');
    const [ov3, id2] = addField(
      patchStep(ov2, eid, { title: 'Transporte escolar', short: 'Transporte' }),
      eid,
      'text',
    );
    let ov = patchField(ov3, id2, { label: 'Qual ônibus você pega?' });
    ov = moveField(ov, 'saude', id, -1);
    const steps = applyForm(base, ov);
    const saude = steps.find((s) => s.id === 'saude')!;
    expect(saude.fields.at(-2)!.label).toBe('Usa óculos?');
    expect(saude.fields.at(-2)!.options).toEqual(['Opção 1', 'Opção 2']);
    expect(steps.at(-1)!.title).toBe('Transporte escolar');
    const { columns } = toRow(steps, {});
    expect(columns).toContain('Usa óculos?');
    expect(columns.at(-1)).toBe('Qual ônibus você pega?');
    expect(describeChanges(base, steps)).toEqual(
      expect.arrayContaining([
        'criou a pergunta “Usa óculos?”',
        'criou a etapa “Transporte escolar”',
      ]),
    );
  });

  it('pergunta nova no código entra no lugar certo mesmo com edição salva antes', () => {
    const ov = normalize(base);
    const st = ov.steps.find((s) => s.id === 'saude')!;
    st.fields = st.fields.filter((f) => f !== 'uniforme'); // como se "uniforme" fosse nova no código
    const steps = applyForm(base, ov);
    const ids = stepOf(steps, 'uniforme').fields.map((f) => f.id);
    expect(ids.indexOf('uniforme')).toBe(ids.indexOf('saude_medicacao_qual') + 1);
  });

  it('obrigatória ou não; "Outro" ligado', () => {
    let ov = normalize(base);
    ov = patchField(ov, 'uniforme', { required: false, other: true });
    const f = field(applyForm(base, ov), 'uniforme') as Field;
    expect(f.required).toBe(false);
    expect(f.other).toBe(true);
  });

  it('problemas que impedem publicar', () => {
    let ov = normalize(base);
    ov = patchField(ov, 'uniforme', { label: ' ' });
    ov = patchField(ov, 'moradia', { options: [{ text: 'Casa' }, { text: 'Casa' }] });
    ov = patchField(ov, 'irmaos', { label: 'Status' });
    const p = formProblems(applyForm(base, ov));
    expect(p.join(' ')).toMatch(/sem texto/);
    expect(p.join(' ')).toMatch(/repetidas/);
    expect(p.join(' ')).toMatch(/coluna do sistema/);
  });

  it('opções da pergunta como estão no editor e leitura segura', () => {
    const ov = normalize(base);
    expect(optionEdits(ov, field(base, 'uniforme')!)[0]).toEqual({ text: 'PP', from: 'PP' });
    expect(resolveField(base, ov, 'nao_existe')).toBeNull();
    expect(parseOverride('{quebrado')).toBeNull();
    expect(parseOverride(JSON.stringify(ov))).toEqual(ov);
  });
});
