import { existsSync } from 'node:fs';
import path from 'node:path';
import express, { Router } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { authRouter, meRouter } from './modules/auth.js';
import { dashboardRouter } from './modules/dashboard.js';
import { financeRouter } from './modules/finance.js';
import { errorHandler, type AppContext } from './http.js';

export function createApp(ctx: AppContext) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1); // atrás do proxy do Railway: IP real para o rate limit
  app.use(helmet());
  app.use(
    cors({
      origin: (origin, cb) => {
        // Requisições sem Origin (curl, apps nativos) são permitidas; navegadores só das origens liberadas.
        if (!origin || ctx.config.corsOrigins.includes(origin)) return cb(null, true);
        cb(null, false);
      },
    }),
  );
  app.use(express.json({ limit: '100kb' }));

  // Toda a API fica sob /api
  const apiRouter = Router();
  apiRouter.get('/health', (_req, res) => {
    res.json({ ok: true });
  });
  apiRouter.use('/auth', authRouter(ctx));
  apiRouter.use('/me', meRouter(ctx));
  apiRouter.use('/dashboard', dashboardRouter(ctx));
  apiRouter.use('/', financeRouter(ctx));
  apiRouter.use((_req, res) => {
    res.status(404).json({ error: { code: 'not_found', message: 'Rota não encontrada.' } });
  });
  app.use('/api', apiRouter);

  // Em produção a mesma aplicação entrega o site (build do Expo em WEB_DIR):
  // um só serviço, um só endereço, sem CORS.
  if (ctx.config.webDir && existsSync(path.join(ctx.config.webDir, 'index.html'))) {
    const webDir = path.resolve(ctx.config.webDir);
    app.use(express.static(webDir, { index: false, maxAge: '1h' }));
    app.get(/^(?!\/api\/).*/, (_req, res) => {
      res.sendFile(path.join(webDir, 'index.html'));
    });
  }

  app.use(errorHandler);
  return app;
}
