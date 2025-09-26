import React, { createContext, useContext, useEffect, useState } from 'react';
import io from 'socket.io-client';
import { useAuth } from './AuthContext';
import toast from 'react-hot-toast';

const SocketContext = createContext();

export const useSocket = () => {
  const context = useContext(SocketContext);
  if (!context) throw new Error('useSocket must be used within SocketProvider');
  return context;
};

export const SocketProvider = ({ children }) => {
  const { user } = useAuth();
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const [notifications, setNotifications] = useState([]);

  // Request notification permission on load
  useEffect(() => {
    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission();
    }
  }, []);

  useEffect(() => {
    if (!user) return;

    const token = localStorage.getItem('token');
    const newSocket = io(process.env.REACT_APP_SERVER_URL || 'http://localhost:5000', {
      auth: { token },
    });

    newSocket.on('connect', () => {
      console.log('Socket connected:', newSocket.id);
      setConnected(true);
    });

    newSocket.on('disconnect', () => {
      console.log('Socket disconnected');
      setConnected(false);
    });

    // Receive new notifications
    newSocket.on('notification:new', (notification) => {
      console.log('Received notification:', notification);
      setNotifications(prev => [notification, ...prev]);
      showNotification(notification);
    });

    // Handle updates
    newSocket.on('notification:completed', (data) => {
      setNotifications(prev => prev.filter(n => n.id !== data.notificationId));
      toast.success('Notification completed!');
    });

    newSocket.on('notification:snoozed', (data) => {
      setNotifications(prev => prev.filter(n => n.id !== data.notificationId));
      toast.success(`Notification snoozed until ${new Date(data.snoozedUntil).toLocaleTimeString()}`);
    });

    setSocket(newSocket);

    return () => newSocket.close();
  }, [user]);

  const showNotification = (notification) => {
    // Browser popup
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification(notification.title, {
        body: notification.message,
        icon: '/logo192.png',
        tag: notification.id,
        requireInteraction: notification.priority === 'urgent'
      });
    }

    // Toast
    toast(
      <NotificationToast
        notification={notification}
        onSnooze={snoozeNotification}
        onComplete={completeNotification}
      />,
      {
        duration: notification.priority === 'urgent' ? 0 : 5000,
        style: { background: getPriorityColor(notification.priority), color: 'white' }
      }
    );

    // Optional voice alert
    if (notification.type === 'voice' && 'speechSynthesis' in window) {
      const utterance = new SpeechSynthesisUtterance(notification.data?.text || '');
      utterance.rate = notification.data?.rate || 1;
      utterance.volume = notification.data?.volume || 0.8;
      speechSynthesis.speak(utterance);
    }
  };

  const snoozeNotification = async (notificationId, minutes = 5) => {
    try {
      const token = localStorage.getItem('token');
      await fetch(`/api/notifications/${notificationId}/snooze`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ minutes })
      });
      socket?.emit('notification:snooze', { notificationId, minutes });
    } catch (err) {
      console.error(err);
      toast.error('Failed to snooze notification');
    }
  };

  const completeNotification = async (notificationId) => {
    try {
      const token = localStorage.getItem('token');
      await fetch(`/api/notifications/${notificationId}/complete`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` }
      });
      socket?.emit('notification:complete', { notificationId });
    } catch (err) {
      console.error(err);
      toast.error('Failed to complete notification');
    }
  };

  const getPriorityColor = (priority) => ({
    low: '#10b981',
    medium: '#f59e0b',
    high: '#ef4444',
    urgent: '#dc2626'
  }[priority] || '#f59e0b');

  const value = { socket, connected, notifications, snoozeNotification, completeNotification };
  return <SocketContext.Provider value={value}>{children}</SocketContext.Provider>;
};

// Toast UI
const NotificationToast = ({ notification, onSnooze, onComplete }) => (
  <div className="max-w-sm">
    <div className="font-semibold">{notification.title}</div>
    <div className="text-sm mt-1">{notification.message}</div>
    <div className="flex space-x-2 mt-2">
      <button onClick={() => onSnooze(notification.id, 5)} className="text-xs px-2 py-1 rounded bg-white bg-opacity-20 hover:bg-opacity-30">Snooze 5m</button>
      <button onClick={() => onSnooze(notification.id, 15)} className="text-xs px-2 py-1 rounded bg-white bg-opacity-20 hover:bg-opacity-30">Snooze 15m</button>
      <button onClick={() => onComplete(notification.id)} className="text-xs px-2 py-1 rounded bg-white bg-opacity-20 hover:bg-opacity-30">Complete</button>
    </div>
  </div>
);
