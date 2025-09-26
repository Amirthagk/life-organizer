import React, { createContext, useContext, useEffect, useState, useRef } from 'react';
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

export const showNotification = (notification) => {
  // Browser notification
  if ('Notification' in window && Notification.permission === 'granted') {
    const browserNotification = new Notification(notification.title, {
      body: notification.message,
      icon: '/logo192.png',
      tag: notification-${notification.id},
      requireInteraction: notification.priority === 'urgent',
      data: { notificationId: notification.id }
    });

    if (notification.priority !== 'urgent') {
      setTimeout(() => {
        browserNotification.close();
      }, 8000);
    }
  }

  // Voice notification (NEW)
  if (user?.preferences?.notifications?.voice && 'speechSynthesis' in window) {
    playVoiceNotification(notification);
  }

  // Toast notification
  toast(
    <NotificationToast 
      notification={notification} 
      onSnooze={snoozeNotification}
      onComplete={completeNotification}
    />, 
    {
      duration: notification.priority === 'urgent' ? 0 : 10000,
      id: toast-${notification.id},
      style: {
        background: getPriorityColor(notification.priority),
        color: 'white',
        maxWidth: '400px'
      }
    }
  );
};


export const SocketProvider = ({ children }) => {
  const { user } = useAuth();
  const [socket, setSocket] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [connected, setConnected] = useState(false);
  
  // Use refs to track operations and prevent race conditions
  const completingNotifications = useRef(new Set());
  const processedNotifications = useRef(new Set());

  useEffect(() => {
    if (user) {
      const token = localStorage.getItem('token');
      const newSocket = io(process.env.REACT_APP_SERVER_URL || 'http://localhost:5000', {
        auth: { token },
        transports: ['websocket', 'polling']
      });

      newSocket.on('connect', () => {
        console.log('Connected to server');
        setConnected(true);
      });

      newSocket.on('disconnect', () => {
        console.log('Disconnected from server');
        setConnected(false);
      });

      // Handle new notifications with duplicate prevention
      newSocket.on('notification:new', (notification) => {
        console.log('Received notification:', notification);
        
        const notificationKey = `${notification.id}`;
        
        // Check if this notification is being completed or already processed
        if (completingNotifications.current.has(notificationKey) || 
            processedNotifications.current.has(notificationKey)) {
          console.log('Skipping duplicate notification:', notificationKey);
          return;
        }
        
        // Mark as processed
        processedNotifications.current.add(notificationKey);
        
        setNotifications(prev => {
          // Double-check for duplicates in state
          const exists = prev.some(n => n.id === notification.id);
          if (exists) {
            console.log('Notification already in state:', notification.id);
            return prev;
          }
          return [notification, ...prev];
        });
        
        showNotification(notification);
      });

      // Handle notification completion
      newSocket.on('notification:completed', (data) => {
        console.log('Notification completed:', data);
        
        setNotifications(prev => 
          prev.filter(n => n.id !== data.notificationId)
        );
        
        // Clean up tracking
        completingNotifications.current.delete(data.notificationId);
        processedNotifications.current.delete(data.notificationId);
        
        if (data.acknowledged) {
          toast.success('✅ Completed!', { id: data.notificationId });
        }
      });

      // Handle notification snooze
      newSocket.on('notification:snoozed', (data) => {
        console.log('Notification snoozed:', data);
        
        setNotifications(prev => 
          prev.filter(n => n.id !== data.notificationId)
        );
        
        processedNotifications.current.delete(data.notificationId);
        
        if (data.acknowledged) {
          const snoozedUntil = new Date(data.snoozedUntil || Date.now() + data.minutes * 60000);
          toast.success(`😴 Snoozed until ${snoozedUntil.toLocaleTimeString()}`, {
            id: data.notificationId
          });
        }
      });

      // Handle errors
      newSocket.on('notification:error', (data) => {
        console.error('Notification error:', data);
        completingNotifications.current.delete(data.notificationId);
        toast.error(`Error: ${data.error}`);
      });

      setSocket(newSocket);

      return () => {
        console.log('Cleaning up socket connection');
        newSocket.close();
      };
    }
  }, [user]);

  const showNotification = (notification) => {
    // Browser notification with unique tag
    if ('Notification' in window && Notification.permission === 'granted') {
      const browserNotification = new Notification(notification.title, {
        body: notification.message,
        icon: '/logo192.png',
        tag: `notification-${notification.id}`, // Unique tag prevents duplicates
        requireInteraction: notification.priority === 'urgent',
        data: { notificationId: notification.id }
      });

      // Auto-close after 8 seconds unless urgent
      if (notification.priority !== 'urgent') {
        setTimeout(() => {
          browserNotification.close();
        }, 8000);
      }
    }

    // Toast notification with unique ID
    toast(
      <NotificationToast 
        notification={notification} 
        onSnooze={snoozeNotification}
        onComplete={completeNotification}
      />, 
      {
        duration: notification.priority === 'urgent' ? 0 : 10000,
        id: `toast-${notification.id}`, // Unique ID prevents duplicate toasts
        style: {
          background: getPriorityColor(notification.priority),
          color: 'white',
          maxWidth: '400px'
        }
      }
    );
  };

  const completeNotification = async (notificationId) => {
    // Prevent double-completion
    if (completingNotifications.current.has(notificationId)) {
      console.log('Notification already being completed:', notificationId);
      return;
    }

    console.log('Completing notification:', notificationId);
    completingNotifications.current.add(notificationId);

    // Remove from UI immediately for better UX
    setNotifications(prev => prev.filter(n => n.id !== notificationId));
    toast.dismiss(`toast-${notificationId}`); // Dismiss the toast

    try {
      const token = localStorage.getItem('token');
      
      // Make API call
      const response = await fetch(`/api/notifications/${notificationId}/complete`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      // Emit socket event for real-time updates
      if (socket) {
        socket.emit('notification:complete', { notificationId });
      }

      console.log('Notification completed successfully:', notificationId);

    } catch (error) {
      console.error('Error completing notification:', error);
      toast.error('Failed to complete notification');
      
      // Remove from completing set on error
      completingNotifications.current.delete(notificationId);
      
      // Optionally re-add to notifications on error
      // setNotifications(prev => [notification, ...prev]);
    }
  };

  const snoozeNotification = async (notificationId, minutes = 5) => {
    console.log(`Snoozing notification ${notificationId} for ${minutes} minutes`);

    // Remove from UI immediately
    setNotifications(prev => prev.filter(n => n.id !== notificationId));
    toast.dismiss(`toast-${notificationId}`);

    try {
      const token = localStorage.getItem('token');
      
      const response = await fetch(`/api/notifications/${notificationId}/snooze`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ minutes })
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      if (socket) {
        socket.emit('notification:snooze', { notificationId, minutes });
      }

      console.log('Notification snoozed successfully:', notificationId);
      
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
  const [isProcessing, setIsProcessing] = useState(false);

  const handleComplete = async () => {
    if (isProcessing) return;
    setIsProcessing(true);
    
    try {
      await onComplete(notification.id);
    } finally {
      // Don't reset processing state as component will unmount
    }
  };

  const handleSnooze = async (minutes) => {
    if (isProcessing) return;
    setIsProcessing(true);
    
    try {
      await onSnooze(notification.id, minutes);
    } finally {
      // Don't reset processing state as component will unmount
    }
  };

  return (
    <div className="max-w-sm">
      <div className="font-semibold text-sm">{notification.title}</div>
      <div className="text-xs mt-1 opacity-90">{notification.message}</div>
      <div className="flex space-x-2 mt-3">
        <button
          onClick={() => handleSnooze(5)}
          disabled={isProcessing}
          className="text-xs bg-white bg-opacity-20 px-3 py-1 rounded hover:bg-opacity-30 transition-all disabled:opacity-50"
        >
          😴 5m
        </button>
        <button
          onClick={() => handleSnooze(15)}
          disabled={isProcessing}
          className="text-xs bg-white bg-opacity-20 px-3 py-1 rounded hover:bg-opacity-30 transition-all disabled:opacity-50"
        >
          ⏰ 15m
        </button>
        <button
          onClick={handleComplete}
          disabled={isProcessing}
          className="text-xs bg-white bg-opacity-20 px-3 py-1 rounded hover:bg-opacity-30 transition-all disabled:opacity-50"
        >
          {isProcessing ? '⏳' : '✅'} Done
        </button>
      </div>
    </div>
  );
};
