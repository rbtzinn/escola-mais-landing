import { describe, expect, it, vi } from 'vitest';
import {
  CONFIG,
  configFor,
  isAdminPath,
  modalidadeFromPath,
  periodoValido,
  proximoPeriodo,
  tituloFor,
} from '@/config';
import { fetchCep, searchStreet } from './cep';
import { hideCpf, isValidCpf, maskCpf } from './cpf';
import { clearDraft, loadDraft, saveDraft } from './draft';
import { emailError, emailSuggestion } from './email';
import { clearCitiesCache, fetchCities } from './ibge';
import {
  ageAt,
  dateError,
  maskCep,
  maskDate,
  maskPhone,
  maskRg,
  parseDate,
  phoneError,
} from './masks';
import { cleanName, nameError } from './names';
import { toRow } from './row';
import { fullValues } from '@/test/fixture';
import {
  adulto,
  buildSteps,
  isStepVisible,
  isVisible,
  optionsOf,
  rendaOptions,
  type Values,
} from './schema';
import { blockedMessage, checkInicio, submitMatricula, warmUp } from './submit';
import { fieldError, firstInvalidStep, validateStep } from './validate';

const TODAY = new Date(2026, 10, 23);
const steps = buildSteps(CONFIG);
const step = (id: string) => steps.find((s) => s.id === id)!;
const json = (body: unknown, ok = true, status = 200) =>
  Promise.resolve({ ok, status, json: () => Promise.resolve(body) } as Response);

describe('CPF', () => {
  it('confere os dígitos verificadores', () => {
    for (const ok of ['529.982.247-25', '52998224725', '111.444.777-35'])
      expect(isValidCpf(ok)).toBe(true);
    for (const bad of ['529.982.247-24', '111.111.111-11', '123', '', '000.000.000-00'])
      expect(isValidCpf(bad)).toBe(false);
  });
  it('põe a máscara enquanto digita e esconde no protocolo', () => {
    expect(maskCpf('529')).toBe('529');
    expect(maskCpf('5299')).toBe('529.9');
    expect(maskCpf('5299822472599')).toBe('529.982.247-25');
    expect(hideCpf('52998224725')).toBe('***.982.247-**');
  });
});

describe('máscaras', () => {
  it('celular, fixo e DDD', () => {
    expect(maskPhone('81999990001')).toBe('(81) 9 9999-0001');
    expect(maskPhone('8133330001')).toBe('(81) 3333-0001');
    expect(phoneError('(81) 9 9999-0001', 'celular')).toBeNull();
    expect(phoneError('(81) 3333-0001', 'celular')).toMatch(/9 dígitos/);
    expect(phoneError('(81) 3333-0001')).toBeNull();
    expect(phoneError('(20) 9 9999-0001')).toMatch(/DDD não existe/);
    expect(phoneError('(81) 9999')).toMatch(/completo/);
  });
  it('CEP, data e RG', () => {
    expect(maskCep('50010000')).toBe('50010-000');
    expect(maskDate('15032010')).toBe('15/03/2010');
    expect(parseDate('31/02/2010')).toBeNull();
    expect(dateError('31/02/2010', TODAY)).toMatch(/não existe/);
    expect(dateError('01/01/2030', TODAY)).toMatch(/futuro/);
    expect(dateError('15/03/2010', TODAY)).toBeNull();
    expect(ageAt(new Date(2010, 2, 15), TODAY)).toBe(16);
    expect(maskRg('12.345.678-x')).toBe('12345678X');
  });
});

