import type { NextFunction, Request, Response } from 'express';
import { eq } from 'drizzle-orm';
import { z, ZodError } from 'zod';
import { users } from './db/schema.js';
import type { Config } from './config.js';
import type { Db } from './db/client.js';
import { AppError, unauthorized } from './lib/errors.js';
import type { Mailer } from './lib/mailer.js';
import { verifyAccessToken } from './lib/security.js';

export interface AppContext {
  db: Db;
  config: Config;
  mailer: Mailer;
}

declare module 'express-serve-static-core' {
  interface Request {
    userId?: string;
  }
}

/** Valida a entrada com zod; em caso de erro responde 400 com os campos inválidos. */
export function parse<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new AppError(
      400,
      'validation_error',
      'Dados inválidos.',
      result.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
    );
  }
  return result.data;
}

export function requireAuth(ctx: AppContext) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    const header = req.headers.authorization ?? '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) return next(unauthorized());
    let userId: string;
    try {
      userId = verifyAccessToken(token, ctx.config.jwtSecret).sub;
    } catch {
      return next(unauthorized('Sessão expirada. Entre novamente.'));
    }
    // Confere que a conta ainda existe: um token de conta excluída deixa de valer na hora.
    const [user] = await ctx.db.select({ id: users.id }).from(users).where(eq(users.id, userId));
    if (!user) return next(unauthorized('Conta não encontrada.'));
    req.userId = userId;
    next();
  };
}

export function userIdOf(req: Request): string {
  if (!req.userId) throw unauthorized();
  return req.userId;
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details } });
    return;
  }
  if (err instanceof ZodError) {
    res.status(400).json({ error: { code: 'validation_error', message: 'Dados inválidos.' } });
    return;
  }
  // JSON malformado no corpo da requisição
  if (typeof err === 'object' && err !== null && (err as { type?: string }).type === 'entity.parse.failed') {
    res.status(400).json({ error: { code: 'invalid_json', message: 'JSON inválido.' } });
    return;
  }
  // Erro inesperado: registra no servidor, mas nunca expõe detalhes internos ao cliente.
  console.error(err);
  res.status(500).json({ error: { code: 'internal_error', message: 'Erro interno. Tente novamente.' } });
}

// ---------- Esquemas de validação reutilizáveis ----------

export const zIsoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use o formato AAAA-MM-DD');
export const zMonth = z.string().regex(/^\d{4}-\d{2}$/, 'Use o formato AAAA-MM');
export const zCents = z.number().int('Valor em centavos deve ser inteiro').positive('Valor deve ser maior que zero');
export const zColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Cor no formato #RRGGBB');
export const zUuid = z.uuid('Identificador inválido');
export const zName = z.string().trim().min(1, 'Obrigatório').max(120);
