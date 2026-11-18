import { createContext, useContext } from 'react';
import type { Services } from '@/application/services';

export const ServicesContext = createContext<Services | null>(null);

/** The only way the UI reaches the API. */
export function useServices(): Services {
  const services = useContext(ServicesContext);
  if (!services) throw new Error('useServices must be used inside <ServicesProvider>.');
  return services;
}
