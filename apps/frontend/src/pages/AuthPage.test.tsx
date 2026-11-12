// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AuthPage from './AuthPage';

const startCheckout = vi.fn();
vi.mock('../services/checkout', () => ({ startCheckout: (c: unknown) => startCheckout(c) }));
vi.mock('../services/api', () => ({ login: vi.fn(), removeToken: vi.fn() }));

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<AuthPage />} />
        <Route path="/create-account" element={<AuthPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('AuthPage', () => {
  beforeEach(() => startCheckout.mockReset());
  afterEach(cleanup);

  it('alterna entre login e cadastro pelo botão central', async () => {
    renderAt('/login');
    expect(screen.getByRole('heading', { name: 'Acessar Painel' })).toBeTruthy();

    fireEvent.click(document.querySelector('.auth-swap')!);
    expect(await screen.findByRole('heading', { name: 'Criar conta' })).toBeTruthy();

    fireEvent.click(document.querySelector('.auth-swap')!);
    expect(await screen.findByRole('heading', { name: 'Acessar Painel' })).toBeTruthy();
  });

  it('cadastro válido vai ao checkout sem criar conta antes do pagamento', async () => {
    startCheckout.mockResolvedValue('https://checkout.stripe.test/x');
    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, assign });
    renderAt('/create-account');

    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'novo@loja.com.br' } });
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'senha1234' } });
    fireEvent.change(screen.getByLabelText('Confirmar senha'), { target: { value: 'senha1234' } });
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta e assinar' }));

    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://checkout.stripe.test/x'));
    expect(startCheckout).toHaveBeenCalledWith({ email: 'novo@loja.com.br', password: 'senha1234', plan: 'STANDARD' });
    vi.unstubAllGlobals();
  });

  it('senhas diferentes não chamam o checkout', async () => {
    renderAt('/create-account');

    fireEvent.change(screen.getByLabelText('E-mail'), { target: { value: 'novo@loja.com.br' } });
    fireEvent.change(screen.getByLabelText('Senha'), { target: { value: 'senha1234' } });
    fireEvent.change(screen.getByLabelText('Confirmar senha'), { target: { value: 'outra1234' } });
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta e assinar' }));

    expect(await screen.findByText('As senhas não coincidem.')).toBeTruthy();
    expect(startCheckout).not.toHaveBeenCalled();
  });
});
