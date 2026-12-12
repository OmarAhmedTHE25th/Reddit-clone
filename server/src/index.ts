import 'dotenv/config';

import { createServer } from 'node:http';
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import healthRouter from './routes/health.js';
import authRouter from './routes/auth.js';
import usersRouter from './routes/users.js';
import aiRouter from './routes/ai.js';
import feedRouter from './routes/feed.js';
import communitiesRouter from './routes/communities.js';
import postsRouter from './routes/posts.js';
import imagesRouter from './routes/images.js';
import commentsRouter from './routes/comments.js';
import notificationsRouter from './routes/notifications.js';
import messagesRouter from './routes/messages.js';
import { attachRealtime, SOCKET_PATH } from './services/realtime.service.js';
const app = express();
const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 5000;
const CLIENT_URL =
  process.env.CLIENT_URL ||
  process.env.CLIENT_ORIGIN ||
  'http://localhost:5173';

// Allow cookies (refresh tokens) and Authorization headers from the Vite frontend
app.use(
  cors({
    origin: CLIENT_URL,
    credentials: true,
  })
);

// Parse JSON payloads and HttpOnly cookies
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// API Routes
app.use('/api/health', healthRouter);
app.use('/api/auth', authRouter);
app.use('/api/users', usersRouter);
app.use('/api/ai', aiRouter);
app.use('/api/feed', feedRouter);
app.use('/api/communities', communitiesRouter);
app.use('/api/posts', postsRouter);
app.use('/api/images', imagesRouter);
app.use('/api/comments', commentsRouter);
app.use('/api/notifications', notificationsRouter);
app.use('/api/messages', messagesRouter);
// 404 Handler
app.use((_req: Request, res: Response) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

// Global Error Handler
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  const status = (err as { status?: number }).status;
  if (status && status < 500) {
    res.status(status).json({ error: err.message });
    return;
  }

  console.error('Unhandled Server Error:', err);
  res.status(500).json({ error: 'Internal Server Error' });
});

// Plain HTTP server around the app so Socket.IO shares the API's port (and its Vercel function)
const server = createServer(app);
attachRealtime(server, CLIENT_URL);

// On Vercel the platform runs the exported server (their WebSockets docs export it without
// calling listen), so only bind a port when running it ourselves
if (!process.env.VERCEL) {
  server.listen(PORT, () => {
    console.log(`[server] Express API running at http://localhost:${PORT}`);
    console.log(`[server] Allowed CORS origin: ${CLIENT_URL}`);
    console.log(`[server] Health check at http://localhost:${PORT}/api/health`);
    console.log(`[server] Socket.IO at ws://localhost:${PORT}${SOCKET_PATH}`);
  });
}

export default server;
