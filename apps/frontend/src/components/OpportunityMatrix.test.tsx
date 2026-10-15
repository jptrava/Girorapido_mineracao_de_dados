// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import OpportunityMatrix from './OpportunityMatrix';
import type { MatrixPoint } from '../types';

afterEach(cleanup);

describe('OpportunityMatrix – Controles de Tela Cheia e Expansão', () => {
  const points: MatrixPoint[] = [
    {
      normalizedModel: 'ONIX',
      vehicleYear: 2021,
      medianDaysOnLot: 14,
      medianPriceActive: 75000,
      soldCount: 10,
    },
  ];

  it('renderiza os botões de Tela Cheia e Maximizar', () => {
    const onToggleExpand = vi.fn();
    render(
      <OpportunityMatrix
        points={points}
        region="SP"
        onSelectRow={vi.fn()}
        isExpanded={false}
        onToggleExpand={onToggleExpand}
      />
    );

    const fullscreenBtn = screen.getByRole('button', { name: 'Tela cheia' });
    const expandBtn = screen.getByRole('button', { name: 'Maximizar no Dashboard' });

    expect(fullscreenBtn).toBeTruthy();
    expect(expandBtn).toBeTruthy();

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

  it('clicar em Tela Cheia chama requestFullscreen no container', async () => {
    const { container } = render(
      <OpportunityMatrix
        points={points}
        region="SP"
        onSelectRow={vi.fn()}
      />
    );

    const section = container.querySelector('.matrix-panel') as HTMLElement;
    section.requestFullscreen = vi.fn().mockResolvedValue(undefined);

    const fullscreenBtn = screen.getByRole('button', { name: 'Tela cheia' });
    fireEvent.click(fullscreenBtn);

    expect(section.requestFullscreen).toHaveBeenCalledTimes(1);
  });

  it('atualiza o estado e texto do botão quando entra em tela cheia', () => {
    const { container } = render(
      <OpportunityMatrix
        points={points}
        region="SP"
        onSelectRow={vi.fn()}
      />
    );

    const section = container.querySelector('.matrix-panel') as HTMLElement;

    // Simula document.fullscreenElement sendo o painel
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      value: section,
    });
    fireEvent(document, new Event('fullscreenchange'));

    expect(screen.getByRole('button', { name: 'Sair da tela cheia' })).toBeTruthy();
  });
});
