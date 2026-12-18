export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
  }
}

export const notFound = (what = 'Registro') => new AppError(404, 'not_found', `${what} não encontrado.`);
export const badRequest = (message: string, details?: unknown) =>
  new AppError(400, 'bad_request', message, details);
export const conflict = (message: string) => new AppError(409, 'conflict', message);
export const unauthorized = (message = 'Não autenticado.') => new AppError(401, 'unauthorized', message);
