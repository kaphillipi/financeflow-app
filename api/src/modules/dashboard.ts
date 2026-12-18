import { Router } from 'express';
import { and, asc, desc, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import { z } from 'zod';
import { accounts, bills, cards, categories, transactions } from '../db/schema.js';
import { addDays, addMonths, monthEnd, monthStart, todayIso } from '../lib/dates.js';
import { parse, requireAuth, userIdOf, zMonth, type AppContext } from '../http.js';
import { accountBalances } from '../services/finance.js';

export function dashboardRouter(ctx: AppContext) {
  const router = Router();
  const { db } = ctx;
  router.use(requireAuth(ctx));

  /**
   * Resumo do mês.
   * - "realizado" = lançamentos pagos; "previsto" = realizado + pendentes.
   * - Compras no cartão contam como despesa na data da compra (visão de consumo).
   * - Pagamento de fatura NÃO conta como despesa (evita contar a mesma compra duas vezes).
   */
  router.get('/', async (req, res) => {
    const userId = userIdOf(req);
    const today = todayIso();
    const { month } = parse(z.object({ month: zMonth.optional() }), req.query);
    const ref = month ? `${month}-01` : monthStart(today);
    const from = monthStart(ref);
    const to = monthEnd(ref);

    const inMonth = and(
      eq(transactions.userId, userId),
      gte(transactions.date, from),
      lte(transactions.date, to),
      inArray(transactions.kind, ['income', 'expense']),
    );

    const [totals] = await db
      .select({
        incomePaid: sql<string>`coalesce(sum(case when ${transactions.kind}='income' and ${transactions.status}='paid' then ${transactions.amountCents} end),0)`,
        expensePaid: sql<string>`coalesce(sum(case when ${transactions.kind}='expense' and ${transactions.status}='paid' then ${transactions.amountCents} end),0)`,
        incomeAll: sql<string>`coalesce(sum(case when ${transactions.kind}='income' then ${transactions.amountCents} end),0)`,
        expenseAll: sql<string>`coalesce(sum(case when ${transactions.kind}='expense' then ${transactions.amountCents} end),0)`,
      })
      .from(transactions)
      .where(inMonth);

    const byCategory = await db
      .select({
        categoryId: transactions.categoryId,
        name: sql<string>`coalesce(${categories.name}, 'Sem categoria')`,
        color: sql<string>`coalesce(${categories.color}, '#94a3b8')`,
        totalCents: sql<string>`sum(${transactions.amountCents})`,
      })
      .from(transactions)
      .leftJoin(categories, eq(categories.id, transactions.categoryId))
      .where(and(inMonth, eq(transactions.kind, 'expense')))
      .groupBy(transactions.categoryId, categories.name, categories.color)
      .orderBy(desc(sql`sum(${transactions.amountCents})`));

    const seriesFrom = addMonths(from, -5);
    const seriesRows = await db
      .select({
        month: sql<string>`to_char(${transactions.date}, 'YYYY-MM')`,
        incomeCents: sql<string>`coalesce(sum(case when ${transactions.kind}='income' then ${transactions.amountCents} end),0)`,
        expenseCents: sql<string>`coalesce(sum(case when ${transactions.kind}='expense' then ${transactions.amountCents} end),0)`,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.userId, userId),
          gte(transactions.date, seriesFrom),
          lte(transactions.date, to),
          inArray(transactions.kind, ['income', 'expense']),
        ),
      )
      .groupBy(sql`to_char(${transactions.date}, 'YYYY-MM')`);
    const seriesMap = new Map(seriesRows.map((r) => [r.month, r]));
    const series = Array.from({ length: 6 }, (_, i) => {
      const m = addMonths(seriesFrom, i).slice(0, 7);
      const r = seriesMap.get(m);
      return { month: m, incomeCents: Number(r?.incomeCents ?? 0), expenseCents: Number(r?.expenseCents ?? 0) };
    });

    const recent = await db
      .select({
        id: transactions.id,
        kind: transactions.kind,
        description: transactions.description,
        amountCents: transactions.amountCents,
        date: transactions.date,
        status: transactions.status,
        categoryName: categories.name,
        categoryColor: categories.color,
        accountName: accounts.name,
        cardName: cards.name,
      })
      .from(transactions)
      .leftJoin(categories, eq(categories.id, transactions.categoryId))
      .leftJoin(accounts, eq(accounts.id, transactions.accountId))
      .leftJoin(cards, eq(cards.id, transactions.cardId))
      .where(eq(transactions.userId, userId))
      .orderBy(desc(transactions.date), desc(transactions.createdAt))
      .limit(8);

    const pendingBills = await db
      .select()
      .from(bills)
      .where(and(eq(bills.userId, userId), eq(bills.status, 'pending'), lte(bills.dueDate, addDays(today, 7))))
      .orderBy(asc(bills.dueDate));

    const balances = await accountBalances(db, userId);
    const activeAccounts = await db
      .select({ id: accounts.id })
      .from(accounts)
      .where(and(eq(accounts.userId, userId), eq(accounts.archived, false)));
    const totalBalanceCents = activeAccounts.reduce((sum, a) => sum + (balances.get(a.id) ?? 0), 0);

    const incomePaid = Number(totals.incomePaid);
    const expensePaid = Number(totals.expensePaid);
    res.json({
      month: ref.slice(0, 7),
      totalBalanceCents,
      realized: { incomeCents: incomePaid, expenseCents: expensePaid, resultCents: incomePaid - expensePaid },
      forecast: {
        incomeCents: Number(totals.incomeAll),
        expenseCents: Number(totals.expenseAll),
        resultCents: Number(totals.incomeAll) - Number(totals.expenseAll),
      },
      expensesByCategory: byCategory.map((c) => ({ ...c, totalCents: Number(c.totalCents) })),
      series,
      recentTransactions: recent,
      bills: {
        overdue: pendingBills.filter((b) => b.dueDate < today),
        upcoming: pendingBills.filter((b) => b.dueDate >= today),
      },
    });
  });

  return router;
}
