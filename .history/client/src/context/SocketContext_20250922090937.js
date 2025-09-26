timport React, { createContext, useContext, useEffect, useState } from 'react';
import io from 'socket.io-client';
import { useAuth } from './AuthContext';
import toast from 'react-hot-toast';

const SocketContext = createContext();

export const useSocket = () => {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useSocket must be used within SocketProvider');
  }
  return context;
};

export const SocketProvider = ({ children }) => {
  const { user } = useAuth();
  const [socket, setSocket] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (user) {
      const token = localStorage.getItem('token');
      const newSocket = io(process.env.REACT_APP_SERVER_URL || 'http://localhost:5000', {
        auth: { token }
      });

      newSocket.on('connect', () => {
        console.log('Connected to server');
        setConnected(true);
      });

      newSocket.on('disconnect', () => {
        console.log('Disconnected from server');
        setConnected(false);
      });

      // Handle new notifications
      newSocket.on('notification:new', (notification) => {
        setNotifications(prev => [notification, ...prev]);
        showNotification(notification);
      });

      // Handle notification updates
      newSocket.on('notification:completed', (data) => {
        setNotifications(prev => 
          prev.filter(n => n.id !== data.notificationId)
        );
        toast.success('Notification completed!');
      });

      newSocket.on('notification:snoozed', (data) => {
        setNotifications(prev => 
          prev.filter(n => n.id !== data.notificationId)
        );
        toast.success(`Notification snoozed until ${new Date(data.snoozedUntil).toLocaleTimeString()}`);
      });

      setSocket(newSocket);

      return () => {
        newSocket.close();
      };
    }
  }, [user]);

  const showNotification = (notification) => {
    // Browser notification
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification(notification.title, {
        body: notification.message,
        icon: '/logo192.png',
        tag: notification.id,
        requireInteraction: notification.priority === 'urgent'
      });
    }

    // Toast notification
    const toastOptions = {
      duration: notification.priority === 'urgent' ? 0 : 5000,
      style: {
        background: getPriorityColor(notification.priority),
        color: 'white'
      }
    };

    toast(
      <NotificationToast 
        notification={notification} 
        onSnooze={snoozeNotification}
        onComplete={completeNotification}
      />, 
      toastOptions
    );

    // Voice notification (if enabled)
    if (notification.type === 'voice' && 'speechSynthesis' in window) {
      const utterance = new SpeechSynthesisUtterance(notification.data.text);
      utterance.rate = notification.data.rate || 1;
      utterance.volume = notification.data.volume || 0.8;
      speechSynthesis.speak(utterance);
    }
  };

  const snoozeNotification = async (notificationId, minutes = 5) => {
    try {
      const token = localStorage.getItem('token');
      await fetch(`/api/notifications/${notificationId}/snooze`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ minutes })
      });

      if (socket) {
        socket.emit('notification:snooze', { notificationId, minutes });
      }
    } catch (error) {
      console.error('Error snoozing notification:', error);
      toast.error('Failed to snooze notification');
    }
  };

  const completeNotification = async (notificationId) => {
    try {
      const token = localStorage.getItem('token');
      await fetch(`/api/notifications/${notificationId}/complete`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (socket) {
        socket.emit('notification:complete', { notificationId });
      }
    } catch (error) {
      console.error('Error completing notification:', error);
      toast.error('Failed to complete notification');
    }
  };

  const getPriorityColor = (priority) => {
    const colors = {
      low: '#10b981',
      medium: '#f59e0b',
      high: '#ef4444',
      urgent: '#dc2626'
    };
    return colors[priority] || colors.medium;
  };

  const value = {
    socket,
    connected,
    notifications,
    snoozeNotification,
    completeNotification
  };

  return (
    <SocketContext.Provider value={value}>
      {children}
    </SocketContext.Provider>
  );
};

// Notification Toast Component
const NotificationToast = ({ notification, onSnooze, onComplete }) => (
  <div className="max-w-sm">
    <div className="font-semibold">{notification.title}</div>
    <div className="text-sm mt-1">{notification.message}</div>
    <div className="flex space-x-2 mt-2">
      <button
        onClick={() => onSnooze(notification.id, 5)}
        className="text-xs bg-white bg-opacity-20 px-2 py-1 rounded hover:bg-opacity-30"
      >
        Snooze 5m
      </button>
      <button
        onClick={() => onSnooze(notification.id, 15)}
        className="text-xs bg-white bg-opacity-20 px-2 py-1 rounded hover:bg-opacity-30"
      >
        Snooze 15m
      </button>
      <button
        onClick={() => onComplete(notification.id)}
        className="text-xs bg-white bg-opacity-20 px-2 py-1 rounded hover:bg-opacity-30"
      >
        Complete
      </button>
    </div>
  </div>
);