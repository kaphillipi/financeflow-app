import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { categories, passwordResets, refreshTokens, users } from '../db/schema.js';
import { AppError, badRequest, conflict, unauthorized } from '../lib/errors.js';
import {
  generateOpaqueToken,
  hashPassword,
  hashToken,
  signAccessToken,
  verifyPassword,
} from '../lib/security.js';
import { parse, requireAuth, userIdOf, type AppContext } from '../http.js';
import type { DbOrTx } from '../db/client.js';

export const DEFAULT_CATEGORIES: { name: string; kind: 'income' | 'expense'; color: string; icon: string }[] = [
  { name: 'Salário', kind: 'income', color: '#10b981', icon: 'briefcase' },
  { name: 'Freelance', kind: 'income', color: '#6366f1', icon: 'laptop' },
  { name: 'Investimentos', kind: 'income', color: '#f59e0b', icon: 'trending-up' },
  { name: 'Outras receitas', kind: 'income', color: '#14b8a6', icon: 'plus-circle' },
  { name: 'Moradia', kind: 'expense', color: '#ef4444', icon: 'home' },
  { name: 'Alimentação', kind: 'expense', color: '#f97316', icon: 'shopping-cart' },
  { name: 'Transporte', kind: 'expense', color: '#8b5cf6', icon: 'truck' },
  { name: 'Saúde', kind: 'expense', color: '#ec4899', icon: 'heart' },
  { name: 'Educação', kind: 'expense', color: '#3b82f6', icon: 'book' },
  { name: 'Lazer', kind: 'expense', color: '#eab308', icon: 'smile' },
  { name: 'Vestuário', kind: 'expense', color: '#a855f7', icon: 'shopping-bag' },
  { name: 'Contas e serviços', kind: 'expense', color: '#64748b', icon: 'file-text' },
  { name: 'Outras despesas', kind: 'expense', color: '#94a3b8', icon: 'more-horizontal' },
];

const zEmail = z.email('E-mail inválido').trim().toLowerCase().max(254);
const zPassword = z
  .string()
  .min(8, 'A senha precisa ter pelo menos 8 caracteres')
  .max(128)
  .refine((v) => /[A-Za-z]/.test(v) && /\d/.test(v), 'A senha precisa ter letras e números');

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Informe seu nome').max(120),
  email: zEmail,
  password: zPassword,
  acceptTerms: z.literal(true, { error: 'É preciso aceitar os termos de uso e a política de privacidade' }),
});
const loginSchema = z.object({ email: zEmail, password: z.string().min(1).max(128) });
const refreshSchema = z.object({ refreshToken: z.string().min(10).max(200) });
const forgotSchema = z.object({ email: zEmail });
const resetSchema = z.object({ token: z.string().min(10).max(200), password: zPassword });
const updateMeSchema = z.object({ name: z.string().trim().min(2).max(120) });
const changePasswordSchema = z.object({ currentPassword: z.string().min(1).max(128), newPassword: zPassword });
const deleteMeSchema = z.object({ password: z.string().min(1).max(128) });

function publicUser(u: typeof users.$inferSelect) {
  return { id: u.id, name: u.name, email: u.email, plan: u.plan, createdAt: u.createdAt };
}

async function issueSession(ctx: AppContext, db: DbOrTx, userId: string) {
  const refreshToken = generateOpaqueToken();
  const expiresAt = new Date(Date.now() + ctx.config.refreshTokenTtlDays * 24 * 60 * 60 * 1000);
  await db.insert(refreshTokens).values({ userId, tokenHash: hashToken(refreshToken), expiresAt });
  return {
    accessToken: signAccessToken(userId, ctx.config.jwtSecret, ctx.config.accessTokenTtlSeconds),
    refreshToken,
    expiresIn: ctx.config.accessTokenTtlSeconds,
  };
}

