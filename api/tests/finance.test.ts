import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { registerUser, setupTestEnv, type TestEnv } from './helpers.js';

let env: TestEnv;
beforeAll(async () => {
  env = await setupTestEnv();
});
afterAll(async () => {
  await env.handle.close();
});

type Api = Awaited<ReturnType<typeof registerUser>>['api'];

async function balanceOf(api: Api, accountId: string): Promise<number> {
  const res = await api.get('/accounts');
  return res.body.find((a: { id: string }) => a.id === accountId).balanceCents;
}

async function setup() {
  const u = await registerUser(env.app);
  const acc = (await u.api.post('/accounts', { name: 'Corrente', type: 'checking', initialBalanceCents: 100000 })).body;
  const card = (
    await u.api.post('/cards', { name: 'Visa', brand: 'Visa', limitCents: 500000, closingDay: 10, dueDay: 20 })
  ).body;
  const cats = (await u.api.get('/categories')).body as { id: string; kind: string; name: string }[];
  const expenseCat = cats.find((c) => c.name === 'Alimentação')!;
  const incomeCat = cats.find((c) => c.name === 'Salário')!;
  return { ...u, acc, card, expenseCat, incomeCat };
}

describe('saldo de conta', () => {
  it('é calculado: inicial + receitas − despesas, ignorando pendentes', async () => {
    const s = await setup();
    await s.api.post('/transactions', { kind: 'income', description: 'Salário', amountCents: 500000, date: '2026-01-05', accountId: s.acc.id, categoryId: s.incomeCat.id });
    await s.api.post('/transactions', { kind: 'expense', description: 'Mercado', amountCents: 25050, date: '2026-01-06', accountId: s.acc.id, categoryId: s.expenseCat.id });
    await s.api.post('/transactions', { kind: 'expense', description: 'Aluguel', amountCents: 150000, date: '2026-01-07', accountId: s.acc.id, status: 'pending' });
    expect(await balanceOf(s.api, s.acc.id)).toBe(100000 + 500000 - 25050);
  });

  it('excluir um lançamento devolve o valor ao saldo (bug da versão antiga)', async () => {
    const s = await setup();
    const created = await s.api.post('/transactions', { kind: 'expense', description: 'Farmácia', amountCents: 3000, date: '2026-01-06', accountId: s.acc.id });
    expect(await balanceOf(s.api, s.acc.id)).toBe(97000);
    await s.api.delete(`/transactions/${created.body[0].id}`);
    expect(await balanceOf(s.api, s.acc.id)).toBe(100000);
  });

  it('marcar como pago passa a afetar o saldo', async () => {
    const s = await setup();
    const created = await s.api.post('/transactions', { kind: 'expense', description: 'Luz', amountCents: 20000, date: '2026-01-06', accountId: s.acc.id, status: 'pending' });
    expect(await balanceOf(s.api, s.acc.id)).toBe(100000);
    await s.api.patch(`/transactions/${created.body[0].id}`, { status: 'paid' });
    expect(await balanceOf(s.api, s.acc.id)).toBe(80000);
  });

  it('rejeita valor não inteiro e categoria do tipo errado', async () => {
    const s = await setup();
    const decimal = await s.api.post('/transactions', { kind: 'expense', description: 'x', amountCents: 10.5, date: '2026-01-06', accountId: s.acc.id });
    expect(decimal.status).toBe(400);
    const wrongCat = await s.api.post('/transactions', { kind: 'expense', description: 'x', amountCents: 100, date: '2026-01-06', accountId: s.acc.id, categoryId: s.incomeCat.id });
    expect(wrongCat.status).toBe(400);
  });
});

