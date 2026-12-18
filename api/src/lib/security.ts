import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

const BCRYPT_ROUNDS = 12;

export const hashPassword = (plain: string) => bcrypt.hash(plain, BCRYPT_ROUNDS);
export const verifyPassword = (plain: string, hash: string) => bcrypt.compare(plain, hash);

/** Token opaco aleatório (refresh token, link de redefinição de senha). */
export const generateOpaqueToken = () => randomBytes(32).toString('base64url');

/** Guardamos apenas o hash dos tokens opacos: um vazamento do banco não entrega sessões. */
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export interface AccessTokenPayload {
  sub: string;
}

export function signAccessToken(userId: string, secret: string, ttlSeconds: number): string {
  return jwt.sign({ sub: userId } satisfies AccessTokenPayload, secret, {
    expiresIn: ttlSeconds,
    algorithm: 'HS256',
  });
}

export function verifyAccessToken(token: string, secret: string): AccessTokenPayload {
  const decoded = jwt.verify(token, secret, { algorithms: ['HS256'] });
  if (typeof decoded === 'string' || typeof decoded.sub !== 'string') throw new Error('invalid token');
  return { sub: decoded.sub };
}