export function authRouter(ctx: AppContext) {
  const router = Router();
  const { db } = ctx;

  // Proteção contra força bruta: poucas tentativas por IP em janelas curtas.
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: ctx.config.env === 'test' ? 1000 : 20,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: { code: 'rate_limited', message: 'Muitas tentativas. Aguarde alguns minutos.' } },
  });

  router.post('/register', authLimiter, async (req, res) => {
    const input = parse(registerSchema, req.body);
    const existing = await db.select({ id: users.id }).from(users).where(eq(users.email, input.email));
    if (existing.length) throw conflict('Já existe uma conta com este e-mail.');

    const passwordHash = await hashPassword(input.password);
    const result = await db.transaction(async (tx) => {
      const [user] = await tx
        .insert(users)
        .values({ name: input.name, email: input.email, passwordHash, acceptedTermsAt: new Date() })
        .returning();
      await tx.insert(categories).values(DEFAULT_CATEGORIES.map((c) => ({ ...c, userId: user.id })));
      const session = await issueSession(ctx, tx, user.id);
      return { user: publicUser(user), ...session };
    });
    res.status(201).json(result);
  });

  router.post('/login', authLimiter, async (req, res) => {
    const input = parse(loginSchema, req.body);
    const [user] = await db.select().from(users).where(eq(users.email, input.email));
    // Mesma mensagem para e-mail inexistente e senha errada: não revela quem tem conta.
    const ok = user ? await verifyPassword(input.password, user.passwordHash) : false;
    if (!user || !ok) throw unauthorized('E-mail ou senha incorretos.');
    const session = await issueSession(ctx, db, user.id);
    res.json({ user: publicUser(user), ...session });
  });

  /** Troca o refresh token por um novo par (rotação: o antigo deixa de valer). */
  router.post('/refresh', authLimiter, async (req, res) => {
    const { refreshToken } = parse(refreshSchema, req.body);
    const tokenHash = hashToken(refreshToken);
    const [stored] = await db.select().from(refreshTokens).where(eq(refreshTokens.tokenHash, tokenHash));
    if (!stored || stored.expiresAt < new Date()) throw unauthorized('Sessão expirada. Entre novamente.');
    if (stored.revokedAt) {
      // Reuso de um token já trocado indica roubo: encerra todas as sessões do usuário.
      // (Fora de transação de propósito: a revogação precisa persistir mesmo respondendo 401.)
      await db
        .update(refreshTokens)
        .set({ revokedAt: new Date() })
        .where(and(eq(refreshTokens.userId, stored.userId), isNull(refreshTokens.revokedAt)));
      throw unauthorized('Sessão inválida. Entre novamente.');
    }
    const result = await db.transaction(async (tx) => {
      // Revoga só se ainda estiver ativo: duas trocas simultâneas do mesmo token não geram duas sessões.
      const revoked = await tx
        .update(refreshTokens)
        .set({ revokedAt: new Date() })
        .where(and(eq(refreshTokens.id, stored.id), isNull(refreshTokens.revokedAt)))
        .returning();
      if (!revoked.length) throw unauthorized('Sessão inválida. Entre novamente.');
      return issueSession(ctx, tx, stored.userId);
    });
    res.json(result);
  });

  router.post('/logout', async (req, res) => {
    const { refreshToken } = parse(refreshSchema, req.body);
    await db
      .update(refreshTokens)
      .set({ revokedAt: new Date() })
      .where(eq(refreshTokens.tokenHash, hashToken(refreshToken)));
    res.status(204).end();
  });

  router.post('/forgot-password', authLimiter, async (req, res) => {
    const { email } = parse(forgotSchema, req.body);
    const [user] = await db.select().from(users).where(eq(users.email, email));
    if (user) {
      const token = generateOpaqueToken();
      await db.insert(passwordResets).values({
        userId: user.id,
        tokenHash: hashToken(token),
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      });
      const link = `${ctx.config.appUrl}/redefinir-senha?token=${encodeURIComponent(token)}`;
      await ctx.mailer.send({
        to: user.email,
        subject: 'FinanceFlow — redefinição de senha',
        text: `Olá, ${user.name}!\n\nPara criar uma nova senha, acesse o link abaixo (válido por 1 hora):\n${link}\n\nSe você não pediu a redefinição, ignore este e-mail.`,
      });
    }
    // Resposta sempre igual, exista ou não a conta.
    res.json({ message: 'Se o e-mail estiver cadastrado, você receberá um link para redefinir a senha.' });
  });

  router.post('/reset-password', authLimiter, async (req, res) => {
    const input = parse(resetSchema, req.body);
    const tokenHash = hashToken(input.token);
    const passwordHash = await hashPassword(input.password);
    await db.transaction(async (tx) => {
      const [reset] = await tx
        .select()
        .from(passwordResets)
        .where(
          and(
            eq(passwordResets.tokenHash, tokenHash),
            isNull(passwordResets.usedAt),
            gt(passwordResets.expiresAt, new Date()),
          ),
        );
      if (!reset) throw badRequest('Link inválido ou expirado. Peça um novo.');
      await tx.update(users).set({ passwordHash }).where(eq(users.id, reset.userId));
      await tx.update(passwordResets).set({ usedAt: new Date() }).where(eq(passwordResets.id, reset.id));
      // Troca de senha encerra todas as sessões abertas.
      await tx
        .update(refreshTokens)
        .set({ revokedAt: new Date() })
        .where(and(eq(refreshTokens.userId, reset.userId), isNull(refreshTokens.revokedAt)));
    });
    res.json({ message: 'Senha alterada. Entre com a nova senha.' });
  });

  return router;
}

