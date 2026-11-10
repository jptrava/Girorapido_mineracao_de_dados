// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import OpportunityCard from './OpportunityCard';
import type { OpportunityItem } from '../types';

const item: OpportunityItem = {
  externalId: '1',
  normalizedModel: 'VOLKSWAGEN POLO',
  brand: 'VOLKSWAGEN',
  vehicleYear: 2025,
  version: 'Polo Track 1.0 Flex',
  price: 54600,
  oldPrice: 57500,
  referencePrice: 73315,
  marginValue: 18715,
  marginPercent: 25.5,
  verify: false,
  mileage: 51000,
  referenceMileage: 38000,
  city: 'Itapevi',
  neighborhood: 'Jardim Paulista',
  state: 'SP',
  publishedAt: new Date(Date.now() - 5 * 86_400_000).toISOString(),
  firstSeenAt: new Date(Date.now() - 9 * 86_400_000).toISOString(),
  lastSeenAt: new Date(Date.now() - 6 * 3_600_000).toISOString(),
  imageUrl: 'https://img.olx.com.br/a.webp',
  hasAuction: null,
  isSettled: null,
  medianDaysOnLot: 11.6,
  rank: 3,
  url: 'https://sp.olx.com.br/anuncio',
};

afterEach(cleanup);

describe('OpportunityCard', () => {
  it('dentro de um modelo não é clicável, omite o giro e mostra margem negativa sem sinal de +', () => {
    render(<OpportunityCard item={{ ...item, marginValue: -2000, marginPercent: -3.6 }} />);
    expect(screen.getByRole('heading', { name: 'Polo Track 1.0 Flex' })).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByText(/Vende em/)).toBeNull();
    expect(screen.queryByText(/^\+/)).toBeNull();
  });

  it('mostra margem, km do grupo, tempo no ar e giro', () => {
    render(<OpportunityCard item={item} onSelect={vi.fn()} />);
    expect(screen.getByText(/18\.715/)).toBeTruthy();
    expect(screen.getByText(/Preço FIPE.*73\.315/)).toBeTruthy();
    expect(screen.getByText('51 mil km · grupo: 38 mil')).toBeTruthy();
    expect(screen.getByText('No ar há 5 dias · verificado há 6 h')).toBeTruthy();
    expect(screen.getByText('Vende em ~12 dias · #3 em SP')).toBeTruthy();
  });

  it('selo "Verifique" só aparece quando o desconto passa do limite de sanidade', () => {
    const { rerender } = render(<OpportunityCard item={item} onSelect={vi.fn()} />);
    expect(screen.queryByText('Verifique')).toBeNull();

    rerender(<OpportunityCard item={{ ...item, marginPercent: 87.4, verify: true }} onSelect={vi.fn()} />);
    expect(screen.getByText('Verifique')).toBeTruthy();
  });

  it('só mostra selos quando o dado existe', () => {
    const { rerender } = render(<OpportunityCard item={item} onSelect={vi.fn()} />);
    expect(screen.queryByText('Leilão')).toBeNull();
    expect(screen.queryByText('Não quitado')).toBeNull();

    rerender(<OpportunityCard item={{ ...item, hasAuction: true, isSettled: false }} onSelect={vi.fn()} />);
    expect(screen.getByText('Leilão')).toBeTruthy();
    expect(screen.getByText('Não quitado')).toBeTruthy();
  });

  it('troca a foto pelo ícone quando ela falha ou não existe', () => {
    const { rerender } = render(<OpportunityCard item={item} onSelect={vi.fn()} />);
    const img = screen.getByRole('img', { name: 'VOLKSWAGEN POLO 2025' });
    expect(img.getAttribute('referrerpolicy')).toBe('no-referrer');
    fireEvent.error(img);
    expect(screen.getByRole('img', { name: 'Foto indisponível' })).toBeTruthy();

    rerender(<OpportunityCard item={{ ...item, externalId: '2', imageUrl: null }} onSelect={vi.fn()} />);
    expect(screen.getByRole('img', { name: 'Foto indisponível' })).toBeTruthy();
  });

  it('clique no card abre o modelo; o link da OLX não abre', () => {
    const onSelect = vi.fn();
    render(<OpportunityCard item={item} onSelect={onSelect} />);

    const link = screen.getByRole('link', { name: /Ver na OLX/ });
    expect(link.getAttribute('rel')).toBe('noopener noreferrer');
    fireEvent.click(link);
    expect(onSelect).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'VOLKSWAGEN POLO 2025' }));
    expect(onSelect).toHaveBeenCalledWith({ normalizedModel: 'VOLKSWAGEN POLO', vehicleYear: 2025 });
  });
});
