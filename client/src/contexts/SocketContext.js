import React, { createContext, useContext, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { useAuth } from './AuthContext';
import { API_URL } from '../config';

const SocketContext = createContext(null);

export function SocketProvider({ children }) {
  const { user, logout } = useAuth();
  const [socket, setSocket] = useState(null);
  const [onlineIds, setOnlineIds] = useState([]);
  const [notifications, setNotifications] = useState([]);

  useEffect(() => {
    if (!user) {
      if (socket) socket.disconnect();
      setSocket(null);
      setOnlineIds([]);
      return undefined;
    }
    const s = io(API_URL || undefined, { withCredentials: true, transports: ['websocket', 'polling'] });
    setSocket(s);
    s.on('presence:update', ({ onlineIds: ids }) => setOnlineIds(ids || []));
    s.on('force:logout', () => logout());
    s.on('notification', (note) => {
      const id = `${Date.now()}-${Math.random()}`;
      setNotifications((prev) => [...prev, { ...note, id }]);
      setTimeout(() => setNotifications((prev) => prev.filter((n) => n.id !== id)), 5000);
    });
    return () => {
      s.disconnect();
      setSocket(null);
    };
  }, [user?.id]);

  return (
    <SocketContext.Provider value={{ socket, onlineIds, notifications }}>
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  const ctx = useContext(SocketContext);
  if (!ctx) throw new Error('useSocket must be used inside SocketProvider');
  return ctx;
}
