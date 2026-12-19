import { describe, expect, it } from 'vitest';
import { toRecords } from './adminData';
import {
  ageAtToday,
  charts,
  compareYears,
  countBars,
  filteredCharts,
  filterRecs,
  parseKm,
  placeKey,
} from './charts';

const header = [
  'Protocolo',
  'Status',
  'Data de nascimento',
  'Sexo',
  'Bairro',
  'Cidade (Endereço)',
  'Estado (Endereço)',
  'Distância da escola (km)',
  'Essa escola era',
];
const rows = [
  ['MAT-1', 'Matriculado', '10/05/2010', 'Feminino', 'Rio Doce', 'Olinda', 'PE', '1,2', ''],
  ['MAT-2', 'Pendente', '01/01/2000', 'Masculino', 'Peixinhos', 'Olinda', 'PE', '6', 'Pública'],
  ['MAT-3', 'Matriculado', '01/01/1990', 'Feminino', 'Boa Vista', 'Recife', 'PE', '', 'Particular'],
  ['MAT-4', 'Cancelado', '01/01/2010', 'Feminino', 'Boa Vista', 'Recife', 'PE', '15', ''],
];
const recs = toRecords(header, rows);
const TODAY = new Date(2027, 1, 1);

describe('gráficos do painel', () => {
  it('auxiliares: chave do lugar igual à do script, km com vírgula e idade', () => {
    expect(placeKey(' Jardim  Atlântico', 'Olinda', 'PE')).toBe('jardim atlantico|olinda|pe');
    expect(parseKm('12,3')).toBe(12.3);
    expect(parseKm('')).toBeNull();
    expect(parseKm('x')).toBeNull();
    expect(ageAtToday('10/05/2010', TODAY)).toBe(16);
    expect(ageAtToday('01/02/2010', TODAY)).toBe(17);
    expect(ageAtToday('99/99', TODAY)).toBeNull();
    expect(countBars(['a', 'b', 'a', 'c', ''], 2, 'Outros')).toEqual([
      { label: 'a', n: 2 },
      { label: 'b', n: 1 },
      { label: 'Outros', n: 1 },
    ]);
  });

  it('conta só as matrículas ativas, por cidade, bairro, distância e perfil', () => {
    const c = charts(
      header,
      recs,
      { 'rio doce|olinda|pe': [-7.97, -34.85], '|recife|pe': [-8.06, -34.88] },
      TODAY,
    );
    expect(c.total).toBe(3);
    expect(c.cidades).toEqual([
      { label: 'Olinda', n: 2 },
      { label: 'Recife', n: 1 },
    ]);
    expect(c.distancia.map((b) => b.n)).toEqual([1, 0, 1, 0, 0, 1]);
    expect(c.distancia.at(-1)!.label).toBe('Sem informação');
    expect(c.mediaKm).toBeCloseTo(3.6);
    expect(c.idade.find((b) => b.label === '16')!.n).toBe(1);
    expect(c.idade.find((b) => b.label === '30 ou mais')!.n).toBe(1);
    expect(c.sexo).toEqual([
      { label: 'Feminino', n: 2 },
      { label: 'Masculino', n: 1 },
    ]);
    expect(c.escola).toHaveLength(2);
    // Bairro sem coordenada usa a cidade; sem nenhuma das duas, fica fora do mapa.
    expect(c.pontos.map((p) => p.label).sort()).toEqual(['Recife', 'Rio Doce · Olinda']);
  });

  it('comparar anos: agrupa por período, do mais antigo ao mais novo', () => {
    expect(
      compareYears([
        ['2027.1', 'Subsequente', 'Enfermagem', 10, 1],
        ['2026', 'Subsequente', 'Enfermagem', 8, 0],
        ['2027.1', 'Subsequente', 'Farmácia', 5, 0],
      ]),
    ).toEqual([
      { periodo: '2026', cursos: [{ label: 'Subsequente · Enfermagem', n: 8 }], total: 8 },
      {
        periodo: '2027.1',
        cursos: [
          { label: 'Subsequente · Enfermagem', n: 10 },
          { label: 'Subsequente · Farmácia', n: 5 },
        ],
        total: 15,
      },
    ]);
  });
});

describe('filtros dos gráficos', () => {
  it('filtra pelas barras dos gráficos e soma os filtros', () => {
    const prot = (f: Parameters<typeof filterRecs>[2]) =>
      filterRecs(header, recs, f, TODAY).map((r) => r.protocolo);
    expect(prot({})).toEqual(['MAT-1', 'MAT-2', 'MAT-3', 'MAT-4']);
    expect(prot({ cidade: 'Olinda' })).toEqual(['MAT-1', 'MAT-2']);
    expect(prot({ bairro: 'Boa Vista · Recife' })).toEqual(['MAT-3', 'MAT-4']);
    expect(prot({ sexo: 'Feminino', cidade: 'Olinda' })).toEqual(['MAT-1']);
    expect(prot({ distancia: 'Sem informação' })).toEqual(['MAT-3']);
    expect(prot({ distancia: 'Até 2 km' })).toEqual(['MAT-1']);
    expect(prot({ idade: '16' })).toEqual(['MAT-1']);
    expect(prot({ status: 'Cancelado' })).toEqual(['MAT-4']);
    expect(prot({ busca: 'mat-2' })).toEqual(['MAT-2']);
    expect(prot({ busca: 'MAT', status: 'Matriculado', cidade: 'Recife' })).toEqual(['MAT-3']);
  });

  it('o gráfico filtrado mostra todas as barras dele (seguindo só os outros filtros)', () => {
    const c = filteredCharts(header, recs, { sexo: 'Feminino', cidade: 'Olinda' }, {}, TODAY);
    expect(c.total).toBe(1);
    // Sexo segue só a cidade: Olinda tem 1 feminino e 1 masculino.
    expect(c.sexo).toEqual([
      { label: 'Feminino', n: 1 },
      { label: 'Masculino', n: 1 },
    ]);
    expect(c.totais).toEqual({ cidade: 2, sexo: 2 });
    // Cidade segue só o sexo (ativas: MAT-1 Olinda e MAT-3 Recife).
    expect(c.cidades.map((b) => b.label).sort()).toEqual(['Olinda', 'Recife']);
    // Os demais seguem os dois filtros.
    expect(c.bairros).toEqual([{ label: 'Rio Doce · Olinda', n: 1 }]);
  });
});
