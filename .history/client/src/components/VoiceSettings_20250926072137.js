import React, { useState, useEffect } from 'react';
import { Volume2, VolumeX, Play, Settings } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';

const VoiceSettings = () => {
  const { user, updatePreferences } = useAuth();
  const [voiceEnabled, setVoiceEnabled] = useState(user?.preferences?.notifications?.voice || false);
  const [testText, setTestText] = useState('This is a test notification for your task reminder');
  const [voices, setVoices] = useState([]);
  const [selectedVoice, setSelectedVoice] = useState('');
  const [voiceRate, setVoiceRate] = useState(1);
  const [voiceVolume, setVoiceVolume] = useState(0.8);
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    // Load available voices
    const loadVoices = () => {
      const availableVoices = speechSynthesis.getVoices();
      console.log('Available voices:', availableVoices);
      setVoices(availableVoices);
      
      if (availableVoices.length > 0 && !selectedVoice) {
        // Try to find a default English voice
        const englishVoice = availableVoices.find(voice => 
          voice.lang.startsWith('en') && voice.default
        ) || availableVoices.find(voice => 
          voice.lang.startsWith('en')
        ) || availableVoices[0];
        
        setSelectedVoice(englishVoice.name);
      }
    };

    // Load voices immediately
    loadVoices();

    // Also load when voices change (some browsers load voices asynchronously)
    if (speechSynthesis.onvoiceschanged !== undefined) {
      speechSynthesis.onvoiceschanged = loadVoices;
    }

    // Cleanup
    return () => {
      if (speechSynthesis.onvoiceschanged !== undefined) {
        speechSynthesis.onvoiceschanged = null;
      }
    };
  }, [selectedVoice]);

  useEffect(() => {
    // Load user's voice preferences
    if (user?.preferences?.voiceSettings) {
      setSelectedVoice(user.preferences.voiceSettings.voice || '');
      setVoiceRate(user.preferences.voiceSettings.rate || 1);
      setVoiceVolume(user.preferences.voiceSettings.volume || 0.8);
    }
  }, [user]);

  const toggleVoice = async () => {
    const newVoiceEnabled = !voiceEnabled;
    setVoiceEnabled(newVoiceEnabled);
    
    if (newVoiceEnabled && !('speechSynthesis' in window)) {
      toast.error('Voice synthesis is not supported in this browser');
      setVoiceEnabled(false);
      return;
    }

    try {
      await updatePreferences({
        notifications: {
          ...user.preferences.notifications,
          voice: newVoiceEnabled
        }
      });
      
      toast.success(`Voice notifications ${newVoiceEnabled ? 'enabled' : 'disabled'}`);

      // Test voice when enabled
      if (newVoiceEnabled) {
        testVoice('Voice notifications enabled successfully!');
      }
    } catch (error) {
      console.error('Error updating voice preference:', error);
      toast.error('Failed to update voice settings');
      setVoiceEnabled(!newVoiceEnabled); // Revert on error
    }
  };

  const testVoice = (text = testText) => {
    if (!('speechSynthesis' in window)) {
      toast.error('Voice synthesis not supported in this browser');
      return;
    }

    if (isPlaying) {
      speechSynthesis.cancel();
      setIsPlaying(false);
      return;
    }

    try {
      // Stop any existing speech
      speechSynthesis.cancel();

      const utterance = new SpeechSynthesisUtterance(text);
      
      // Find and set the selected voice
      if (selectedVoice) {
        const voice = voices.find(v => v.name === selectedVoice);
        if (voice) {
          utterance.voice = voice;
        }
      }
      
      utterance.rate = voiceRate;
      utterance.volume = voiceVolume;

      utterance.onstart = () => {
        setIsPlaying(true);
        console.log('Speech started');
      };

      utterance.onend = () => {
        setIsPlaying(false);
        console.log('Speech ended');
      };

      utterance.onerror = (event) => {
        setIsPlaying(false);
        console.error('Speech error:', event);
        toast.error(`Voice error: ${event.error}`);
      };

      speechSynthesis.speak(utterance);
    } catch (error) {
      console.error('Error playing voice:', error);
      toast.error('Failed to play voice');
      setIsPlaying(false);
    }
  };

  const saveVoiceSettings = async () => {
    try {
      await updatePreferences({
        voiceSettings: {
          voice: selectedVoice,
          rate: voiceRate,
          volume: voiceVolume
        }
      });
      toast.success('Voice settings saved!');
    } catch (error) {
      console.error('Error saving voice settings:', error);
      toast.error('Failed to save voice settings');
    }
  };

  const stopSpeech = () => {
    speechSynthesis.cancel();
    setIsPlaying(false);
  };

  if (!('speechSynthesis' in window)) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-lg p-6 border border-gray-200 dark:border-gray-700">
        <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
          Voice Notifications
        </h3>
        <div className="p-4 bg-red-50 dark:bg-red-900/20 rounded-lg border border-red-200 dark:border-red-800">
          <p className="text-red-700 dark:text-red-300">
            Voice synthesis is not supported in this browser. Please use Chrome, Firefox, Safari, or Edge for voice notifications.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-gray-800 rounded-lg p-6 border border-gray-200 dark:border-gray-700">
      <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4 flex items-center">
        <Settings className="w-5 h-5 mr-2" />
        Voice Notifications
      </h3>

      <div className="space-y-6">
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

        {/* Voice Settings */}
        {voiceEnabled && (
          <div className="space-y-4">
            {/* Test Message */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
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
                  onClick={() => testVoice()}
                  disabled={isPlaying}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white rounded-md transition-colors flex items-center space-x-1"
                >
                  <Play className="w-4 h-4" />
                  <span>{isPlaying ? 'Playing...' : 'Test'}</span>
                </button>
                {isPlaying && (
                  <button
                    onClick={stopSpeech}
                    className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-md transition-colors"
                  >
                    Stop
                  </button>
                )}
              </div>
            </div>

            {/* Voice Selection */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Voice Selection ({voices.length} available)
              </label>
              <select 
                value={selectedVoice} 
                onChange={(e) => setSelectedVoice(e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 dark:bg-gray-700 dark:text-white"
              >
                {voices.length === 0 ? (
                  <option>Loading voices...</option>
                ) : (
                  voices.map((voice, index) => (
                    <option key={index} value={voice.name}>
                      {voice.name} ({voice.lang}) {voice.default ? '(Default)' : ''}
                    </option>
                  ))
                )}
              </select>
            </div>

            {/* Voice Rate */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Speech Rate: {voiceRate}x
              </label>
              <input
                type="range"
                min="0.5"
                max="2"
                step="0.1"
                value={voiceRate}
                onChange={(e) => setVoiceRate(parseFloat(e.target.value))}
                className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer dark:bg-gray-700"
              />
              <div className="flex justify-between text-xs text-gray-500 mt-1">
                <span>0.5x (Slow)</span>
                <span>1x (Normal)</span>
                <span>2x (Fast)</span>
              </div>
            </div>

            {/* Voice Volume */}
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">
                Volume: {Math.round(voiceVolume * 100)}%
              </label>
              <input
                type="range"
                min="0"
                max="1"
                step="0.1"
                value={voiceVolume}
                onChange={(e) => setVoiceVolume(parseFloat(e.target.value))}
                className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer dark:bg-gray-700"
              />
              <div className="flex justify-between text-xs text-gray-500 mt-1">
                <span>0% (Mute)</span>
                <span>50%</span>
                <span>100% (Max)</span>
              </div>
            </div>

            {/* Save Settings Button */}
            <div className="pt-4">
              <button
                onClick={saveVoiceSettings}
                className="w-full px-4 py-2 bg-green-600 hover:bg-green-700 text-white rounded-md transition-colors"
              >
                Save Voice Settings
              </button>
            </div>

            {/* Voice Info */}
            <div className="p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-200 dark:border-blue-800">
              <p className="text-sm text-blue-700 dark:text-blue-300">
                💡 Voice notifications will use these settings for all task and event reminders. 
                You can test different voices and speeds to find what works best for you.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default VoiceSettings;