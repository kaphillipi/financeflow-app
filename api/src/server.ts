import { createApp } from './app.js';
import { loadConfig } from './config.js';
import { openDb } from './db/client.js';
import { ConsoleMailer, ResendMailer } from './lib/mailer.js';

const config = loadConfig();
const { db, close } = await openDb(config.databaseUrl);
const mailer = config.resendApiKey ? new ResendMailer(config.resendApiKey, config.mailFrom) : new ConsoleMailer();

const server = createApp({ db, config, mailer }).listen(config.port, () => {
  console.log(`FinanceFlow API rodando em http://localhost:${config.port}`);
});

const shutdown = () => {
  server.close(() => {
    void close().then(() => process.exit(0));
  });
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