describe('nomes e e-mail', () => {
  it('arruma o nome e pede nome completo', () => {
    expect(cleanName('  maria   DA silva  ')).toBe('Maria da Silva');
    expect(cleanName("joão d'ávila-santos")).toBe("João D'Ávila-Santos");
    expect(nameError('Maria')).toMatch(/sobrenome/);
    expect(nameError('Maria 2 Silva')).toMatch(/letras/);
    expect(nameError('Maria da Silva')).toBeNull();
  });
  it('sugere o domínio certo', () => {
    expect(emailError('ana@gmail')).toMatch(/incompleto/);
    expect(emailSuggestion('ana@gmial.com')).toBe('ana@gmail.com');
    expect(emailSuggestion('ana@hotmal.com')).toBe('ana@hotmail.com');
    expect(emailSuggestion('ana@gmail.com')).toBeNull();
    expect(emailSuggestion('ana@escola.pe.gov.br')).toBeNull();
  });
});

describe('CEP e IBGE', () => {
  it('ViaCEP preenche; CEP inexistente; reserva da BrasilAPI', async () => {
    const f = vi.spyOn(globalThis, 'fetch');
    f.mockImplementationOnce(() =>
      json({
        cep: '50050-050',
        logradouro: 'Rua do Hospício',
        bairro: 'Boa Vista',
        localidade: 'Recife',
        uf: 'PE',
      }),
    );
    expect(await fetchCep('50050-050')).toEqual({
      status: 'ok',
      endereco: {
        cep: '50050-050',
        rua: 'Rua do Hospício',
        bairro: 'Boa Vista',
        cidade: 'Recife',
        uf: 'PE',
      },
    });
    f.mockImplementationOnce(() => json({ erro: 'true' }));
    expect(await fetchCep('00000000')).toEqual({ status: 'nao-encontrado' });
    f.mockImplementationOnce(() => Promise.reject(new Error('rede'))).mockImplementationOnce(() =>
      json({ cep: '50050050', street: 'Rua X', neighborhood: 'B', city: 'Recife', state: 'PE' }),
    );
    expect((await fetchCep('50050050')).status).toBe('ok');
    f.mockImplementationOnce(() => Promise.reject(new Error('rede'))).mockImplementationOnce(() =>
      Promise.reject(new Error('rede')),
    );
    expect(await fetchCep('50050050')).toEqual({ status: 'falha' });
    f.mockRestore();
  });
  it('busca pela rua e cidades por estado (PE já vem no site)', async () => {
    const f = vi.spyOn(globalThis, 'fetch');
    expect(await searchStreet('PE', 'Recife', 'Ru')).toEqual([]);
    f.mockImplementationOnce(() =>
      json([
        {
          cep: '50050-050',
          logradouro: 'Rua do Hospício',
          bairro: 'Boa Vista',
          localidade: 'Recife',
          uf: 'PE',
        },
      ]),
    );
    expect(await searchStreet('PE', 'Recife', 'Rua do Hosp')).toHaveLength(1);
    expect(f.mock.calls[0][0]).toBe('https://viacep.com.br/ws/PE/Recife/Rua%20do%20Hosp/json/');

    const pe = await fetchCities('PE');
    expect(pe).toHaveLength(185);
    expect(pe).toContain('Jaboatão dos Guararapes');

    clearCitiesCache();
    f.mockImplementationOnce(() => json([{ nome: 'Natal' }, { nome: 'Mossoró' }]));
    expect(await fetchCities('RN')).toEqual(['Mossoró', 'Natal']);
    expect(await fetchCities('RN')).toEqual(['Mossoró', 'Natal']); // cache
    f.mockImplementationOnce(() => Promise.reject(new Error('rede')));
    expect(await fetchCities('PB')).toBeNull();
    f.mockRestore();
  });
});

