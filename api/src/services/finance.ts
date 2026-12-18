import { randomUUID } from 'node:crypto';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { DbOrTx } from '../db/client.js';
import { accounts, bills, cards, categories, invoices, transactions } from '../db/schema.js';
import { addMonths, todayIso, type IsoDate } from '../lib/dates.js';
import { badRequest, conflict, notFound } from '../lib/errors.js';
import { cycleForMonth, cycleForPurchase } from '../lib/invoice-cycle.js';
import { splitInstallments } from '../lib/money.js';

// ---------------------------------------------------------------------------
// Posse dos registros: toda leitura/escrita filtra por user_id.
// ---------------------------------------------------------------------------

export async function getAccount(db: DbOrTx, userId: string, id: string) {
  const [row] = await db.select().from(accounts).where(and(eq(accounts.id, id), eq(accounts.userId, userId)));
  if (!row) throw notFound('Conta');
  return row;
}

export async function getCard(db: DbOrTx, userId: string, id: string) {
  const [row] = await db.select().from(cards).where(and(eq(cards.id, id), eq(cards.userId, userId)));
  if (!row) throw notFound('Cartão');
  return row;
}

export async function getCategory(db: DbOrTx, userId: string, id: string) {
  const [row] = await db
    .select()
    .from(categories)
    .where(and(eq(categories.id, id), eq(categories.userId, userId)));
  if (!row) throw notFound('Categoria');
  return row;
}

export async function getInvoice(db: DbOrTx, userId: string, id: string) {
  const [row] = await db.select().from(invoices).where(and(eq(invoices.id, id), eq(invoices.userId, userId)));
  if (!row) throw notFound('Fatura');
  return row;
}

export async function getTransaction(db: DbOrTx, userId: string, id: string) {
  const [row] = await db
    .select()
    .from(transactions)
    .where(and(eq(transactions.id, id), eq(transactions.userId, userId)));
  if (!row) throw notFound('Lançamento');
  return row;
}

// ---------------------------------------------------------------------------
// Saldos e limites — sempre CALCULADOS a partir dos lançamentos, nunca guardados.
// Isso elimina a classe inteira de bugs de "saldo dessincronizado" da versão antiga.
// ---------------------------------------------------------------------------

/** Saldo de cada conta = saldo inicial + receitas pagas − despesas pagas − pagamentos de fatura. */
export async function accountBalances(db: DbOrTx, userId: string): Promise<Map<string, number>> {
  const rows = await db
    .select({
      id: accounts.id,
      initial: accounts.initialBalanceCents,
      delta: sql<string>`coalesce(sum(case
          when ${transactions.status} <> 'paid' then 0
          when ${transactions.kind} = 'income' then ${transactions.amountCents}
          else -${transactions.amountCents} end), 0)`,
    })
    .from(accounts)
    .leftJoin(transactions, eq(transactions.accountId, accounts.id))
    .where(eq(accounts.userId, userId))
    .groupBy(accounts.id, accounts.initialBalanceCents);
  return new Map(rows.map((r) => [r.id, Number(r.initial) + Number(r.delta)]));
}

export async function invoiceTotal(db: DbOrTx, invoiceId: string): Promise<number> {
  const [row] = await db
    .select({ total: sql<string>`coalesce(sum(${transactions.amountCents}), 0)` })
    .from(transactions)
    .where(and(eq(transactions.invoiceId, invoiceId), eq(transactions.kind, 'expense')));
  return Number(row?.total ?? 0);
}

/** Limite usado = soma das compras em faturas ainda não pagas (inclui parcelas futuras). */
export async function cardUsedLimit(db: DbOrTx, cardId: string): Promise<number> {
  const [row] = await db
    .select({ used: sql<string>`coalesce(sum(${transactions.amountCents}), 0)` })
    .from(transactions)
    .innerJoin(invoices, eq(invoices.id, transactions.invoiceId))
    .where(and(eq(transactions.cardId, cardId), eq(transactions.kind, 'expense'), isNull(invoices.paidAt)));
  return Number(row?.used ?? 0);
}

// ---------------------------------------------------------------------------
// Faturas
// ---------------------------------------------------------------------------

