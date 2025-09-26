import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import VoiceSettings from '../components/VoiceSettings';
import { Bell, Clock, Users, Zap } from 'lucide-react';
import toast from 'react-hot-toast';

const Settings = () => {
  const { user, updatePreferences } = useAuth();
  const [settings, setSettings] = useState({
    notifications: user?.preferences?.notifications || {},
    alertSettings: user?.preferences?.alertSettings || {
      repeatInterval: 5,
      maxRepeats: 3,
      snoozeOptions: [5, 10, 15, 30, 60]
    }
  });

  const handleNotificationChange = (key, value) => {
    const newNotifications = { ...settings.notifications, [key]: value };
    setSettings({ ...settings, notifications: newNotifications });
    updatePreferences({ notifications: newNotifications });
  };

  const handleAlertSettingChange = (key, value) => {
    const newAlertSettings = { ...settings.alertSettings, [key]: value };
    setSettings({ ...settings, alertSettings: newAlertSettings });
    updatePreferences({ alertSettings: newAlertSettings });
    toast.success('Settings updated');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Settings</h1>
        <p className="text-gray-600 dark:text-gray-400">Customize your notification preferences</p>
      </div>

      {/* Notification Preferences */}
      <div className="bg-white dark:bg-gray-800 rounded-lg p-6 border border-gray-200 dark:border-gray-700">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4 flex items-center">
          <Bell className="w-5 h-5 mr-2" />
          Notification Channels
        </h3>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[
            { key: 'email', label: 'Email Notifications', icon: '📧' },
            { key: 'sms', label: 'SMS Notifications', icon: '📱' },
            { key: 'browser', label: 'Browser Notifications', icon: '🔔' },
            { key: 'sound', label: 'Sound Alerts', icon: '🔊' }
          ].map(({ key, label, icon }) => (
            <div key={key} className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-700 rounded-lg">
              <div className="flex items-center space-x-3">
                <span className="text-xl">{icon}</span>
                <span className="font-medium text-gray-900 dark:text-white">{label}</span>
              </div>
              <button
                onClick={() => handleNotificationChange(key, !settings.notifications[key])}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                  settings.notifications[key] ? 'bg-blue-600' : 'bg-gray-300 dark:bg-gray-600'
                }`}
              >
                <span
                  className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                    settings.notifications[key] ? 'translate-x-6' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Alert Settings */}
      <div className="bg-white dark:bg-gray-800 rounded-lg p-6 border border-gray-200 dark:border-gray-700">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4 flex items-center">
          <Clock className="w-5 h-5 mr-2" />
          Alert Behavior
        </h3>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Repeat Interval (minutes)
            </label>
            <select
              value={settings.alertSettings.repeatInterval}
              onChange={(e) => handleAlertSettingChange('repeatInterval', parseInt(e.target.value))}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
            >
              {[1, 2, 5, 10, 15, 30].map(minutes => (
                <option key={minutes} value={minutes}>{minutes} minute{minutes !== 1 ? 's' : ''}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
              Maximum Repeats
            </label>
            <select
              value={settings.alertSettings.maxRepeats}
              onChange={(e) => handleAlertSettingChange('maxRepeats', parseInt(e.target.value))}
              className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
            >
              {[1, 2, 3, 5, 10].map(count => (
                <option key={count} value={count}>{count} time{count !== 1 ? 's' : ''}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Voice Settings */}
      <VoiceSettings />

      {/* Advanced Features */}
      <div className="bg-white dark:bg-gray-800 rounded-lg p-6 border border-gray-200 dark:border-gray-700">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4 flex items-center">
          <Zap className="w-5 h-5 mr-2" />
          Advanced Features
        </h3>
        
        <div className="space-y-4">
          <div className="p-4 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-800">
            <h4 className="font-medium text-blue-900 dark:text-blue-300 mb-2">Real-time Sync</h4>
            <p className="text-sm text-blue-700 dark:text-blue-300">
              Your tasks and notifications sync across all your devices in real-time.
            </p>
          </div>
          
          <div className="p-4 bg-green-50 dark:bg-green-900/20 rounded-lg border border-green-200 dark:border-green-800">
            <h4 className="font-medium text-green-900 dark:text-green-300 mb-2">Smart Notifications</h4>
            <p className="text-sm text-green-700 dark:text-green-300">
              Notifications automatically stop when tasks are completed and can be snoozed for later.
            </p>
          </div>
          
          <div className="p-4 bg-purple-50 dark:bg-purple-900/20 rounded-lg border border-purple-200 dark:border-purple-800">
            <h4 className="font-medium text-purple-900 dark:text-purple-300 mb-2">Voice Alerts</h4>
            <p className="text-sm text-purple-700 dark:text-purple-300">
              Get spoken notifications for important tasks and events using text-to-speech.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Settings;