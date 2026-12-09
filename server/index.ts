import { createApp } from './app.ts';
import { createDatabase } from './db/sqlite.ts';

const PORT = Number(process.env.PORT ?? 3001);
const db = createDatabase();
const app = createApp(db);

app.listen(PORT, () => {
  console.log(`TaskFlow API server running on http://localhost:${PORT}`);
});
