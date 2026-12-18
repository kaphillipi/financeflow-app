import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { registerUser, setupTestEnv, type TestEnv } from './helpers.js';

let env: TestEnv;
beforeAll(async () => {
  env = await setupTestEnv();
});
afterAll(async () => {
  await env.handle.close();
});

describe('cadastro e login', () => {
  it('cadastra, cria as categorias padrão e devolve a sessão', async () => {
    const u = await registerUser(env.app, { email: 'Karina@Exemplo.com' });
    expect(u.user.email).toBe('karina@exemplo.com');
    expect(u.accessToken).toBeTruthy();
    expect(u.refreshToken).toBeTruthy();
    const cats = await u.api.get('/categories');
    expect(cats.status).toBe(200);
    expect(cats.body.length).toBe(13);
    expect(cats.body.some((c: { kind: string }) => c.kind === 'income')).toBe(true);
  });

  it('exige aceite dos termos e senha forte', async () => {
    const res = await request(env.app)
      .post('/api/auth/register')
      .send({ name: 'Ana', email: 'ana@teste.com', password: 'curta', acceptTerms: false });
    expect(res.status).toBe(400);
    const fields = res.body.error.details.map((d: { field: string }) => d.field);
    expect(fields).toContain('password');
    expect(fields).toContain('acceptTerms');
  });

  it('não permite e-mail duplicado', async () => {
    await registerUser(env.app, { email: 'dup@teste.com' });
    const res = await request(env.app)
      .post('/api/auth/register')
      .send({ name: 'Outra', email: 'DUP@teste.com', password: 'senhaForte123', acceptTerms: true });
    expect(res.status).toBe(409);
  });

  it('login com senha errada não revela se o e-mail existe', async () => {
    const u = await registerUser(env.app);
    const wrong = await request(env.app).post('/api/auth/login').send({ email: u.email, password: 'errada123' });
    const ghost = await request(env.app).post('/api/auth/login').send({ email: 'ninguem@teste.com', password: 'errada123' });
    expect(wrong.status).toBe(401);
    expect(ghost.status).toBe(401);
    expect(wrong.body.error.message).toBe(ghost.body.error.message);
    const ok = await request(env.app).post('/api/auth/login').send({ email: u.email, password: u.password });
    expect(ok.status).toBe(200);
  });

  it('rotas protegidas exigem token', async () => {
    expect((await request(env.app).get('/api/accounts')).status).toBe(401);
    expect((await request(env.app).get('/api/accounts').set('Authorization', 'Bearer lixo')).status).toBe(401);
  });

  it('erros internos não vazam detalhes', async () => {
    const res = await request(env.app).post('/api/auth/login').set('Content-Type', 'application/json').send('{quebrado');
    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).not.toMatch(/SyntaxError|at /);
  });
});

describe('refresh token', () => {
  it('rotaciona e detecta reuso', async () => {
    const u = await registerUser(env.app);
    const first = await request(env.app).post('/api/auth/refresh').send({ refreshToken: u.refreshToken });
    expect(first.status).toBe(200);
    expect(first.body.refreshToken).not.toBe(u.refreshToken);

    // Reusar o token antigo derruba todas as sessões, inclusive a nova.
    const reuse = await request(env.app).post('/api/auth/refresh').send({ refreshToken: u.refreshToken });
    expect(reuse.status).toBe(401);
    const afterReuse = await request(env.app).post('/api/auth/refresh').send({ refreshToken: first.body.refreshToken });
    expect(afterReuse.status).toBe(401);
  });

  it('logout invalida o refresh token', async () => {
    const u = await registerUser(env.app);
    expect((await request(env.app).post('/api/auth/logout').send({ refreshToken: u.refreshToken })).status).toBe(204);
    expect((await request(env.app).post('/api/auth/refresh').send({ refreshToken: u.refreshToken })).status).toBe(401);
  });
});

describe('redefinição de senha', () => {
  it('envia link, troca a senha uma única vez e encerra sessões', async () => {
    const u = await registerUser(env.app, { email: 'reset@teste.com' });
    const res = await request(env.app).post('/api/auth/forgot-password').send({ email: 'reset@teste.com' });
    expect(res.status).toBe(200);
    const mail = env.mailer.sent.at(-1)!;
    expect(mail.to).toBe('reset@teste.com');
    const token = decodeURIComponent(/token=([^\s]+)/.exec(mail.text)![1]);

    const reset = await request(env.app).post('/api/auth/reset-password').send({ token, password: 'novaSenha456' });
    expect(reset.status).toBe(200);
    const again = await request(env.app).post('/api/auth/reset-password').send({ token, password: 'outraSenha789' });
    expect(again.status).toBe(400);

    expect((await request(env.app).post('/api/auth/refresh').send({ refreshToken: u.refreshToken })).status).toBe(401);
    const login = await request(env.app).post('/api/auth/login').send({ email: 'reset@teste.com', password: 'novaSenha456' });
    expect(login.status).toBe(200);
  });

  it('e-mail inexistente recebe a mesma resposta e nenhum e-mail sai', async () => {
    const before = env.mailer.sent.length;
    const res = await request(env.app).post('/api/auth/forgot-password').send({ email: 'nao-existe@teste.com' });
    expect(res.status).toBe(200);
    expect(env.mailer.sent.length).toBe(before);
  });
});

describe('perfil e exclusão de conta (LGPD)', () => {
  it('exclui a conta e todos os dados com confirmação de senha', async () => {
    const u = await registerUser(env.app);
    const acc = await u.api.post('/accounts', { name: 'Nubank', type: 'checking', initialBalanceCents: 1000 });
    await u.api.post('/transactions', {
      kind: 'expense',
      description: 'Mercado',
      amountCents: 500,
      date: '2026-01-10',
      accountId: acc.body.id,
    });

    expect((await u.api.delete('/me', { password: 'errada' })).status).toBe(400);
    expect((await u.api.delete('/me', { password: u.password })).status).toBe(204);

    const login = await request(env.app).post('/api/auth/login').send({ email: u.email, password: u.password });
    expect(login.status).toBe(401);
    expect((await u.api.get('/accounts')).status).toBe(401);
  });

  it('exporta os dados do usuário', async () => {
    const u = await registerUser(env.app);
    const res = await u.api.get('/me/export');
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe(u.email);
    expect(res.body.categories.length).toBe(13);
    expect(JSON.stringify(res.body)).not.toContain('password');
  });
});

describe('isolamento entre usuários', () => {
  it('um usuário não enxerga nem altera dados de outro', async () => {
    const a = await registerUser(env.app);
    const b = await registerUser(env.app);
    const acc = await a.api.post('/accounts', { name: 'Conta da A', type: 'checking' });
    expect((await b.api.get('/accounts')).body).toHaveLength(0);
    expect((await b.api.patch(`/accounts/${acc.body.id}`, { name: 'hack' })).status).toBe(404);
    const tx = await b.api.post('/transactions', {
      kind: 'income',
      description: 'x',
      amountCents: 100,
      date: '2026-01-01',
      accountId: acc.body.id,
    });
    expect(tx.status).toBe(404);
  });
});

describe('site servido junto com a API', () => {
  it('rotas desconhecidas da API respondem 404 em JSON', async () => {
    const u = await registerUser(env.app);
    const res = await u.api.get('/nao-existe');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('not_found');
  });
});
