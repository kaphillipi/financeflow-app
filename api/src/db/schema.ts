import { randomUUID } from 'node:crypto';
import {
  pgTable,
  text,
  uuid,
  bigint,
  integer,
  date,
  timestamp,
  boolean,
  index,
  uniqueIndex,
  check,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

/**
 * Convenções:
 * - Todo valor monetário é inteiro em CENTAVOS (sufixo _cents). Nunca float.
 * - Todo registro de dados pertence a um usuário (user_id) e é apagado em cascata
 *   quando o usuário exclui a conta (LGPD).
 * - Datas de negócio são `date` (YYYY-MM-DD); carimbos de tempo são `timestamptz`.
 */

const id = () => uuid('id').primaryKey().$defaultFn(() => randomUUID());
const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const cents = (name: string) => bigint(name, { mode: 'number' });
const ownerId = () =>
  uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' });

export const users = pgTable(
  'users',
  {
    id: id(),
    name: text('name').notNull(),
    email: text('email').notNull(),
    passwordHash: text('password_hash').notNull(),
    plan: text('plan', { enum: ['free', 'pro'] }).notNull().default('free'),
    acceptedTermsAt: timestamp('accepted_terms_at', { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('users_email_unique').on(t.email)],
);

export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    id: id(),
    userId: ownerId(),
    tokenHash: text('token_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('refresh_tokens_hash_unique').on(t.tokenHash)],
);

export const passwordResets = pgTable(
  'password_resets',
  {
    id: id(),
    userId: ownerId(),
    tokenHash: text('token_hash').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('password_resets_hash_unique').on(t.tokenHash)],
);

export const categories = pgTable(
  'categories',
  {
    id: id(),
    userId: ownerId(),
    name: text('name').notNull(),
    kind: text('kind', { enum: ['income', 'expense'] }).notNull(),
    color: text('color').notNull().default('#64748b'),
    icon: text('icon').notNull().default('tag'),
    archived: boolean('archived').notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index('categories_user_idx').on(t.userId)],
);

export const accounts = pgTable(
  'accounts',
  {
    id: id(),
    userId: ownerId(),
    name: text('name').notNull(),
    type: text('type', { enum: ['checking', 'savings', 'wallet', 'investment'] }).notNull(),
    initialBalanceCents: cents('initial_balance_cents').notNull().default(0),
    color: text('color').notNull().default('#6366f1'),
    archived: boolean('archived').notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index('accounts_user_idx').on(t.userId)],
);

export const cards = pgTable(
  'cards',
  {
    id: id(),
    userId: ownerId(),
    name: text('name').notNull(),
    brand: text('brand'),
    limitCents: cents('limit_cents').notNull(),
    closingDay: integer('closing_day').notNull(),
    dueDay: integer('due_day').notNull(),
    color: text('color').notNull().default('#1e293b'),
    archived: boolean('archived').notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    index('cards_user_idx').on(t.userId),
    check('cards_closing_day_range', sql`${t.closingDay} between 1 and 31`),
    check('cards_due_day_range', sql`${t.dueDay} between 1 and 31`),
    check('cards_limit_positive', sql`${t.limitCents} >= 0`),
  ],
);

/** Fatura do cartão: uma por cartão e mês de referência. */
export const invoices = pgTable(
  'invoices',
  {
    id: id(),
    userId: ownerId(),
    cardId: uuid('card_id')
      .notNull()
      .references(() => cards.id, { onDelete: 'cascade' }),
    /** Primeiro dia do mês de referência (YYYY-MM-01). */
    referenceMonth: date('reference_month', { mode: 'string' }).notNull(),
    closingDate: date('closing_date', { mode: 'string' }).notNull(),
    dueDate: date('due_date', { mode: 'string' }).notNull(),
    paidAt: date('paid_at', { mode: 'string' }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('invoices_card_month_unique').on(t.cardId, t.referenceMonth)],
);

/**
 * Lançamentos.
 * - income/expense: entram nos relatórios.
 * - invoice_payment: pagamento de fatura; mexe no saldo da conta, mas NÃO é despesa
 *   (a despesa já foi contada na compra no cartão).
 * Um lançamento está numa conta (account_id) OU num cartão (card_id + invoice_id).
 */
export const transactions = pgTable(
  'transactions',
  {
    id: id(),
    userId: ownerId(),
    kind: text('kind', { enum: ['income', 'expense', 'invoice_payment'] }).notNull(),
    description: text('description').notNull(),
    amountCents: cents('amount_cents').notNull(),
    date: date('date', { mode: 'string' }).notNull(),
    status: text('status', { enum: ['paid', 'pending'] }).notNull().default('paid'),
    categoryId: uuid('category_id').references(() => categories.id, { onDelete: 'set null' }),
    accountId: uuid('account_id').references(() => accounts.id, { onDelete: 'cascade' }),
    cardId: uuid('card_id').references(() => cards.id, { onDelete: 'cascade' }),
    invoiceId: uuid('invoice_id').references(() => invoices.id, { onDelete: 'cascade' }),
    installmentGroupId: uuid('installment_group_id'),
    installmentNumber: integer('installment_number').notNull().default(1),
    installmentTotal: integer('installment_total').notNull().default(1),
    notes: text('notes'),
    createdAt: createdAt(),
  },
  (t) => [
    index('transactions_user_date_idx').on(t.userId, t.date),
    index('transactions_account_idx').on(t.accountId),
    index('transactions_invoice_idx').on(t.invoiceId),
    index('transactions_group_idx').on(t.installmentGroupId),
    check('transactions_amount_positive', sql`${t.amountCents} > 0`),
    check(
      'transactions_account_xor_card',
      sql`(${t.accountId} is not null and ${t.cardId} is null) or (${t.accountId} is null and ${t.cardId} is not null)`,
    ),
  ],
);

/** Contas a pagar e a receber. Ao serem pagas, geram um lançamento. */
export const bills = pgTable(
  'bills',
  {
    id: id(),
    userId: ownerId(),
    kind: text('kind', { enum: ['payable', 'receivable'] }).notNull(),
    description: text('description').notNull(),
    amountCents: cents('amount_cents').notNull(),
    dueDate: date('due_date', { mode: 'string' }).notNull(),
    categoryId: uuid('category_id').references(() => categories.id, { onDelete: 'set null' }),
    status: text('status', { enum: ['pending', 'paid', 'canceled'] }).notNull().default('pending'),
    transactionId: uuid('transaction_id').references(() => transactions.id, { onDelete: 'set null' }),
    notes: text('notes'),
    createdAt: createdAt(),
  },
  (t) => [
    index('bills_user_due_idx').on(t.userId, t.dueDate),
    check('bills_amount_positive', sql`${t.amountCents} > 0`),
  ],
);

export type User = typeof users.$inferSelect;
export type Transaction = typeof transactions.$inferSelect;
