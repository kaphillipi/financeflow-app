import 'dotenv/config';

function required(name: string, fallbackForDev?: string): string {
  const value = process.env[name];
  if (value && value.trim() !== '') return value;
  if (process.env.NODE_ENV !== 'production' && fallbackForDev !== undefined) return fallbackForDev;
  throw new Error(`Variável de ambiente obrigatória ausente: ${name}`);
}

export interface Config {
  env: 'development' | 'test' | 'production';
  port: number;
  /** postgres://... em produção; "pglite:memory" ou "pglite:./.data" em dev/testes */
  databaseUrl: string;
  jwtSecret: string;
  accessTokenTtlSeconds: number;
  refreshTokenTtlDays: number;
  corsOrigins: string[];
  appUrl: string;
  resendApiKey?: string;
  mailFrom: string;
  /** Pasta com o build web do app (expo export). Se existir, o site é servido junto com a API. */
  webDir?: string;
}

export function loadConfig(): Config {
  const env = (process.env.NODE_ENV ?? 'development') as Config['env'];
  return {
    env,
    port: Number(process.env.PORT ?? 3333),
    databaseUrl: required('DATABASE_URL', 'pglite:./.data/dev'),
    jwtSecret: required('JWT_SECRET', 'dev-only-secret-change-me-0123456789abcdef'),
    accessTokenTtlSeconds: Number(process.env.ACCESS_TOKEN_TTL_SECONDS ?? 15 * 60),
    refreshTokenTtlDays: Number(process.env.REFRESH_TOKEN_TTL_DAYS ?? 30),
    corsOrigins: (process.env.CORS_ORIGINS ?? 'http://localhost:8081')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    appUrl: process.env.APP_URL ?? 'http://localhost:8081',
    resendApiKey: process.env.RESEND_API_KEY || undefined,
    mailFrom: process.env.MAIL_FROM ?? 'FinanceFlow <nao-responda@financeflow.app>',
    webDir: process.env.WEB_DIR || undefined,
  };
}
