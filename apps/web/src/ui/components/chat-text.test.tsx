import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ChatText } from './chat-text';

describe('ChatText', () => {
  it('shows the formatting instead of the markers', () => {
    const { container } = render(
      <ChatText text={'**Casa Nébula** te cuenta:\n- Envío *gratis*\n- [Catálogo](https://tienda.co/cat)'} />,
    );

    expect(container).not.toHaveTextContent('**');
    expect(screen.getByText('Casa Nébula').tagName).toBe('STRONG');
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    const link = screen.getByRole('link', { name: 'Catálogo' });
    expect(link).toHaveAttribute('href', 'https://tienda.co/cat');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('renders markup in the text as text, never as HTML', () => {
    const { container } = render(<ChatText text={'<img src=x onerror="alert(1)"> hola'} />);

    expect(container.querySelector('img')).toBeNull();
    expect(container).toHaveTextContent('<img src=x onerror="alert(1)"> hola');
  });
});
