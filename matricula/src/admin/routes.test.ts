import { describe, expect, it } from 'vitest';
import { adminPath, filterQuery, parseAdminPath, parseFilters } from './routes';

describe('rotas do painel', () => {
  it('lê a aba e o formulário do endereço', () => {
    expect(parseAdminPath('/admin')).toEqual({ tab: 'geral', form: null });
    expect(parseAdminPath('/admin/graficos')).toEqual({ tab: 'graficos', form: null });
    expect(parseAdminPath('/admin/formularios/formulariointegrado/')).toEqual({
      tab: 'formulario',
      form: 'Integrado',
    });
    expect(parseAdminPath('/subsequente/admin/matriculas')).toEqual({ tab: 'alunos', form: null });
    expect(parseAdminPath('/admin/nada')).toEqual({ tab: 'geral', form: null });
  });

  it('monta o endereço mantendo o começo atual', () => {
    expect(adminPath({ tab: 'geral', form: null })).toBe('/admin');
    expect(adminPath({ tab: 'formulario', form: 'Subsequente' })).toBe(
      '/admin/formularios/formulariosubsequente',
    );
    expect(adminPath({ tab: 'graficos', form: null }, '/integrado/admin/x')).toBe(
      '/integrado/admin/graficos',
    );
  });
});

describe('filtros no endereço', () => {
  it('lê e escreve só os gráficos conhecidos', () => {
    expect(parseFilters('?bairro=Rio+Doce+%C2%B7+Olinda&sexo=Feminino&x=1')).toEqual({
      bairro: 'Rio Doce · Olinda',
      sexo: 'Feminino',
    });
    expect(parseFilters('')).toEqual({});
    const q = filterQuery({ sexo: 'Feminino', bairro: 'Rio Doce · Olinda', cor: undefined });
    expect(parseFilters(q)).toEqual({ bairro: 'Rio Doce · Olinda', sexo: 'Feminino' });
    expect(filterQuery({})).toBe('');
  });
});
