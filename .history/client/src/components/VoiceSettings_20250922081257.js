import React, { useState } from 'react';
import { Volume2, VolumeX, Play } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';

const VoiceSettings = () => {
  const { user, updatePreferences } = useAuth();
  const [voiceEnabled, setVoiceEnabled] = useState(user?.preferences?.notifications?.voice || false);
  const [testText, setTestText] = useState('This is a test notification');

  const toggleVoice = async () => {
    const newVoiceEnabled = !voiceEnabled;
    setVoiceEnabled(newVoiceEnabled);
    
    await updatePreferences({
      notifications: {
        ...user.preferences.notifications,
        voice: newVoiceEnabled
      }
    });
    
    toast.success(`Voice notifications ${newVoiceEnabled ? 'enabled' : 'disabled'}`);
  };

  const testVoice = () => {
    if ('speechSynthesis' in window) {
      const utterance = new SpeechSynthesisUtterance(testText);
      utterance.rate = 1;
      utterance.volume = 0.8;
      speechSynthesis.speak(utterance);
    } else {
      toast.error('Voice synthesis not supported in this browser');
    }
  };

  const getAvailableVoices = () => {
    if ('speechSynthesis' in window) {
      return speechSynthesis.getVoices();
    }
    return [];
  };

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg p-6 border border-gray-200 dark:border-gray-700">
      <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
        Voice Notifications
      </h3>

      <div className="space-y-4">
        {/* Enable/Disable Voice */}
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            {voiceEnabled ? (
              <Volume2 className="w-5 h-5 text-green-500" />
            ) : (
              <VolumeX className="w-5 h-5 text-gray-400" />
            )}
            <span className="text-sm font-medium text-gray-900 dark:text-white">
              Enable Voice Notifications
            </span>
          </div>
          <button
            onClick={toggleVoice}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
              voiceEnabled ? 'bg-blue-600' : 'bg-gray-300 dark:bg-gray-600'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                voiceEnabled ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {/* Test Voice */}
        {voiceEnabled && (
          <div className="space-y-3">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Test Message
              </label>
              <div className="flex space-x-2">
                <input
                  type="text"
                  value={testText}
                  onChange={(e) => setTestText(e.target.value)}
                  className="flex-1 px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
                  placeholder="Enter test message"
                />
                <button
                  onClick={testVoice}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-md transition-colors flex items-center space-x-1"
                >
                  <Play className="w-4 h-4" />
                  <span>Test</span>
                </button>
              </div>
            </div>

            {/* Voice Selection */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Voice Selection
              </label>
              <select className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white">
                {getAvailableVoices().map((voice, index) => (
                  <option key={index} value={voice.name}>
                    {voice.name} ({voice.lang})
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default VoiceSettings;