describe('etapas e validação', () => {
  it('mãe falecida: só o nome (vai para o diploma); responsável "Outra pessoa" pede os dados', () => {
    const nome = step('mae').fields.find((f) => f.id === 'mae_nome')!;
    const cpf = step('mae').fields.find((f) => f.id === 'mae_cpf')!;
    expect(isVisible(nome, { mae_situacao: 'Falecida' })).toBe(true);
    expect(isVisible(cpf, { mae_situacao: 'Falecida' })).toBe(false);
    expect(isVisible(nome, { mae_situacao: 'Viva' })).toBe(true);
    expect(isVisible(nome, { mae_situacao: 'Não consta na certidão' })).toBe(false);
    expect(Object.keys(validateStep(step('mae'), { mae_situacao: 'Falecida' }, TODAY))).toEqual([
      'mae_nome',
    ]);
    expect(Object.keys(validateStep(step('responsavel'), { resp_quem: 'Mãe' }, TODAY))).toEqual([]);
    expect(validateStep(step('responsavel'), { resp_quem: 'Outra pessoa' }, TODAY)).toHaveProperty(
      'resp_nome',
    );
  });
  it('erros de CPF, data e "Outro"', () => {
    const docs = step('documentos');
    const cpf = step('identificacao').fields.find((f) => f.id === 'aluno_cpf')!;
    expect(fieldError(cpf, { aluno_cpf: '529.982.247-24' }, TODAY)).toMatch(/não existe/);
    const maeCpf = step('mae').fields.find((f) => f.id === 'mae_cpf')!;
    expect(
      fieldError(
        maeCpf,
        { mae_situacao: 'Viva', aluno_cpf: '52998224725', mae_cpf: '529.982.247-25' },
        TODAY,
      ),
    ).toMatch(/outra pessoa/);
    const exp = docs.fields.find((f) => f.id === 'aluno_rg_data')!;
    expect(
      fieldError(exp, { aluno_nascimento: '15/03/2010', aluno_rg_data: '01/01/2009' }, TODAY),
    ).toMatch(/antes do seu nascimento/);
    const nasc = step('identificacao').fields.find((f) => f.id === 'aluno_nascimento')!;
    expect(fieldError(nasc, { aluno_nascimento: '15/03/2024' }, TODAY)).toMatch(/2 anos/);
    const orgao = docs.fields.find((f) => f.id === 'aluno_rg_orgao')!;
    expect(fieldError(orgao, { aluno_rg_orgao: 'Outro' }, TODAY)).toMatch(/Outro/);
    expect(
      fieldError(orgao, { aluno_rg_orgao: 'Outro', aluno_rg_orgao_outro: 'SSP-BA' }, TODAY),
    ).toBeNull();
    expect(firstInvalidStep(steps, {}, TODAY)).toBe(0);
  });
  it('faixas de renda pelo salário do ano', () => {
    const r = rendaOptions(1518);
    expect(r[0]).toMatch(/Menos de 1 salário/);
    expect(r[1].replace(/\s/g, ' ')).toBe('1 salário (R$ 1.518)');
    expect(r).toHaveLength(12);
  });
});

