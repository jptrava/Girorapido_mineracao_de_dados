// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import SubscriptionPage from './SubscriptionPage';

const getSubscription = vi.fn();
vi.mock('../services/api', () => ({
  getSubscription: () => getSubscription(),
  createPortalSession: vi.fn(),
  createResubscribeCheckout: vi.fn(),
  logout: vi.fn(),
}));

afterEach(cleanup);

describe('SubscriptionPage', () => {
  it('assinatura encerrada oferece assinar de novo', async () => {
    getSubscription.mockResolvedValue({ status: 'canceled', canResubscribe: true, currentPeriodEnd: '2026-11-12T12:00:00Z' });
    render(<SubscriptionPage />);
    expect(await screen.findByRole('button', { name: 'Assinar novamente' })).toBeTruthy();
    expect(screen.getByText(/Último período pago até 12\/11\/2026/)).toBeTruthy();
  });

  it('assinatura em atraso leva ao portal, sem criar assinatura nova', async () => {
    getSubscription.mockResolvedValue({ status: 'past_due', canResubscribe: false, currentPeriodEnd: null });
    render(<SubscriptionPage />);
    expect(await screen.findByRole('button', { name: 'Gerenciar assinatura' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Assinar novamente' })).toBeNull();
  });
});