export function meRouter(ctx: AppContext) {
  const router = Router();
  const { db } = ctx;
  router.use(requireAuth(ctx));

  const loadUser = async (id: string) => {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    if (!user) throw unauthorized();
    return user;
  };

  router.get('/', async (req, res) => {
    res.json(publicUser(await loadUser(userIdOf(req))));
  });

  router.patch('/', async (req, res) => {
    const input = parse(updateMeSchema, req.body);
    const [user] = await db.update(users).set(input).where(eq(users.id, userIdOf(req))).returning();
    res.json(publicUser(user));
  });

  router.post('/password', async (req, res) => {
    const input = parse(changePasswordSchema, req.body);
    const user = await loadUser(userIdOf(req));
    if (!(await verifyPassword(input.currentPassword, user.passwordHash))) {
      throw new AppError(400, 'wrong_password', 'Senha atual incorreta.');
    }
    await db.update(users).set({ passwordHash: await hashPassword(input.newPassword) }).where(eq(users.id, user.id));
    res.json({ message: 'Senha alterada.' });
  });

  /**
   * Exclusão definitiva da conta e de TODOS os dados (LGPD, art. 18, VI).
   * As tabelas usam ON DELETE CASCADE, então apagar o usuário apaga tudo.
   */
  router.delete('/', async (req, res) => {
    const { password } = parse(deleteMeSchema, req.body);
    const user = await loadUser(userIdOf(req));
    if (!(await verifyPassword(password, user.passwordHash))) {
      throw new AppError(400, 'wrong_password', 'Senha incorreta.');
    }
    await db.delete(users).where(eq(users.id, user.id));
    res.status(204).end();
  });

  /** Exportação dos dados do usuário (LGPD, art. 18, V — portabilidade). */
  router.get('/export', async (req, res) => {
    const userId = userIdOf(req);
    const user = await loadUser(userId);
    const s = await import('../db/schema.js');
    const [cats, accs, crds, invs, txs, bls] = await Promise.all([
      db.select().from(s.categories).where(eq(s.categories.userId, userId)),
      db.select().from(s.accounts).where(eq(s.accounts.userId, userId)),
      db.select().from(s.cards).where(eq(s.cards.userId, userId)),
      db.select().from(s.invoices).where(eq(s.invoices.userId, userId)),
      db.select().from(s.transactions).where(eq(s.transactions.userId, userId)),
      db.select().from(s.bills).where(eq(s.bills.userId, userId)),
    ]);
    res.setHeader('Content-Disposition', 'attachment; filename="financeflow-meus-dados.json"');
    res.json({
      exportedAt: new Date().toISOString(),
      user: publicUser(user),
      categories: cats,
      accounts: accs,
      cards: crds,
      invoices: invs,
      transactions: txs,
      bills: bls,
    });
  });

  return router;
}
