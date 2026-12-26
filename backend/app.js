import express from 'express';
import cors from 'cors';
import apiRouter from './routes/index.js';

export function createApiApp() {
  const app = express();

  // Enable CORS cleanly for local frontend/backend development and embedded preview
  app.use(
    cors({
      origin: true,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Class-Id'],
    })
  );

  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (req, res) => {
    res.json({ ok: true, service: 'quan-ly-ne-nep-lop-hoc' });
  });

  app.use('/api', apiRouter);

  // API 404 handler
  app.use('/api', (req, res) => {
    res.status(404).json({ error: 'Không tìm thấy endpoint API.' });
  });

  // Error handler for malformed JSON or unexpected errors
  app.use((err, req, res, next) => {
    if (err?.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Dữ liệu gửi lên không đúng định dạng JSON.' });
    }
    console.error('Server error:', err);
    res.status(500).json({ error: 'Đã xảy ra lỗi trên máy chủ. Vui lòng thử lại.' });
  });

  return app;
}
