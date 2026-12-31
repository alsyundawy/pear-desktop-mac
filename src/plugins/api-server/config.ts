export enum AuthStrategy {
  AUTH_AT_FIRST = 'AUTH_AT_FIRST',
  NONE = 'NONE',
}

export interface APIServerConfig {
  enabled: boolean;
  hostname: string;
  port: number;
  authStrategy: AuthStrategy;
  secret: string;

  authorizedClients: string[];
  useHttps: boolean;
  certPath: string;
  keyPath: string;
  mcpEnabled: boolean;
}

export const generateApiSecret = (): string => {
  const bytes = new Uint8Array(32);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return '';
};

export const defaultAPIServerConfig: APIServerConfig = {
  enabled: false,
  hostname: '0.0.0.0',
  port: 26538,
  authStrategy: AuthStrategy.AUTH_AT_FIRST,
  secret: generateApiSecret(),

  authorizedClients: [],
  useHttps: false,
  certPath: '',
  keyPath: '',
  mcpEnabled: false,
};
