import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach } from 'vitest';
import { i18n } from '@/ui/i18n/i18n';
import { server } from './msw-server';

// A request no test declared is a bug in the test or in the code: fail loudly.
beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
// Tests read the Spanish texts, whatever language the machine running them has.
beforeEach(() => void i18n.changeLanguage('es'));
afterEach(() => {
  server.resetHandlers();
  cleanup();
  // Preferences one test saves (panels, alerts) must not leak into the next.
  localStorage.clear();
});
afterAll(() => server.close());

// jsdom has no layout engine: give Recharts the observer it asks for (it never fires).
class ResizeObserverStub implements ResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
globalThis.ResizeObserver ??= ResizeObserverStub;