describe('planilha, rascunho e envio', () => {
  it('a linha segue as colunas e esvazia campos escondidos', () => {
    const v: Values = {
      consentimento: 'sim',
      aluno_nome: 'Ana Souza',
      aluno_rg_orgao: 'Outro',
      aluno_rg_orgao_outro: 'SSP-BA',
      mae_situacao: 'Não consta na certidão',
      mae_nome: 'Não deveria ir',
      mora_com: ['Mãe', 'Outro'],
      mora_com_outro: 'Madrinha',
      'interesses:Teatro': 'Quero aprender',
    };
    const { columns, row } = toRow(steps, v, { 'Ano de ingresso': '2026' });
    const at = (c: string) => row[columns.indexOf(c)];
    expect(columns[0]).toBe('Ano de ingresso');
    expect(row[0]).toBe('2026');
    expect(columns.length).toBe(row.length);
    expect(at('Consentimento LGPD')).toBe('Sim');
    expect(at('Seu nome completo')).toBe('Ana Souza');
    expect(at('Órgão expedidor do RG')).toBe('Outro: SSP-BA');
    expect(at('Nome completo da mãe')).toBe('');
    expect(at('Com quem você mora?')).toBe('Mãe; Outro: Madrinha');
    expect(at('Interesse: Teatro')).toBe('Quero aprender');
    expect(new Set(columns).size).toBe(columns.length);
  });
  it('rascunho salva, volta e some', () => {
    saveDraft('integrado', { values: { aluno_nome: 'Ana' }, step: 3 });
    expect(loadDraft('integrado')).toEqual({ values: { aluno_nome: 'Ana' }, step: 3 });
    clearDraft('integrado');
    expect(loadDraft('integrado')).toBeNull();
  });
  it('envio: ok, CPF repetido, erro e sem configuração', async () => {
    const payload = {
      token: 't',
      periodo: '2027',
      cpf: '529.982.247-25',
      columns: ['a'],
      row: ['b'],
    };
    const ok = vi.fn(() =>
      json({
        status: 'ok',
        protocolo: 'MAT-1',
        enviadoEm: '26/11/2026 10:00',
        proximos: 'Leve o RG.',
      }),
    );
    expect(await submitMatricula('https://x', payload, ok as unknown as typeof fetch)).toEqual({
      status: 'ok',
      protocolo: 'MAT-1',
      enviadoEm: '26/11/2026 10:00',
      proximos: 'Leve o RG.',
      periodo: '2027', // script antigo não devolve: fica o que o site mandou
    });
    expect(
      JSON.parse((ok.mock.calls[0] as unknown as [string, RequestInit])[1].body as string).cpf,
    ).toBe('52998224725');
    const many = vi.fn(() => json({ status: 'muitas_tentativas' }));
    expect(await submitMatricula('https://x', payload, many as unknown as typeof fetch)).toEqual({
      status: 'muitas_tentativas',
    });
    const down = vi.fn(() => Promise.reject(new Error('rede')));
    expect(
      (await submitMatricula('https://x', payload, down as unknown as typeof fetch, [0, 0])).status,
    ).toBe('erro');
    expect(down).toHaveBeenCalledTimes(3); // a primeira e mais duas tentativas
    expect(await submitMatricula('', payload)).toEqual({ status: 'sem_configuracao' });
  });
  it('conferência do começo também tenta de novo se a planilha estiver congestionada', async () => {
    const input = { token: 't', periodo: '2027', cpf: '529.982.247-25', nascimento: '15/03/2010' };
    const busy = vi
      .fn()
      .mockImplementationOnce(() => Promise.reject(new Error('rede')))
      .mockImplementationOnce(() => json({ status: 'ok' }));
    expect(await checkInicio('https://x', input, busy as unknown as typeof fetch, [0])).toEqual({
      status: 'ok',
    });
    expect(busy).toHaveBeenCalledTimes(2);
  });
  it('planilha congestionada: tenta de novo sozinho e grava', async () => {
    const payload = {
      token: 't',
      periodo: '2027',
      cpf: '529.982.247-25',
      columns: ['a'],
      row: ['b'],
    };
    const busy = vi
      .fn()
      .mockImplementationOnce(() =>
        json({ status: 'erro', message: 'Falha ao gravar na planilha.' }),
      )
      .mockImplementationOnce(() => json({ status: 'ok', protocolo: 'MAT-2027-0007' }));
    const r = await submitMatricula('https://x', payload, busy as unknown as typeof fetch, [0, 0]);
    expect(r).toMatchObject({ status: 'ok', protocolo: 'MAT-2027-0007' });
    // Todas as tentativas levam o mesmo código do envio (a planilha reconhece a repetição).
    const ids = busy.mock.calls.map(
      (c) => JSON.parse((c as unknown as [string, RequestInit])[1].body as string).envio,
    );
    expect(ids[0]).toMatch(/^[A-Za-z0-9-]{8,64}$/);
    expect(new Set(ids).size).toBe(1);
    expect(busy).toHaveBeenCalledTimes(2);
    // Recusa de verdade (ex.: fora do período) não repete.
    const fora = vi.fn(() => json({ status: 'fora_do_periodo', inicio: '', fim: '' }));
    await submitMatricula('https://x', payload, fora as unknown as typeof fetch, [0, 0]);
    expect(fora).toHaveBeenCalledTimes(1);
  });
  it('aquecimento: manda só um ping, sem dados, devolve o ano do painel e ignora falhas', async () => {
    const ok = vi.fn(() =>
      json({
        status: 'ok',
        periodo: '2028',
        formulario: { versao: 2, dados: '{"v":1}' },
        matricula: { status: 'depois', inicio: '01/12/2026', fim: '02/12/2026' },
      }),
    );
    expect(await warmUp('https://x', ok as unknown as typeof fetch)).toEqual({
      periodo: '2028',
      formulario: { versao: 2, dados: '{"v":1}' },
      matricula: { status: 'depois', inicio: '01/12/2026', fim: '02/12/2026' },
    });
    expect(ok).toHaveBeenCalledTimes(1);
    expect(
      JSON.parse((ok.mock.calls[0] as unknown as [string, RequestInit])[1].body as string),
    ).toEqual({ action: 'ping' });
    const old = vi.fn(() => json({ status: 'ok' }));
    // Planilha sem formulário editado: vale o de fábrica (versão 0).
    expect(await warmUp('https://x', old as unknown as typeof fetch)).toEqual({
      periodo: '',
      formulario: { versao: 0, dados: '' },
      matricula: null,
    });
    const down = vi.fn(() => Promise.reject(new Error('rede')));
    expect(await warmUp('https://x', down as unknown as typeof fetch)).toEqual({
      periodo: '',
      formulario: null,
    });
    const none = vi.fn();
    expect((await warmUp('', none as unknown as typeof fetch)).formulario).toBeNull();
    expect(none).not.toHaveBeenCalled();
  });
  it('conferência do começo (período) e mensagens', async () => {
    const input = { token: 't', periodo: '2027', cpf: '529.982.247-25', nascimento: '15/03/2010' };
    const ok = vi.fn(() => json({ status: 'ok' }));
    expect(await checkInicio('https://x', input, ok as unknown as typeof fetch)).toEqual({
      status: 'ok',
    });
    const body = JSON.parse(
      (ok.mock.calls[0] as unknown as [string, RequestInit])[1].body as string,
    );
    expect(body).toMatchObject({ action: 'check', cpf: '52998224725', nascimento: '15/03/2010' });
    const fora = vi.fn(() =>
      json({ status: 'fora_do_periodo', inicio: '01/02/2027', fim: '10/02/2027' }),
    );
    const r = await checkInicio('https://x', input, fora as unknown as typeof fetch);
    expect(r.status !== 'ok' && blockedMessage(r)).toBe(
      'As matrículas estão fechadas. O período é de 01/02/2027 a 10/02/2027.',
    );
    expect(await checkInicio('', input)).toEqual({ status: 'sem_configuracao' });
    const dup = vi.fn(() => json({ status: 'ja_enviado', enviadoEm: '12/01/2027' }));
    const d = await checkInicio('https://x', input, dup as unknown as typeof fetch);
    expect(d).toEqual({ status: 'ja_enviado', enviadoEm: '12/01/2027' });
    expect(d.status !== 'ok' && blockedMessage(d)).toMatch(
      /já mandou a matrícula com esse CPF \(em 12\/01\/2027\)\. Se não foi você.*coordenação/,
    );
    const canc = vi.fn(() => json({ status: 'cancelado' }));
    const c = await checkInicio('https://x', input, canc as unknown as typeof fetch);
    expect(c).toEqual({ status: 'cancelado' });
    expect(c.status !== 'ok' && blockedMessage(c)).toBe(
      'Sua matrícula com esse CPF foi cancelada pela coordenação. Para saber mais, fale com a coordenação.',
    );
  });
});

