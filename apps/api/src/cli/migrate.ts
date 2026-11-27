// Applies database migrations as the schema owner (never the runtime role).
import { migrate } from '../infra/database/migrator.js';

const url = process.env.MIGRATION_DATABASE_URL;
if (!url) {
  console.error('MIGRATION_DATABASE_URL is not set');
  process.exit(1);
}
const applied = await migrate(url);
console.log(applied.length ? `applied ${applied.length} migration(s)` : 'database is up to date');
