import request from 'supertest';
import type { Express } from 'express';
import { createApp } from '../src/app.js';
import type { Config } from '../src/config.js';
import { openDb, type DbHandle } from '../src/db/client.js';
import { MemoryMailer } from '../src/lib/mailer.js';

export const testConfig: Config = {
  env: 'test',
  port: 0,
  databaseUrl: 'pglite:memory',
  jwtSecret: 'test-secret-0123456789abcdef0123456789',
  accessTokenTtlSeconds: 900,
  refreshTokenTtlDays: 30,
  corsOrigins: ['http://localhost:8081'],
  appUrl: 'http://localhost:8081',
  mailFrom: 'teste@financeflow.app',
};

export interface TestEnv {
  app: Express;
  mailer: MemoryMailer;
  handle: DbHandle;
}

export async function setupTestEnv(): Promise<TestEnv> {
  const handle = await openDb('pglite:memory');
  const mailer = new MemoryMailer();
  const app = createApp({ db: handle.db, config: testConfig, mailer });
  return { app, mailer, handle };
}

let counter = 0;
export async function registerUser(app: Express, overrides: Partial<{ name: string; email: string; password: string }> = {}) {
  counter += 1;
  const body = {
    name: overrides.name ?? 'Usuária Teste',
    email: overrides.email ?? `user${counter}-${Date.now()}@teste.com`,
    password: overrides.password ?? 'senhaForte123',
    acceptTerms: true,
  };
  const res = await request(app).post('/api/auth/register').send(body);
  if (res.status !== 201) throw new Error(`register failed: ${res.status} ${JSON.stringify(res.body)}`);
  const token = res.body.accessToken as string;
  const api = {
    get: (url: string) => request(app).get(`/api${url}`).set('Authorization', `Bearer ${token}`),
    post: (url: string, data?: object) => request(app).post(`/api${url}`).set('Authorization', `Bearer ${token}`).send(data ?? {}),
    patch: (url: string, data?: object) => request(app).patch(`/api${url}`).set('Authorization', `Bearer ${token}`).send(data ?? {}),
    delete: (url: string, data?: object) => request(app).delete(`/api${url}`).set('Authorization', `Bearer ${token}`).send(data ?? {}),
  };
  return { ...res.body, password: body.password, email: body.email, api };
}
