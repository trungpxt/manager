/**
 * Standalone Node.js/Express entry point if running backend separately:
 *   node backend/server.js
 */
import { createApiApp } from './app.js';

const PORT = Number(process.env.PORT || 5000);
const app = createApiApp();

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Backend REST API đang chạy tại http://localhost:${PORT}`);
});