describe('parcelamento em conta', () => {
  it('divide o total sem perder centavos e desconta só as parcelas pagas (bug da versão antiga)', async () => {
    const s = await setup();
    const res = await s.api.post('/transactions', {
      kind: 'expense',
      description: 'Curso',
      amountCents: 100000,
      date: '2026-01-15',
      accountId: s.acc.id,
      installments: 3,
      status: 'paid',
    });
    expect(res.status).toBe(201);
    expect(res.body.map((t: { amountCents: number }) => t.amountCents)).toEqual([33334, 33333, 33333]);
    expect(res.body.map((t: { date: string }) => t.date)).toEqual(['2026-01-15', '2026-02-15', '2026-03-15']);
    expect(res.body[2].description).toBe('Curso (3/3)');
  });

  it('excluir com scope=all remove todas as parcelas', async () => {
    const s = await setup();
    const res = await s.api.post('/transactions', { kind: 'expense', description: 'TV', amountCents: 30000, date: '2026-01-15', accountId: s.acc.id, installments: 3 });
    const del = await s.api.delete(`/transactions/${res.body[1].id}?scope=all`);
    expect(del.body.deleted).toBe(3);
    expect(await balanceOf(s.api, s.acc.id)).toBe(100000);
  });
});

describe('cartão de crédito e faturas', () => {
  it('compra parcelada vai para faturas consecutivas e consome o limite total', async () => {
    const s = await setup();
    const res = await s.api.post('/transactions', {
      kind: 'expense',
      description: 'Notebook',
      amountCents: 300000,
      date: '2026-01-12', // depois do fechamento (dia 10): primeira parcela na fatura de fevereiro
      cardId: s.card.id,
      installments: 3,
    });
    expect(res.status).toBe(201);
    const invoices = (await s.api.get(`/cards/${s.card.id}/invoices`)).body as { referenceMonth: string; totalCents: number; dueDate: string }[];
    const months = invoices.map((i) => i.referenceMonth).sort();
    expect(months).toEqual(['2026-02-01', '2026-03-01', '2026-04-01']);
    expect(invoices.every((i) => i.totalCents === 100000)).toBe(true);

    // Cada parcela conta como despesa no próprio mês
    expect(res.body.map((t: { date: string }) => t.date)).toEqual(['2026-01-12', '2026-02-12', '2026-03-12']);
    const jan = (await s.api.get('/dashboard?month=2026-01')).body;
    expect(jan.realized.expenseCents).toBe(100000);

    const card = (await s.api.get('/cards')).body[0];
    expect(card.usedCents).toBe(300000);
    expect(card.availableCents).toBe(200000);
    // Compra no cartão não mexe no saldo da conta
    expect(await balanceOf(s.api, s.acc.id)).toBe(100000);
  });

  it('pagar a fatura debita a conta, libera o limite e não conta como despesa duplicada', async () => {
    const s = await setup();
    await s.api.post('/transactions', { kind: 'expense', description: 'Restaurante', amountCents: 12000, date: '2026-01-05', cardId: s.card.id, categoryId: s.expenseCat.id });
    const inv = (await s.api.get(`/cards/${s.card.id}/invoices`)).body[0];
    expect(inv.referenceMonth).toBe('2026-01-01');

    const pay = await s.api.post(`/invoices/${inv.id}/pay`, { accountId: s.acc.id, date: '2026-01-20' });
    expect(pay.status).toBe(200);
    expect(await balanceOf(s.api, s.acc.id)).toBe(100000 - 12000);
    expect((await s.api.get('/cards')).body[0].availableCents).toBe(500000);

    const dash = (await s.api.get('/dashboard?month=2026-01')).body;
    expect(dash.realized.expenseCents).toBe(12000); // só a compra, não o pagamento

    // Pagar de novo é bloqueado
    expect((await s.api.post(`/invoices/${inv.id}/pay`, { accountId: s.acc.id })).status).toBe(409);
  });

  it('não deixa excluir compra de fatura paga; excluir o pagamento reabre a fatura', async () => {
    const s = await setup();
    const buy = await s.api.post('/transactions', { kind: 'expense', description: 'Livro', amountCents: 5000, date: '2026-01-05', cardId: s.card.id });
    const inv = (await s.api.get(`/cards/${s.card.id}/invoices`)).body[0];
    const pay = await s.api.post(`/invoices/${inv.id}/pay`, { accountId: s.acc.id, date: '2026-01-20' });

    expect((await s.api.delete(`/transactions/${buy.body[0].id}`)).status).toBe(409);

    await s.api.delete(`/transactions/${pay.body.payment.id}`);
    expect(await balanceOf(s.api, s.acc.id)).toBe(100000);
    const reopened = (await s.api.get(`/invoices/${inv.id}`)).body;
    expect(reopened.paidAt).toBeNull();
    expect((await s.api.delete(`/transactions/${buy.body[0].id}`)).status).toBe(200);
  });

  it('não aceita receita no cartão', async () => {
    const s = await setup();
    const res = await s.api.post('/transactions', { kind: 'income', description: 'x', amountCents: 100, date: '2026-01-05', cardId: s.card.id });
    expect(res.status).toBe(400);
  });
});