async function getOrCreateInvoice(
  db: DbOrTx,
  userId: string,
  card: typeof cards.$inferSelect,
  referenceMonth: IsoDate,
) {
  const cycle = cycleForMonth(referenceMonth, card.closingDay, card.dueDay);
  const [existing] = await db
    .select()
    .from(invoices)
    .where(and(eq(invoices.cardId, card.id), eq(invoices.referenceMonth, cycle.referenceMonth)));
  if (existing) return existing;
  const [created] = await db
    .insert(invoices)
    .values({ userId, cardId: card.id, ...cycle })
    .onConflictDoNothing()
    .returning();
  if (created) return created;
  const [raced] = await db
    .select()
    .from(invoices)
    .where(and(eq(invoices.cardId, card.id), eq(invoices.referenceMonth, cycle.referenceMonth)));
  return raced;
}

export async function payInvoice(
  db: DbOrTx,
  userId: string,
  invoiceId: string,
  input: { accountId: string; date: IsoDate },
) {
  const invoice = await getInvoice(db, userId, invoiceId);
  if (invoice.paidAt) throw conflict('Esta fatura já está paga.');
  const account = await getAccount(db, userId, input.accountId);
  const total = await invoiceTotal(db, invoice.id);
  if (total <= 0) throw badRequest('A fatura não tem compras para pagar.');
  const card = await getCard(db, userId, invoice.cardId);

  const [payment] = await db
    .insert(transactions)
    .values({
      userId,
      kind: 'invoice_payment',
      description: `Pagamento da fatura ${card.name}`,
      amountCents: total,
      date: input.date,
      status: 'paid',
      accountId: account.id,
      invoiceId: invoice.id,
    })
    .returning();
  const [updated] = await db.update(invoices).set({ paidAt: input.date }).where(eq(invoices.id, invoice.id)).returning();
  return { invoice: updated, payment };
}

// ---------------------------------------------------------------------------
// Lançamentos
// ---------------------------------------------------------------------------

export interface NewTransactionInput {
  kind: 'income' | 'expense';
  description: string;
  amountCents: number;
  date: IsoDate;
  categoryId?: string | null;
  accountId?: string | null;
  cardId?: string | null;
  installments?: number;
  status?: 'paid' | 'pending';
  notes?: string | null;
}

/**
 * Cria um lançamento, opcionalmente parcelado.
 * - Em conta: N lançamentos mensais; parcelas com data futura ficam "pendentes".
 * - No cartão: N compras, uma em cada fatura a partir da fatura da data da compra.
 * O valor informado é o TOTAL; as parcelas são divididas em centavos sem perder nenhum.
 */
export async function createTransaction(db: DbOrTx, userId: string, input: NewTransactionInput) {
  const count = input.installments ?? 1;
  if (!!input.accountId === !!input.cardId) throw badRequest('Informe uma conta OU um cartão.');
  if (input.categoryId) {
    const category = await getCategory(db, userId, input.categoryId);
    if (category.kind !== input.kind) throw badRequest('A categoria não é do mesmo tipo do lançamento.');
  }

  const amounts = splitInstallments(input.amountCents, count);
  const groupId = count > 1 ? randomUUID() : null;
  const label = (i: number) => (count > 1 ? `${input.description} (${i + 1}/${count})` : input.description);
  const today = todayIso();

  if (input.accountId) {
    await getAccount(db, userId, input.accountId);
    const rows = amounts.map((amountCents, i) => {
      const date = addMonths(input.date, i);
      const status: 'paid' | 'pending' = i > 0 && date > today ? 'pending' : (input.status ?? 'paid');
      return {
        userId,
        kind: input.kind,
        description: label(i),
        amountCents,
        date,
        status,
        categoryId: input.categoryId ?? null,
        accountId: input.accountId!,
        installmentGroupId: groupId,
        installmentNumber: i + 1,
        installmentTotal: count,
        notes: input.notes ?? null,
      };
    });
    return db.insert(transactions).values(rows).returning();
  }

  // Cartão de crédito
  if (input.kind !== 'expense') throw badRequest('No cartão só é possível lançar despesas.');
  const card = await getCard(db, userId, input.cardId!);
  if (card.archived) throw badRequest('Este cartão está arquivado.');
  const firstCycle = cycleForPurchase(input.date, card.closingDay, card.dueDay);

  const rows = [];
  for (let i = 0; i < count; i++) {
    const invoice = await getOrCreateInvoice(db, userId, card, addMonths(firstCycle.referenceMonth, i));
    if (invoice.paidAt) throw conflict('A fatura deste mês já foi paga. Lance a compra em outra data.');
    rows.push({
      userId,
      kind: 'expense' as const,
      description: label(i),
      amountCents: amounts[i],
      // Cada parcela conta como despesa no seu próprio mês (1ª na data da compra, depois mês a mês),
      // para o resumo mensal mostrar R$ 450 por mês num 10x de R$ 4.500, e não R$ 4.500 de uma vez.
      date: addMonths(input.date, i),
      status: 'paid' as const,
      categoryId: input.categoryId ?? null,
      cardId: card.id,
      invoiceId: invoice.id,
      installmentGroupId: groupId,
      installmentNumber: i + 1,
      installmentTotal: count,
      notes: input.notes ?? null,
    });
  }
  return db.insert(transactions).values(rows).returning();
}

