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

export const SocketProvider = ({ children }) => {
  const { user } = useAuth();
  const [socket, setSocket] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [connected, setConnected] = useState(false);

  // Track state to avoid race conditions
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

      // Handle new notifications
      newSocket.on('notification:new', (notification) => {
        console.log('Received notification:', notification);
        const notificationKey = `${notification.id}`;

        if (completingNotifications.current.has(notificationKey) ||
            processedNotifications.current.has(notificationKey)) {
          console.log('Skipping duplicate notification:', notificationKey);
          return;
        }

        processedNotifications.current.add(notificationKey);

        setNotifications(prev => {
          if (prev.some(n => n.id === notification.id)) {
            return prev;
          }
          return [notification, ...prev];
        });

        showNotification(notification);
      });

      // Handle notification completion
      newSocket.on('notification:completed', (data) => {
        setNotifications(prev => prev.filter(n => n.id !== data.notificationId));
        completingNotifications.current.delete(data.notificationId);
        processedNotifications.current.delete(data.notificationId);
        if (data.acknowledged) {
          toast.success('✅ Completed!', { id: data.notificationId });
        }
      });

      // Handle notification snooze
      newSocket.on('notification:snoozed', (data) => {
        setNotifications(prev => prev.filter(n => n.id !== data.notificationId));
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
        completingNotifications.current.delete(data.notificationId);
        toast.error(`Error: ${data.error}`);
      });

      setSocket(newSocket);
      return () => newSocket.close();
    }
  }, [user]);

  // 🔊 Play voice notification if enabled
  const playVoiceNotification = (notification) => {
    try {
      speechSynthesis.cancel(); // stop any existing speech
      const text = `${notification.title}. ${notification.message}`;
      const utterance = new SpeechSynthesisUtterance(text);

      if (user?.preferences?.voiceSettings) {
        const { voice, rate, volume } = user.preferences.voiceSettings;
        const voices = speechSynthesis.getVoices();
        const selectedVoice = voices.find(v => v.name === voice);
        if (selectedVoice) utterance.voice = selectedVoice;
        utterance.rate = rate || 1;
        utterance.volume = volume || 0.8;
      }

      speechSynthesis.speak(utterance);
    } catch (error) {
      console.error('Voice notification error:', error);
    }
  };

  // Unified showNotification (only inside provider now)
  const showNotification = (notification) => {
    // Browser notification
    if ('Notification' in window && Notification.permission === 'granted') {
      const browserNotification = new Notification(notification.title, {
        body: notification.message,
        icon: '/logo192.png',
        tag: `notification-${notification.id}`,
        requireInteraction: notification.priority === 'urgent',
        data: { notificationId: notification.id }
      });
      if (notification.priority !== 'urgent') {
        setTimeout(() => browserNotification.close(), 8000);
      }
    }

    // Voice notification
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
        id: `toast-${notification.id}`,
        style: {
          background: getPriorityColor(notification.priority),
          color: 'white',
          maxWidth: '400px'
        }
      }
    );
  };

  const completeNotification = async (notificationId) => {
    if (completingNotifications.current.has(notificationId)) return;
    completingNotifications.current.add(notificationId);
    setNotifications(prev => prev.filter(n => n.id !== notificationId));
    toast.dismiss(`toast-${notificationId}`);

    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`/api/notifications/${notificationId}/complete`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        }
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      if (socket) socket.emit('notification:complete', { notificationId });
    } catch (error) {
      console.error('Complete failed:', error);
      toast.error('Failed to complete notification');
      completingNotifications.current.delete(notificationId);
    }
  };

  const snoozeNotification = async (notificationId, minutes = 5) => {
    setNotifications(prev => prev.filter(n => n.id !== notificationId));
    toast.dismiss(`toast-${notificationId}`);
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`/api/notifications/${notificationId}/snooze`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ minutes })
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      if (socket) socket.emit('notification:snooze', { notificationId, minutes });
    } catch (error) {
      console.error('Snooze failed:', error);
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

  return (
    <SocketContext.Provider value={{ socket, connected, notifications, snoozeNotification, completeNotification }}>
      {children}
    </SocketContext.Provider>
  );
};

// 🔔 Toast Component
const NotificationToast = ({ notification, onSnooze, onComplete }) => {
  const [isProcessing, setIsProcessing] = useState(false);

  return (
    <div className="max-w-sm">
      <div className="font-semibold text-sm">{notification.title}</div>
      <div className="text-xs mt-1 opacity-90">{notification.message}</div>
      <div className="flex space-x-2 mt-3">
        <button
          onClick={() => onSnooze(notification.id, 5)}
          disabled={isProcessing}
          className="text-xs bg-white bg-opacity-20 px-3 py-1 rounded"
        >
          😴 5m
        </button>
        <button
          onClick={() => onSnooze(notification.id, 15)}
          disabled={isProcessing}
          className="text-xs bg-white bg-opacity-20 px-3 py-1 rounded"
        >
          ⏰ 15m
        </button>
        <button
          onClick={() => onComplete(notification.id)}
          disabled={isProcessing}
          className="text-xs bg-white bg-opacity-20 px-3 py-1 rounded"
        >
          ✅ Done
        </button>
      </div>
    </div>
  );
};
