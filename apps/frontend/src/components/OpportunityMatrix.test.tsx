// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import OpportunityMatrix from './OpportunityMatrix';
import type { MatrixPoint } from '../types';

afterEach(cleanup);

describe('OpportunityMatrix – Controles de Expansão', () => {
  const points: MatrixPoint[] = [
    {
      normalizedModel: 'ONIX',
      vehicleYear: 2021,
      medianDaysOnLot: 14,
      medianPriceActive: 75000,
      soldCount: 10,
    },
  ];

  it('renderiza o botão de Maximizar na linha do título e aciona onToggleExpand', () => {
    const onToggleExpand = vi.fn();
    const { container } = render(
      <OpportunityMatrix
        points={points}
        region="SP"
        onSelectRow={vi.fn()}
        isExpanded={false}
        onToggleExpand={onToggleExpand}
      />
    );

    const titleRow = container.querySelector('.matrix-panel__title-row');
    expect(titleRow).toBeTruthy();

    const expandBtn = screen.getByRole('button', { name: 'Maximizar no Dashboard' });
    expect(expandBtn).toBeTruthy();
    expect(titleRow?.contains(expandBtn)).toBe(true);

    fireEvent.click(expandBtn);
    expect(onToggleExpand).toHaveBeenCalledTimes(1);
  });

  it('ao estar maximizado, o botão vira "Restaurar visualização" e aplica classe de expansão', () => {
    const { container } = render(
      <OpportunityMatrix
        points={points}
        region="SP"
        onSelectRow={vi.fn()}
        isExpanded={true}
        onToggleExpand={vi.fn()}
      />
    );

    expect(screen.getByRole('button', { name: 'Restaurar visualização' })).toBeTruthy();
    expect(container.querySelector('.matrix-panel--expanded')).toBeTruthy();
  });
});
