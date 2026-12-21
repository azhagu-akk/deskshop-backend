import { Server } from 'socket.io';
import { corsOptions } from '../config/cors.js';
import { logger } from '../config/logger.js';
import { ROLES, SOCKET_EVENTS, VERIFICATION_STATUS } from '../constants/index.js';
import { SpaceOwnerProfile } from '../models/index.js';
import { verifyAccessToken } from '../utils/jwt.js';

let ioInstance = null;

export const initSocketServer = (httpServer) => {
  ioInstance = new Server(httpServer, {
    cors: corsOptions,
    pingTimeout: 60000,
    pingInterval: 25000,
  });

  // Authenticate socket if bearer token provided; allow anonymous public workspace viewing
  ioInstance.use(async (socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) {
      socket.data.user = null;
      return next();
    }

    try {
      const decoded = verifyAccessToken(token);
      if (decoded.type === 'access' && decoded.sub) {
        socket.data.user = {
          userId: decoded.sub,
          role: decoded.role,
          email: decoded.email,
        };
      }
      return next();
    } catch (_err) {
      // Allow read-only anonymous connection instead of hard-dropping public viewers
      socket.data.user = null;
      return next();
    }
  });

  ioInstance.on('connection', async (socket) => {
    logger.debug('Socket client connected', {
      socketId: socket.id,
      userId: socket.data.user?.userId || 'anonymous',
    });

    if (socket.data.user) {
      const { userId, role } = socket.data.user;
      socket.join(`user:${userId}`);

      if (role === ROLES.ADMIN) {
        socket.join('admin:monitor');
      } else if (role === ROLES.OWNER) {
        try {
          const profile = await SpaceOwnerProfile.findOne({ userId }).select('verificationStatus');
          if (profile?.verificationStatus === VERIFICATION_STATUS.APPROVED) {
            socket.join(`owner:${userId}`);
          }
        } catch (_err) {
          // Ignore room lookup errors if DB isn't connected yet
        }
      }
    }

    socket.on(SOCKET_EVENTS.WORKSPACE_JOIN, (payload = {}) => {
      if (typeof payload.workspaceId === 'string' && /^[a-f0-9]{24}$/i.test(payload.workspaceId)) {
        socket.join(`workspace:${payload.workspaceId}`);
      }
    });

    socket.on(SOCKET_EVENTS.WORKSPACE_LEAVE, (payload = {}) => {
      if (typeof payload.workspaceId === 'string' && /^[a-f0-9]{24}$/i.test(payload.workspaceId)) {
        socket.leave(`workspace:${payload.workspaceId}`);
      }
    });

    socket.on('disconnect', (reason) => {
      logger.debug('Socket client disconnected', { socketId: socket.id, reason });
    });
  });

  logger.info('Socket.IO server initialized.');
  return ioInstance;
};

export const getIO = () => ioInstance;

export const emitToRoom = (room, event, payload) => {
  if (!ioInstance) return;
  ioInstance.to(room).emit(event, payload);
};
