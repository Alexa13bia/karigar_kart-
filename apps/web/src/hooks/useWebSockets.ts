'use client';

import { useState, useEffect, useRef, useCallback } from 'react';

interface UseWebSocketOptions {
  url: string;
  token: string | null;
  onMessage?: (data: any) => void;
  onConnect?: () => void;
  onDisconnect?: () => void;
  reconnectAttempts?: number;
  reconnectDelay?: number;
}

interface UseWebSocketReturn {
  isConnected: boolean;
  isAuthenticated: boolean;
  sendMessage: (data: any) => void;
  lastMessage: any;
  error: string | null;
}

/**
 * WebSocket hook with Supabase JWT authentication,
 * automatic reconnection, and message queuing.
 */
export function useWebSocket({
  url,
  token,
  onMessage,
  onConnect,
  onDisconnect,
  reconnectAttempts = 5,
  reconnectDelay = 2000,
}: UseWebSocketOptions): UseWebSocketReturn {
  const [isConnected, setIsConnected] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [lastMessage, setLastMessage] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectCount = useRef(0);
  const messageQueue = useRef<any[]>([]);
  const reconnectTimer = useRef<NodeJS.Timeout | null>(null);
  const connectRef = useRef<() => void>(() => {});

  const connect = useCallback(() => {
    if (!token) return;

    try {
      const ws = new WebSocket(url);
      wsRef.current = ws;

      ws.onopen = () => {
        setIsConnected(true);
        setError(null);
        reconnectCount.current = 0;

        // Authenticate immediately
        ws.send(JSON.stringify({ type: 'AUTH', token: `Bearer ${token}` }));
        onConnect?.();
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          setLastMessage(data);

          if (data.type === 'AUTH_SUCCESS') {
            setIsAuthenticated(true);
            // Flush queued messages
            while (messageQueue.current.length > 0) {
              const msg = messageQueue.current.shift();
              ws.send(JSON.stringify(msg));
            }
          } else if (data.type === 'AUTH_ERROR') {
            setError(data.error);
            setIsAuthenticated(false);
          }

          onMessage?.(data);
        } catch {
          console.error('[WS] Failed to parse message');
        }
      };

      ws.onclose = () => {
        setIsConnected(false);
        setIsAuthenticated(false);
        onDisconnect?.();

        // Auto reconnect
        if (reconnectCount.current < reconnectAttempts) {
          reconnectCount.current += 1;
          const delay = reconnectDelay * Math.pow(2, reconnectCount.current - 1);
          reconnectTimer.current = setTimeout(() => connectRef.current(), delay);
        }
      };

      ws.onerror = () => {
        setError('WebSocket connection error');
      };
    } catch {
      setError('Failed to establish WebSocket connection');
    }
  }, [url, token, onMessage, onConnect, onDisconnect, reconnectAttempts, reconnectDelay]);

  useEffect(() => {
    connectRef.current = connect;
  }, [connect]);

  useEffect(() => {
    connect();

    return () => {
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [connect]);

  const sendMessage = useCallback((data: any) => {
    if (wsRef.current?.readyState === WebSocket.OPEN && isAuthenticated) {
      wsRef.current.send(JSON.stringify(data));
    } else {
      // Queue message for when connection is restored
      messageQueue.current.push(data);
    }
  }, [isAuthenticated]);

  return {
    isConnected,
    isAuthenticated,
    sendMessage,
    lastMessage,
    error,
  };
}
