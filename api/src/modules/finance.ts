import { Router } from 'express';
import { and, asc, desc, eq, gte, isNull, lte, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { accounts, bills, cards, categories, invoices, transactions } from '../db/schema.js';
import { todayIso, monthStart, monthEnd } from '../lib/dates.js';
import { badRequest, notFound } from '../lib/errors.js';
import { cycleForPurchase } from '../lib/invoice-cycle.js';
import {
  parse,
  requireAuth,
  userIdOf,
  zCents,
  zColor,
  zIsoDate,
  zMonth,
  zName,
  zUuid,
  type AppContext,
} from '../http.js';
import {
  accountBalances,
  cardUsedLimit,
  createTransaction,
  deleteTransaction,
  getAccount,
  getCard,
  getCategory,
  getInvoice,
  getTransaction,
  invoiceTotal,
  payBill,
  payInvoice,
} from '../services/finance.js';

const idParam = z.object({ id: zUuid });
const zDay = z.number().int().min(1).max(31);
const zNotes = z.string().trim().max(1000).nullish();

export function financeRouter(ctx: AppContext) {
  const router = Router();
  const { db } = ctx;
  router.use(requireAuth(ctx));

  // ======================= CATEGORIAS =======================
  const categoryBody = z.object({
    name: zName,
    kind: z.enum(['income', 'expense']),
    color: zColor.optional(),
    icon: z.string().trim().max(40).optional(),
  });

  router.get('/categories', async (req, res) => {
    const kind = req.query.kind === 'income' || req.query.kind === 'expense' ? req.query.kind : undefined;
    const filters: SQL[] = [eq(categories.userId, userIdOf(req)), eq(categories.archived, false)];
    if (kind) filters.push(eq(categories.kind, kind));
    res.json(await db.select().from(categories).where(and(...filters)).orderBy(asc(categories.name)));
  });

  router.post('/categories', async (req, res) => {
    const input = parse(categoryBody, req.body);
    const [row] = await db.insert(categories).values({ ...input, userId: userIdOf(req) }).returning();
    res.status(201).json(row);
  });

  router.patch('/categories/:id', async (req, res) => {
    const { id } = parse(idParam, req.params);
    const input = parse(categoryBody.omit({ kind: true }).partial(), req.body);
    await getCategory(db, userIdOf(req), id);
    const [row] = await db.update(categories).set(input).where(eq(categories.id, id)).returning();
    res.json(row);
  });

  router.delete('/categories/:id', async (req, res) => {
    const { id } = parse(idParam, req.params);
    await getCategory(db, userIdOf(req), id);
    // Arquiva em vez de apagar: os lançamentos antigos continuam com a categoria.
    await db.update(categories).set({ archived: true }).where(eq(categories.id, id));
    res.status(204).end();
  });

  // ======================= CONTAS =======================
  const accountBody = z.object({
    name: zName,
    type: z.enum(['checking', 'savings', 'wallet', 'investment']),
    initialBalanceCents: z.number().int().default(0),
    color: zColor.optional(),
  });

  router.get('/accounts', async (req, res) => {
    const userId = userIdOf(req);
    const rows = await db
      .select()
      .from(accounts)
      .where(and(eq(accounts.userId, userId), eq(accounts.archived, false)))
      .orderBy(asc(accounts.name));
    const balances = await accountBalances(db, userId);
    res.json(rows.map((a) => ({ ...a, balanceCents: balances.get(a.id) ?? a.initialBalanceCents })));
  });

  router.post('/accounts', async (req, res) => {
    const input = parse(accountBody, req.body);
    const [row] = await db.insert(accounts).values({ ...input, userId: userIdOf(req) }).returning();
    res.status(201).json({ ...row, balanceCents: row.initialBalanceCents });
  });

  router.patch('/accounts/:id', async (req, res) => {
    const { id } = parse(idParam, req.params);
    const input = parse(accountBody.partial(), req.body);
    await getAccount(db, userIdOf(req), id);
    const [row] = await db.update(accounts).set(input).where(eq(accounts.id, id)).returning();
    res.json(row);
  });

  router.delete('/accounts/:id', async (req, res) => {
    const { id } = parse(idParam, req.params);
    await getAccount(db, userIdOf(req), id);
    await db.update(accounts).set({ archived: true }).where(eq(accounts.id, id));
    res.status(204).end();
  });

  // ======================= CARTÕES E FATURAS =======================
  const cardBody = z.object({
    name: zName,
    brand: z.string().trim().max(40).nullish(),
    limitCents: z.number().int().min(0),
    closingDay: zDay,
    dueDay: zDay,
    color: zColor.optional(),
  });

  async function cardView(card: typeof cards.$inferSelect) {
    const used = await cardUsedLimit(db, card.id);
    const current = cycleForPurchase(todayIso(), card.closingDay, card.dueDay);
    const [invoice] = await db
      .select()
      .from(invoices)
      .where(and(eq(invoices.cardId, card.id), eq(invoices.referenceMonth, current.referenceMonth)));
    // Faturas já fechadas e ainda não pagas: é o que a pessoa precisa pagar agora.
    const toPay = await db
      .select()
      .from(invoices)
      .where(and(eq(invoices.cardId, card.id), isNull(invoices.paidAt), lte(invoices.closingDate, todayIso())))
      .orderBy(asc(invoices.dueDate));
    const closedUnpaid = [];
    for (const inv of toPay) {
      const totalCents = await invoiceTotal(db, inv.id);
      if (totalCents > 0) closedUnpaid.push({ ...inv, totalCents });
    }
    return {
      ...card,
      usedCents: used,
      availableCents: card.limitCents - used,
      closedUnpaidInvoices: closedUnpaid,
      currentInvoice: {
        id: invoice?.id ?? null,
        ...current,
        totalCents: invoice ? await invoiceTotal(db, invoice.id) : 0,
        paidAt: invoice?.paidAt ?? null,
      },
    };
  }

  router.get('/cards', async (req, res) => {
    const rows = await db
      .select()
      .from(cards)
      .where(and(eq(cards.userId, userIdOf(req)), eq(cards.archived, false)))
      .orderBy(asc(cards.name));
    res.json(await Promise.all(rows.map(cardView)));
  });

  router.post('/cards', async (req, res) => {
    const input = parse(cardBody, req.body);
    const [row] = await db.insert(cards).values({ ...input, userId: userIdOf(req) }).returning();
    res.status(201).json(await cardView(row));
  });

  router.patch('/cards/:id', async (req, res) => {
    const { id } = parse(idParam, req.params);
    // Dia de fechamento/vencimento não muda depois de criado: mudaria faturas já existentes.
    const input = parse(cardBody.pick({ name: true, brand: true, limitCents: true, color: true }).partial(), req.body);
    await getCard(db, userIdOf(req), id);
    const [row] = await db.update(cards).set(input).where(eq(cards.id, id)).returning();
    res.json(await cardView(row));
  });

  router.delete('/cards/:id', async (req, res) => {
    const { id } = parse(idParam, req.params);
    await getCard(db, userIdOf(req), id);
    await db.update(cards).set({ archived: true }).where(eq(cards.id, id));
    res.status(204).end();
  });

  router.get('/cards/:id/invoices', async (req, res) => {
    const { id } = parse(idParam, req.params);
    await getCard(db, userIdOf(req), id);
    const rows = await db
      .select({
        invoice: invoices,
        totalCents: sql<string>`coalesce(sum(case when ${transactions.kind} = 'expense' then ${transactions.amountCents} else 0 end), 0)`,
      })
      .from(invoices)
      .leftJoin(transactions, eq(transactions.invoiceId, invoices.id))
      .where(eq(invoices.cardId, id))
      .groupBy(invoices.id)
      .orderBy(desc(invoices.referenceMonth));
    res.json(rows.map((r) => ({ ...r.invoice, totalCents: Number(r.totalCents) })));
  });

  router.get('/invoices/:id', async (req, res) => {
    const { id } = parse(idParam, req.params);
    const userId = userIdOf(req);
    const invoice = await getInvoice(db, userId, id);
    const items = await db
      .select()
      .from(transactions)
      .where(and(eq(transactions.invoiceId, id), eq(transactions.kind, 'expense')))
      .orderBy(asc(transactions.date));
    res.json({ ...invoice, totalCents: await invoiceTotal(db, id), items });
  });

  router.post('/invoices/:id/pay', async (req, res) => {
    const { id } = parse(idParam, req.params);
    const input = parse(z.object({ accountId: zUuid, date: zIsoDate.default(todayIso) }), req.body);
    const result = await db.transaction((tx) => payInvoice(tx, userIdOf(req), id, input));
    res.json(result);
  });

  // ======================= LANÇAMENTOS =======================
  const transactionBody = z
    .object({
      kind: z.enum(['income', 'expense']),
      description: zName,
      amountCents: zCents,
      date: zIsoDate,
      categoryId: zUuid.nullish(),
      accountId: zUuid.nullish(),
      cardId: zUuid.nullish(),
      installments: z.number().int().min(1).max(48).default(1),
      status: z.enum(['paid', 'pending']).default('paid'),
      notes: zNotes,
    })
    .refine((v) => !!v.accountId !== !!v.cardId, { message: 'Informe uma conta OU um cartão', path: ['accountId'] });

  router.get('/transactions', async (req, res) => {
    const userId = userIdOf(req);
    const q = parse(
      z.object({
        month: zMonth.optional(),
        kind: z.enum(['income', 'expense', 'invoice_payment']).optional(),
        accountId: zUuid.optional(),
        cardId: zUuid.optional(),
        categoryId: zUuid.optional(),
        status: z.enum(['paid', 'pending']).optional(),
      }),
      req.query,
    );
    const filters: SQL[] = [eq(transactions.userId, userId)];
    if (q.month) {
      filters.push(gte(transactions.date, monthStart(`${q.month}-01`)));
      filters.push(lte(transactions.date, monthEnd(`${q.month}-01`)));
    }
    if (q.kind) filters.push(eq(transactions.kind, q.kind));
    if (q.accountId) filters.push(eq(transactions.accountId, q.accountId));
    if (q.cardId) filters.push(eq(transactions.cardId, q.cardId));
    if (q.categoryId) filters.push(eq(transactions.categoryId, q.categoryId));
    if (q.status) filters.push(eq(transactions.status, q.status));

    const rows = await db
      .select({
        t: transactions,
        categoryName: categories.name,
        categoryColor: categories.color,
        accountName: accounts.name,
        cardName: cards.name,
      })
      .from(transactions)
      .leftJoin(categories, eq(categories.id, transactions.categoryId))
      .leftJoin(accounts, eq(accounts.id, transactions.accountId))
      .leftJoin(cards, eq(cards.id, transactions.cardId))
      .where(and(...filters))
      .orderBy(desc(transactions.date), desc(transactions.createdAt))
      .limit(500);
    res.json(
      rows.map((r) => ({
        ...r.t,
        categoryName: r.categoryName,
        categoryColor: r.categoryColor,
        accountName: r.accountName,
        cardName: r.cardName,
      })),
    );
  });

  router.post('/transactions', async (req, res) => {
    const input = parse(transactionBody, req.body);
    const rows = await db.transaction((tx) => createTransaction(tx, userIdOf(req), input));
    res.status(201).json(rows);
  });

  router.patch('/transactions/:id', async (req, res) => {
    const { id } = parse(idParam, req.params);
    const userId = userIdOf(req);
    const input = parse(
      z.object({
        description: zName.optional(),
        categoryId: zUuid.nullish(),
        notes: zNotes,
        status: z.enum(['paid', 'pending']).optional(),
        amountCents: zCents.optional(),
        date: zIsoDate.optional(),
      }),
      req.body,
    );
    const current = await getTransaction(db, userId, id);
    if (current.kind === 'invoice_payment') throw badRequest('Pagamento de fatura não pode ser editado; exclua e pague de novo.');
    if (current.cardId && (input.status || input.amountCents || input.date)) {
      throw badRequest('Para mudar valor ou data de uma compra no cartão, exclua e lance de novo.');
    }
    if (input.categoryId) {
      const category = await getCategory(db, userId, input.categoryId);
      if (category.kind !== current.kind) throw badRequest('A categoria não é do mesmo tipo do lançamento.');
    }
    const [row] = await db.update(transactions).set(input).where(eq(transactions.id, id)).returning();
    res.json(row);
  });

  router.delete('/transactions/:id', async (req, res) => {
    const { id } = parse(idParam, req.params);
    const scope = req.query.scope === 'all' ? 'all' : 'one';
    const result = await db.transaction((tx) => deleteTransaction(tx, userIdOf(req), id, scope));
    res.json(result);
  });

  // ======================= CONTAS A PAGAR / RECEBER =======================
  const billBody = z.object({
    kind: z.enum(['payable', 'receivable']),
    description: zName,
    amountCents: zCents,
    dueDate: zIsoDate,
    categoryId: zUuid.nullish(),
    notes: zNotes,
  });

  router.get('/bills', async (req, res) => {
    const q = parse(
      z.object({
        status: z.enum(['pending', 'paid', 'canceled']).optional(),
        kind: z.enum(['payable', 'receivable']).optional(),
      }),
      req.query,
    );
    const filters: SQL[] = [eq(bills.userId, userIdOf(req))];
    if (q.status) filters.push(eq(bills.status, q.status));
    if (q.kind) filters.push(eq(bills.kind, q.kind));
    const today = todayIso();
    const rows = await db.select().from(bills).where(and(...filters)).orderBy(asc(bills.dueDate)).limit(500);
    res.json(rows.map((b) => ({ ...b, overdue: b.status === 'pending' && b.dueDate < today })));
  });

  router.post('/bills', async (req, res) => {
    const input = parse(billBody, req.body);
    const userId = userIdOf(req);
    if (input.categoryId) {
      const category = await getCategory(db, userId, input.categoryId);
      const expected = input.kind === 'payable' ? 'expense' : 'income';
      if (category.kind !== expected) throw badRequest('A categoria não combina com o tipo da conta.');
    }
    const [row] = await db.insert(bills).values({ ...input, userId }).returning();
    res.status(201).json(row);
  });

  router.patch('/bills/:id', async (req, res) => {
    const { id } = parse(idParam, req.params);
    const input = parse(billBody.omit({ kind: true }).partial(), req.body);
    const [row] = await db
      .update(bills)
      .set(input)
      .where(and(eq(bills.id, id), eq(bills.userId, userIdOf(req)), eq(bills.status, 'pending')))
      .returning();
    if (!row) throw notFound('Conta pendente');
    res.json(row);
  });

  router.post('/bills/:id/pay', async (req, res) => {
    const { id } = parse(idParam, req.params);
    const input = parse(
      z.object({ accountId: zUuid, date: zIsoDate.default(todayIso), amountCents: zCents.optional() }),
      req.body,
    );
    const result = await db.transaction((tx) => payBill(tx, userIdOf(req), id, input));
    res.json(result);
  });

  router.post('/bills/:id/cancel', async (req, res) => {
    const { id } = parse(idParam, req.params);
    const [row] = await db
      .update(bills)
      .set({ status: 'canceled' })
      .where(and(eq(bills.id, id), eq(bills.userId, userIdOf(req)), eq(bills.status, 'pending')))
      .returning();
    if (!row) throw notFound('Conta pendente');
    res.json(row);
  });

  router.delete('/bills/:id', async (req, res) => {
    const { id } = parse(idParam, req.params);
    // O lançamento gerado pelo pagamento (se houver) é mantido: ele é histórico real.
    const owned = and(eq(bills.id, id), eq(bills.userId, userIdOf(req)));
    const [existing] = await db.select({ id: bills.id }).from(bills).where(owned);
    if (!existing) throw notFound('Conta a pagar/receber');
    await db.delete(bills).where(owned);
    res.status(204).end();
  });

  return router;
}
