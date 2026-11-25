import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { i18n } from '@/ui/i18n/i18n';
import { ConfirmByTypingDialog } from './confirm-by-typing-dialog';
import { CopyButton } from './copy-button';
import { SecretField } from './secret-field';
import { Button } from './ui/button';
import { SelectMenu } from './ui/select-menu';

describe('ConfirmByTypingDialog', () => {
  function setup() {
    const onConfirm = vi.fn();
    render(
      <ConfirmByTypingDialog
        open
        onOpenChange={() => undefined}
        title="Desactivar Casa Nébula"
        description="El bot dejará de contestar."
        expected="Casa Nébula"
        confirmLabel="Desactivar empresa"
        onConfirm={onConfirm}
      />,
    );
    return { onConfirm, user: userEvent.setup() };
  }

  it('only lets confirm once the exact text is typed', async () => {
    const { onConfirm, user } = setup();
    const confirm = screen.getByRole('button', { name: 'Desactivar empresa' });
    const input = screen.getByLabelText('Escribe "Casa Nébula" para confirmar');

    expect(confirm).toBeDisabled();
    await user.type(input, 'casa nébula');
    expect(confirm).toBeDisabled();

    await user.clear(input);
    await user.type(input, 'Casa Nébula');
    expect(confirm).toBeEnabled();
    await user.click(confirm);

    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('explains what is about to happen', () => {
    setup();

    expect(screen.getByRole('dialog', { name: 'Desactivar Casa Nébula' })).toHaveTextContent(
      'El bot dejará de contestar.',
    );
  });
});

describe('CopyButton', () => {
  it('copies the value and says so', async () => {
    const user = userEvent.setup();
    render(<CopyButton value="https://bot.example.com/webhooks/whatsapp/t1" label="Copiar URL" />);

    await user.click(screen.getByRole('button', { name: 'Copiar URL' }));

    expect(await screen.findByText('Copiado')).toBeInTheDocument();
    await expect(navigator.clipboard.readText()).resolves.toBe('https://bot.example.com/webhooks/whatsapp/t1');
  });
});

describe('SecretField', () => {
  it('shows a stored secret only masked, as a placeholder, and says how to keep it', () => {
    render(<SecretField label="Access token" masked="••••oken" />);

    const input = screen.getByLabelText('Access token');
    expect(input).toHaveAttribute('type', 'password');
    expect(input).toHaveAttribute('placeholder', '••••oken');
    expect(input).toHaveValue('');
    expect(screen.getByText('Déjalo vacío para conservar el actual')).toBeInTheDocument();
  });

  it('has no hint when nothing is stored yet', () => {
    render(<SecretField label="Access token" masked={null} />);

    expect(screen.queryByText('Déjalo vacío para conservar el actual')).not.toBeInTheDocument();
  });
});

describe('Button', () => {
  it('renders the secondary variant', () => {
    render(<Button variant="secondary">Guardar</Button>);
    expect(screen.getByRole('button', { name: 'Guardar' })).toBeEnabled();
  });
});

describe('SelectMenu', () => {
  const COMPANIES = [
    'Casa Nébula',
    'Dental Sonrisa',
    'Ferretería Ñandú',
    'Gym Pulso',
    'Hotel Brisa',
    'Iris Spa',
    'Juguetes Ola',
  ];

  function setup(value = 'Casa Nébula') {
    const onChange = vi.fn();
    render(
      <SelectMenu
        aria-label="Empresa"
        value={value}
        onChange={onChange}
        options={COMPANIES.map((name) => ({ value: name, label: name, count: name.length }))}
      />,
    );
    return { onChange, user: userEvent.setup() };
  }

  it('shows the chosen option with a check, and picks another', async () => {
    const { onChange, user } = setup();
    expect(screen.getByRole('button', { name: 'Empresa' })).toHaveTextContent('Casa Nébula');

    await user.click(screen.getByRole('button', { name: 'Empresa' }));
    expect(screen.getByRole('menuitemradio', { name: /Casa Nébula/ })).toHaveAttribute('aria-checked', 'true');
    await user.click(screen.getByRole('menuitemradio', { name: /Gym Pulso/ }));

    expect(onChange).toHaveBeenCalledWith('Gym Pulso');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('long lists get a search that ignores accents, and Enter picks the first match', async () => {
    const { onChange, user } = setup();
    await user.click(screen.getByRole('button', { name: 'Empresa' }));

    await user.type(screen.getByRole('searchbox', { name: 'Buscar…' }), 'nandu');
    expect(screen.getAllByRole('menuitemradio').map((item) => item.textContent)).toEqual(['Ferretería Ñandú16']);
    expect(screen.getByText('Resultados: 1')).toBeInTheDocument();
    await user.keyboard('{Enter}');

    expect(onChange).toHaveBeenCalledWith('Ferretería Ñandú');
  });

  it('counts the matches in the language on screen', async () => {
    await i18n.changeLanguage('en');
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Empresa' }));

    await user.type(screen.getByRole('searchbox', { name: 'Search…' }), 'nandu');

    expect(screen.getByText('Results: 1')).toBeInTheDocument();
    expect(screen.getByText(/^of \d+$/)).toBeInTheDocument();
  });
});
