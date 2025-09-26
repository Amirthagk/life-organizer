import React, { createContext, useContext, useEffect, useState } from 'react';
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
  const [completingNotifications, setCompletingNotifications] = useState(new Set()); // NEW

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
        // Check if this notification is being completed
        if (completingNotifications.has(notification.id)) {
          return;
        }
        
        setNotifications(prev => {
          // Prevent duplicates
          const exists = prev.some(n => n.id === notification.id);
          if (exists) return prev;
          return [notification, ...prev];
        });
        showNotification(notification);
      });

      // Handle notification updates
      newSocket.on('notification:completed', (data) => {
        console.log('Notification completed:', data);
        setNotifications(prev => 
          prev.filter(n => n.id !== data.notificationId)
        );
        setCompletingNotifications(prev => {
          const newSet = new Set(prev);
          newSet.delete(data.notificationId);
          return newSet;
        });
        if (data.acknowledged) {
          toast.success('✅ Task completed!');
        }
      });

      newSocket.on('notification:snoozed', (data) => {
        setNotifications(prev => 
          prev.filter(n => n.id !== data.notificationId)
        );
        toast.success(😴 Snoozed until ${new Date(data.snoozedUntil).toLocaleTimeString()});
      });

      setSocket(newSocket);

      return () => {
        newSocket.close();
      };
    }
  }, [user, completingNotifications]);

  const showNotification = (notification) => {
    // Browser notification
    if ('Notification' in window && Notification.permission === 'granted') {
      const browserNotification = new Notification(notification.title, {
        body: notification.message,
        icon: '/logo192.png',
        tag: notification.id, // This prevents duplicate browser notifications
        requireInteraction: notification.priority === 'urgent'
      });

      // Auto-close after 5 seconds unless urgent
      if (notification.priority !== 'urgent') {
        setTimeout(() => {
          browserNotification.close();
        }, 5000);
      }
    }

    // Toast notification with actions
    toast(
      <NotificationToast 
        notification={notification} 
        onSnooze={snoozeNotification}
        onComplete={completeNotification}
      />, 
      {
        duration: notification.priority === 'urgent' ? 0 : 8000,
        id: notification.id, // Prevent duplicate toasts
        style: {
          background: getPriorityColor(notification.priority),
          color: 'white'
        }
      }
    );
  };

  const completeNotification = async (notificationId) => {
    // Immediately mark as completing to prevent duplicates
    setCompletingNotifications(prev => new Set([...prev, notificationId]));

    try {
      const token = localStorage.getItem('token');
      
      // Make API call
      const response = await fetch(/api/notifications/${notificationId}/complete, {
        method: 'PATCH',
        headers: {
          'Authorization': Bearer ${token},
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error('Failed to complete notification');
      }

      // Emit socket event
      if (socket) {
        socket.emit('notification:complete', { notificationId });
      }

      // Remove from local state immediately
      setNotifications(prev => prev.filter(n => n.id !== notificationId));

    } catch (error) {
      console.error('Error completing notification:', error);
      toast.error('Failed to complete notification');
      
      // Remove from completing set if failed
      setCompletingNotifications(prev => {
        const newSet = new Set(prev);
        newSet.delete(notificationId);
        return newSet;
      });
    }
  };

  const snoozeNotification = async (notificationId, minutes = 5) => {
    try {
      const token = localStorage.getItem('token');
      
      const response = await fetch(/api/notifications/${notificationId}/snooze, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': Bearer ${token}
        },
        body: JSON.stringify({ minutes })
      });

      if (!response.ok) {
        throw new Error('Failed to snooze notification');
      }

      if (socket) {
        socket.emit('notification:snooze', { notificationId, minutes });
      }

      // Remove from local state
      setNotifications(prev => prev.filter(n => n.id !== notificationId));
      
    } catch (error) {
      console.error('Error snoozing notification:', error);
      toast.error('Failed to snooze notification');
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

// Enhanced Notification Toast Component
const NotificationToast = ({ notification, onSnooze, onComplete }) => {
  const [isCompleting, setIsCompleting] = useState(false);

  const handleComplete = async () => {
    if (isCompleting) return; // Prevent double-clicks
    setIsCompleting(true);
    await onComplete(notification.id);
  };

  return (
    <div className="max-w-sm">
      <div className="font-semibold">{notification.title}</div>
      <div className="text-sm mt-1">{notification.message}</div>
      <div className="flex space-x-2 mt-3">
        <button
          onClick={() => onSnooze(notification.id, 5)}
          className="text-xs bg-white bg-opacity-20 px-3 py-1 rounded hover:bg-opacity-30 transition-all"
        >
          😴 5m
        </button>
        <button
          onClick={() => onSnooze(notification.id, 15)}
          className="text-xs bg-white bg-opacity-20 px-3 py-1 rounded hover:bg-opacity-30 transition-all"
        >
          ⏰ 15m
        </button>
        <button
          onClick={handleComplete}
          disabled={isCompleting}
          className={`text-xs bg-white bg-opacity-20 px-3 py-1 rounded hover:bg-opacity-30 transition-all ${
            isCompleting ? 'opacity-50 cursor-not-allowed' : ''
          }`}
        >
          {isCompleting ? '⏳' : '✅'} Done
        </button>
      </div>
    </div>
  );
};