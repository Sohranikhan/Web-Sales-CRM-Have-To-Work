import { getIO } from './server';

/**
 * Realtime event emitter.
 * Calls from workers or API routes push events to all connected Socket.io clients.
 * If the Socket.io server is not running in this process (e.g. in a worker process),
 * events are silently dropped — this is fine because the web process handles UI.
 */

export interface RealtimeEvent {
  type: string;
  data: any;
}

export const realtime = {
  /**
   * Emit an event to all connected clients.
   */
  emit(event: string, data: any): void {
    const io = getIO();
    if (!io) return;

    io.emit(event, data);
  },

  /**
   * Emit an event to a specific user's room.
   */
  emitToUser(userId: string, event: string, data: any): void {
    const io = getIO();
    if (!io) return;

    io.to(`user:${userId}`).emit(event, data);
  },

  /**
   * Emit a notification event.
   */
  notify(userId: string, notification: any): void {
    this.emitToUser(userId, 'notification', notification);
    this.emit('activity', {
      type: 'notification',
      data: notification,
      timestamp: new Date().toISOString(),
    });
  },

  /**
   * Emit a broadcast activity event (shown in the dashboard feed).
   */
  activity(type: string, description: string, metadata?: any): void {
    const io = getIO();
    if (!io) return;

    io.emit('activity', {
      id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      type,
      description,
      metadata,
      timestamp: new Date().toISOString(),
    });
  },

  /**
   * Emit a lead status change.
   */
  leadUpdated(leadId: string, data: any): void {
    const io = getIO();
    if (!io) return;

    io.emit('lead:updated', { leadId, ...data });
    this.activity('lead_updated', `Lead ${data.status ? `moved to ${data.status}` : 'updated'}`, { leadId, ...data });
  },

  /**
   * Emit a reply received event.
   */
  replyReceived(reply: any): void {
    const io = getIO();
    if (!io) return;

    io.emit('reply:new', reply);
    this.activity('reply_received', `New reply from ${reply.contactName || 'a prospect'}`, reply);
  },

  /**
   * Emit a job status change (worker started/completed/failed).
   */
  jobStatusChanged(job: any): void {
    const io = getIO();
    if (!io) return;

    io.emit('job:status', job);
  },

  /**
   * Emit a worker heartbeat.
   */
  workerHeartbeat(workerName: string, status: string): void {
    const io = getIO();
    if (!io) return;

    io.emit('worker:heartbeat', { workerName, status, timestamp: new Date().toISOString() });
  },
};
