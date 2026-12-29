import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { countOnBase } from '@/lib/charts';
import { HBars, shortLabels } from './ChartKit';

describe('gráficos sem pular ao filtrar', () => {
  const base = [
    { label: 'Olinda', n: 5 },
    { label: 'Paulista', n: 3 },
    { label: 'Outras cidades', n: 2 },
  ];

  it('conta nas barras de antes: ordem igual, zeradas ficam e o resto vai para "Outras"', () => {
    expect(countOnBase(['Paulista', 'Paulista', 'Recife', ''], base)).toEqual([
      { label: 'Olinda', n: 0 },
      { label: 'Paulista', n: 2 },
      { label: 'Outras cidades', n: 1 },
    ]);
  });

  it('a barra zerada continua no lugar, sem clique', () => {
    render(
      <HBars
        bars={[{ label: 'Paulista', n: 3 }]}
        base={base}
        total={3}
        title="Cidade"
        onPick={() => {}}
      />,
    );
    expect(screen.getByText('Olinda')).toBeInTheDocument();
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });

  it('nomes curtos, sem perder a diferença entre bairros iguais', () => {
    expect(
      shortLabels([
        'Rio Doce · Olinda',
        'Centro · Olinda',
        'Centro · Paulista',
        '2 salários (R$ 3.036)',
      ]),
    ).toEqual(['Rio Doce', 'Centro · Olinda', 'Centro · Paulista', '2 salários']);
  });
});
