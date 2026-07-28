import { Server as SocketIOServer } from 'socket.io';
import type { Server as HTTPServer } from 'http';
import { logger } from '@/lib/logger';

let io: SocketIOServer | null = null;
let isInitialized = false;

/**
 * Realtime server powered by Socket.io.
 *
 * In the Next.js dev server, this is attached to the HTTP server via
 * the custom server entry (server.ts). In production with `next start`,
 * the server entry also attaches it. Workers emit events via the
 * `realtime` helper which falls back to a no-op if the server is not
 * in the current process.
 */
export function getIO(): SocketIOServer | null {
  return io;
}

export function setIO(server: SocketIOServer) {
  io = server;
  isInitialized = true;
}

export function isRealtimeReady(): boolean {
  return isInitialized && io !== null;
}

/**
 * Initialize Socket.io on an existing HTTP server.
 * Called from the custom server entry point (server.ts).
 */
export function initSocketIO(httpServer: HTTPServer): SocketIOServer {
  if (io) {
    logger.info('Socket.io already initialized');
    return io;
  }

  const nextAuthUrl = process.env.NEXTAUTH_URL || 'http://localhost:3000';
  const origin = nextAuthUrl.replace(/\/$/, '');

  io = new SocketIOServer(httpServer, {
    path: '/api/socketio',
    cors: {
      origin: [origin, 'http://localhost:3000'],
      methods: ['GET', 'POST'],
      credentials: true,
    },
    transports: ['websocket', 'polling'],
  });

  io.on('connection', (socket) => {
    logger.info('Socket.io client connected', { id: socket.id });

    socket.on('authenticate', (userId: string) => {
      if (userId) {
        socket.join(`user:${userId}`);
        socket.data.userId = userId;
        logger.debug('User authenticated on socket', { socketId: socket.id, userId });
      }
    });

    socket.on('join-room', (room: string) => {
      socket.join(room);
    });

    socket.on('leave-room', (room: string) => {
      socket.leave(room);
    });

    socket.on('disconnect', () => {
      logger.debug('Socket.io client disconnected', { id: socket.id });
    });
  });

  isInitialized = true;
  logger.info('Socket.io server initialized', { path: '/api/socketio' });

  return io;
}

export type { SocketIOServer };
