import { loadConfig } from '../config.js';
import { openDb } from './client.js';

const { close } = await openDb(loadConfig().databaseUrl, { runMigrations: true });
await close();
console.log('Migrações aplicadas.');