describe('modalidade, curso e maioridade', () => {
  it('cada link tem a sua modalidade e só os cursos dela', () => {
    const cursoDe = (m: 'Integrado' | 'Subsequente') =>
      buildSteps(configFor(m))
        .find((s) => s.id === 'curso')!
        .fields.find((f) => f.id === 'curso')!;
    expect(optionsOf(cursoDe('Integrado'), {})).toEqual(['Nutrição e Dietética', 'Farmácia']);
    expect(optionsOf(cursoDe('Subsequente'), {})).toEqual(['Farmácia', 'Enfermagem']);
    expect(fieldError(cursoDe('Subsequente'), { curso: 'Nutrição e Dietética' }, TODAY)).toBe(
      'Escolha uma opção.',
    );
    expect(configFor('Subsequente').periodo).toBe('2027.1');
    expect(configFor('Integrado').titulo).toBe('2027 Matrícula Integrado ETE Chico Science');
  });
  it('ano ou semestre da matrícula: formato por modalidade, título e próximo', () => {
    expect(periodoValido('Integrado', '2028')).toBe(true);
    expect(periodoValido('Integrado', '2028.1')).toBe(false);
    expect(periodoValido('Subsequente', '2028.2')).toBe(true);
    expect(periodoValido('Subsequente', '2028')).toBe(false);
    expect(periodoValido('Subsequente', '2028.3')).toBe(false);
    expect(periodoValido('Integrado', undefined)).toBe(false);
    expect(tituloFor('Subsequente', '2027.2')).toBe(
      '2027.2 Matrícula Subsequente ETE Chico Science',
    );
    expect(proximoPeriodo('Integrado', '2027')).toBe('2028');
    expect(proximoPeriodo('Subsequente', '2027.1')).toBe('2027.2');
    expect(proximoPeriodo('Subsequente', '2027.2')).toBe('2028.1');
  });
  it('Subsequente igual ao formulário da escola: sem as perguntas que ele não tem', () => {
    const sub = buildSteps(configFor('Subsequente'));
    const ids = sub.flatMap((st) => st.fields.map((f) => f.id));
    for (const fora of [
      'aluno_sangue',
      'aluno_telefone',
      'mae_cpf',
      'pai_celular',
      'mae_escolaridade',
      'atividade_fisica',
      'cultura',
      'interesses',
      'trabalho_grupo',
      'quer_ser',
    ])
      expect(ids).not.toContain(fora);
    for (const fica of [
      'mae_nome',
      'mae_situacao',
      'mae_profissao',
      'pai_nome',
      'pai_profissao',
      'em_tipo',
      'resp_cpf',
    ])
      expect(ids).toContain(fica);
    expect(sub.map((st) => st.id)).not.toContain('futuro');
    const recursos = sub.flatMap((st) => st.fields).find((f) => f.id === 'recursos')!;
    expect(recursos.options).not.toContain('Robótica');
    const emTipo = sub.flatMap((st) => st.fields).find((f) => f.id === 'em_tipo')!;
    expect(emTipo.options).toContain('Pública e particular');
    // Nome em maiúsculas na planilha.
    const { columns, row } = toRow(sub, { aluno_nome: 'Ana de Souza', modalidade: 'Subsequente' });
    expect(row[columns.indexOf('Seu nome completo')]).toBe('ANA DE SOUZA');
    // O Integrado continua completo, com "Outro" em Sexo e "Sozinho(a)" em quem mora.
    const int = buildSteps(configFor('Integrado')).flatMap((st) => st.fields);
    expect(int.find((f) => f.id === 'aluno_sexo')!.other).toBe(true);
    expect(int.find((f) => f.id === 'mora_com')!.options).toContain('Sozinho(a)');
    expect(int.map((f) => f.id)).toContain('interesses');
    const { columns: c2, row: r2 } = toRow(buildSteps(configFor('Integrado')), {
      aluno_nome: 'Ana de Souza',
    });
    expect(r2[c2.indexOf('Seu nome completo')]).toBe('Ana de Souza');
  });
  it('colunas do endereço que o script usa para a distância', () => {
    const { columns } = toRow(buildSteps(CONFIG), fullValues());
    expect(columns).toEqual(
      expect.arrayContaining(['Bairro', 'Cidade (Endereço)', 'Estado (Endereço)']),
    );
  });
  it('endereços: modalidade e painel', () => {
    expect(modalidadeFromPath('/subsequente')).toBe('Subsequente');
    expect(modalidadeFromPath('/subsequente/admin')).toBe('Subsequente');
    expect(modalidadeFromPath('/integrado')).toBe('Integrado');
    expect(modalidadeFromPath('/')).toBe('Integrado');
    expect(isAdminPath('/admin')).toBe(true);
    expect(isAdminPath('/subsequente/admin/')).toBe(true);
    expect(isAdminPath('/integrado/admin')).toBe(true);
    expect(isAdminPath('/subsequente')).toBe(false);
    expect(isAdminPath('/administracao')).toBe(false);
  });
  it('maior de idade: sem responsável e pais só com o nome', () => {
    const v: Values = {
      aluno_nascimento: '10/01/2000',
      mae_situacao: 'Viva',
      mae_nome: 'Maria Souza',
    };
    expect(adulto(v)).toBe(true);
    expect(isStepVisible(step('responsavel'), v)).toBe(false);
    expect(validateStep(step('mae'), v, TODAY)).toEqual({});
    const menor: Values = { ...v, aluno_nascimento: '10/01/2010' };
    expect(isStepVisible(step('responsavel'), menor)).toBe(true);
    expect(validateStep(step('mae'), menor, TODAY)).toHaveProperty('mae_cpf');
  });
  it('Subsequente: etapa do ensino médio e idade até 70', () => {
    expect(isStepVisible(step('escola_anterior'), { modalidade: 'Integrado' })).toBe(false);
    expect(isStepVisible(step('escola_anterior'), { modalidade: 'Subsequente' })).toBe(true);
    const nasc = step('identificacao').fields.find((f) => f.id === 'aluno_nascimento')!;
    expect(
      fieldError(nasc, { modalidade: 'Integrado', aluno_nascimento: '10/01/1980' }, TODAY),
    ).toMatch(/46 anos/);
    expect(
      fieldError(nasc, { modalidade: 'Subsequente', aluno_nascimento: '10/01/1980' }, TODAY),
    ).toBeNull();
    expect(
      isVisible(
        step('escola_anterior').fields.find((f) => f.id === 'em_cidade')!,
        { em_uf: 'PE' },
      ),
    ).toBe(true);
  });
  it('Integrado: etapa do ensino fundamental (vai para o diploma)', () => {
    expect(isStepVisible(step('fundamental'), { modalidade: 'Integrado' })).toBe(true);
    expect(isStepVisible(step('fundamental'), { modalidade: 'Subsequente' })).toBe(false);
    expect(validateStep(step('fundamental'), { modalidade: 'Integrado' }, TODAY)).toHaveProperty(
      'ef_escola',
    );
    const { columns, row } = toRow(steps, {
      modalidade: 'Integrado',
      ef_escola: 'Colégio 2001',
      ef_uf: 'PE',
      ef_cidade: 'Olinda',
      ef_ano: '2025',
    });
    expect(row[columns.indexOf('Escola onde terminou o ensino fundamental')]).toBe('Colégio 2001');
    expect(row[columns.indexOf('Cidade da escola do fundamental')]).toBe('Olinda');
    expect(columns).toContain('Estado da escola'); // a do ensino médio continua com o mesmo nome
  });
  it('etapa escondida vai vazia para a planilha', () => {
    const { columns, row } = toRow(steps, {
      aluno_nascimento: '10/01/2000',
      resp_quem: 'Mãe',
      em_escola: 'EREM X',
      modalidade: 'Integrado',
    });
    expect(row[columns.indexOf('Quem é o responsável?')]).toBe('');
    expect(row[columns.indexOf('Escola onde terminou o ensino médio')]).toBe('');
  });
});