/**
 * Exclui um lançamento (ou todas as parcelas dele).
 * - Saldos se corrigem sozinhos, porque são calculados.
 * - Compra em fatura já paga não pode ser excluída (desfaça o pagamento antes).
 * - Pagamento de fatura excluído reabre a fatura.
 * - Lançamento gerado por uma conta a pagar/receber devolve a conta para "pendente".
 */
export async function deleteTransaction(db: DbOrTx, userId: string, id: string, scope: 'one' | 'all' = 'one') {
  const tx = await getTransaction(db, userId, id);
  const targets =
    scope === 'all' && tx.installmentGroupId
      ? await db
          .select()
          .from(transactions)
          .where(and(eq(transactions.userId, userId), eq(transactions.installmentGroupId, tx.installmentGroupId)))
      : [tx];

  const invoiceIds = [...new Set(targets.filter((t) => t.kind === 'expense' && t.invoiceId).map((t) => t.invoiceId!))];
  if (invoiceIds.length) {
    const paid = await db
      .select({ id: invoices.id })
      .from(invoices)
      .where(and(inArray(invoices.id, invoiceIds), sql`${invoices.paidAt} is not null`));
    if (paid.length) throw conflict('Há parcelas em fatura já paga. Desfaça o pagamento da fatura antes.');
  }

  const ids = targets.map((t) => t.id);
  for (const t of targets) {
    if (t.kind === 'invoice_payment' && t.invoiceId) {
      await db.update(invoices).set({ paidAt: null }).where(eq(invoices.id, t.invoiceId));
    }
  }
  await db
    .update(bills)
    .set({ status: 'pending', transactionId: null })
    .where(and(eq(bills.userId, userId), inArray(bills.transactionId, ids)));
  await db.delete(transactions).where(and(eq(transactions.userId, userId), inArray(transactions.id, ids)));
  return { deleted: ids.length };
}

// ---------------------------------------------------------------------------
// Contas a pagar / receber
// ---------------------------------------------------------------------------

export async function payBill(
  db: DbOrTx,
  userId: string,
  billId: string,
  input: { accountId: string; date: IsoDate; amountCents?: number },
) {
  const [bill] = await db.select().from(bills).where(and(eq(bills.id, billId), eq(bills.userId, userId)));
  if (!bill) throw notFound('Conta a pagar/receber');
  if (bill.status !== 'pending') throw conflict('Esta conta não está pendente.');
  await getAccount(db, userId, input.accountId);

  const [created] = await createTransaction(db, userId, {
    kind: bill.kind === 'payable' ? 'expense' : 'income',
    description: bill.description,
    amountCents: input.amountCents ?? bill.amountCents,
    date: input.date,
    categoryId: bill.categoryId,
    accountId: input.accountId,
    status: 'paid',
    notes: bill.notes,
  });
  const [updated] = await db
    .update(bills)
    .set({ status: 'paid', transactionId: created.id })
    .where(eq(bills.id, bill.id))
    .returning();
  return { bill: updated, transaction: created };
}
