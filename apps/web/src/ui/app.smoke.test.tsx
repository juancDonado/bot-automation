import { screen } from '@testing-library/react';
import { signedInAs } from '@/test/api-mocks';
import { renderApp } from '@/test/render';

describe('App', () => {
  it('renders the login screen at /login', async () => {
    signedInAs(null);

    renderApp('/login');

    expect(await screen.findByRole('heading', { name: 'Ingresá a Bot Portal' })).toBeInTheDocument();
  });
});
