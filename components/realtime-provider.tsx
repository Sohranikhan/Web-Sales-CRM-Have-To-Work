'use client';

import { createContext, useContext, useEffect, useState, ReactNode, useCallback } from 'react';
import { useSession } from 'next-auth/react';

type SocketClient = {
  on: (event: string, handler: (data: any) => void) => void;
  off: (event: string, handler?: (data: any) => void) => void;
  emit: (event: string, ...args: any[]) => void;
  disconnect: () => void;
  connected: boolean;
};

interface RealtimeContextValue {
  socket: SocketClient | null;
  connected: boolean;
  events: RealtimeEvent[];
}

export interface RealtimeEvent {
  id: string;
  type: string;
  data: any;
  timestamp: string;
}

const RealtimeContext = createContext<RealtimeContextValue>({
  socket: null,
  connected: false,
  events: [],
});

export function RealtimeProvider({ children }: { children: ReactNode }) {
  const { data: session } = useSession();
  const [socket, setSocket] = useState<SocketClient | null>(null);
  const [connected, setConnected] = useState(false);
  const [events, setEvents] = useState<RealtimeEvent[]>([]);

  useEffect(() => {
    if (!session) return;

    let active = true;
    let sock: SocketClient | null = null;

    // Dynamic import keeps the Node.js `ws` module out of the browser bundle
    import('socket.io-client').then(({ io }) => {
      if (!active) return;

      sock = io({
        path: '/api/socketio',
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionDelay: 1000,
        reconnectionAttempts: 10,
      }) as unknown as SocketClient;

      sock.on('connect', () => {
        setConnected(true);
        if (session.user?.id) {
          sock?.emit('authenticate', session.user.id);
        }
      });

      sock.on('disconnect', () => setConnected(false));

      sock.on('reconnect', () => {
        if (session.user?.id) {
          sock?.emit('authenticate', session.user.id);
        }
      });

      const addEvent = (type: string) => (data: any) => {
        const event: RealtimeEvent = {
          id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          type,
          data,
          timestamp: data?.timestamp || new Date().toISOString(),
        };
        setEvents((prev) => [event, ...prev].slice(0, 50));
      };

      sock.on('notification', addEvent('notification'));
      sock.on('activity', addEvent('activity'));
      sock.on('lead:updated', addEvent('lead:updated'));
      sock.on('reply:new', addEvent('reply:new'));
      sock.on('job:status', addEvent('job:status'));
      sock.on('worker:heartbeat', addEvent('worker:heartbeat'));

      setSocket(sock);
    });

    return () => {
      active = false;
      sock?.disconnect();
      setSocket(null);
      setConnected(false);
    };
  }, [session]);

  return (
    <RealtimeContext.Provider value={{ socket, connected, events }}>
      {children}
    </RealtimeContext.Provider>
  );
}

export function useRealtime() {
  return useContext(RealtimeContext);
}

export function useRealtimeEvent(eventType: string, handler: (data: any) => void) {
  const { socket } = useRealtime();

  useEffect(() => {
    if (!socket) return;

    const listener = (data: any) => handler(data);
    socket.on(eventType, listener);

    return () => {
      socket.off(eventType, listener);
    };
  }, [socket, eventType, handler]);
}
