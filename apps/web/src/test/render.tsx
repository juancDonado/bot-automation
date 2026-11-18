import { createMemoryHistory } from '@tanstack/react-router';
import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createServices } from '@/infrastructure/create-services';
import { createApp } from '@/ui/app';

/**
 * Renders the whole app at `path` with the real HTTP client, so tests drive
 * it like a person would and answer its requests with MSW.
 */
export function renderApp(path: string) {
  const app = createApp({ createServices, history: createMemoryHistory({ initialEntries: [path] }) });
  render(app.element);
  return { ...app, user: userEvent.setup(), href: () => app.router.state.location.href };
}
