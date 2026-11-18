import type { ReactNode } from 'react';
import type { Services } from '@/application/services';
import { ServicesContext } from './services-context';

export function ServicesProvider({ services, children }: { services: Services; children: ReactNode }) {
  return <ServicesContext.Provider value={services}>{children}</ServicesContext.Provider>;
}
