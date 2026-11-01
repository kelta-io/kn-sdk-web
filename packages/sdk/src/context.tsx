import { createContext, type ReactNode, useContext } from 'react';
import type { ApiClient } from './http/client.ts';

const ApiContext = createContext<ApiClient | null>(null);

export interface ApiProviderProps {
  readonly client: ApiClient;
  readonly children: ReactNode;
}

/** Gives the workspace's `ApiClient` to every hook and block below it. */
export function ApiProvider({ client, children }: ApiProviderProps): ReactNode {
  return <ApiContext.Provider value={client}>{children}</ApiContext.Provider>;
}

export function useApi(): ApiClient {
  const client = useContext(ApiContext);
  if (client === null) {
    throw new Error('useApi: no ApiProvider above this component');
  }
  return client;
}