describe('contas a pagar e receber', () => {
  it('pagar gera o lançamento; excluir o lançamento volta a conta para pendente', async () => {
    const s = await setup();
    const bill = await s.api.post('/bills', { kind: 'payable', description: 'Internet', amountCents: 9990, dueDate: '2026-01-15' });
    expect(bill.status).toBe(201);

    const paid = await s.api.post(`/bills/${bill.body.id}/pay`, { accountId: s.acc.id, date: '2026-01-14' });
    expect(paid.status).toBe(200);
    expect(paid.body.bill.status).toBe('paid');
    expect(await balanceOf(s.api, s.acc.id)).toBe(100000 - 9990);
    expect((await s.api.post(`/bills/${bill.body.id}/pay`, { accountId: s.acc.id })).status).toBe(409);

    await s.api.delete(`/transactions/${paid.body.transaction.id}`);
    const bills = (await s.api.get('/bills')).body;
    expect(bills[0].status).toBe('pending');
    expect(await balanceOf(s.api, s.acc.id)).toBe(100000);
  });

  it('conta a receber entra como receita e vencida é marcada', async () => {
    const s = await setup();
    const bill = await s.api.post('/bills', { kind: 'receivable', description: 'Cliente X', amountCents: 50000, dueDate: '2020-01-01' });
    const list = (await s.api.get('/bills?status=pending')).body;
    expect(list[0].overdue).toBe(true);
    await s.api.post(`/bills/${bill.body.id}/pay`, { accountId: s.acc.id, date: '2026-01-02' });
    expect(await balanceOf(s.api, s.acc.id)).toBe(150000);
  });
});

describe('dashboard', () => {
  it('resume o mês, separa realizado de previsto e agrupa por categoria', async () => {
    const s = await setup();
    await s.api.post('/transactions', { kind: 'income', description: 'Salário', amountCents: 800000, date: '2026-01-05', accountId: s.acc.id, categoryId: s.incomeCat.id });
    await s.api.post('/transactions', { kind: 'expense', description: 'Mercado', amountCents: 40000, date: '2026-01-06', accountId: s.acc.id, categoryId: s.expenseCat.id });
    await s.api.post('/transactions', { kind: 'expense', description: 'Padaria', amountCents: 10000, date: '2026-01-07', cardId: s.card.id, categoryId: s.expenseCat.id });
    await s.api.post('/transactions', { kind: 'expense', description: 'Condomínio', amountCents: 70000, date: '2026-01-10', accountId: s.acc.id, status: 'pending' });

    const d = (await s.api.get('/dashboard?month=2026-01')).body;
    expect(d.realized).toEqual({ incomeCents: 800000, expenseCents: 50000, resultCents: 750000 });
    expect(d.forecast.expenseCents).toBe(120000);
    expect(d.totalBalanceCents).toBe(100000 + 800000 - 40000);
    const food = d.expensesByCategory.find((c: { name: string }) => c.name === 'Alimentação');
    expect(food.totalCents).toBe(50000);
    expect(d.series).toHaveLength(6);
    expect(d.series.at(-1)).toEqual({ month: '2026-01', incomeCents: 800000, expenseCents: 120000 });
    expect(d.recentTransactions.length).toBe(4);
  });
});
