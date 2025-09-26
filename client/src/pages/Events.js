import React, { useState, useEffect } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { Plus, Calendar, Clock, Trash2, Edit3, X, Bell } from 'lucide-react';

const Events = () => {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingEvent, setEditingEvent] = useState(null);
  const [newEvent, setNewEvent] = useState({
    title: '',
    description: '',
    date: '',
    time: ''
  });

  useEffect(() => {
    fetchEvents();
  }, []);

  const fetchEvents = async () => {
    try {
      const response = await axios.get('/api/events');
      setEvents(response.data || []);
    } catch (error) {
      console.error('Error fetching events:', error);
      toast.error('Failed to fetch events');
      setEvents([]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      // Combine date and time into a single datetime
      const dateTime = new Date(`${newEvent.date}T${newEvent.time || '00:00'}`);
      
      if (isNaN(dateTime.getTime())) {
        toast.error('Please provide a valid date and time');
        return;
      }

      const eventData = {
        title: newEvent.title.trim(),
        description: newEvent.description.trim(),
        date: dateTime.toISOString(),
        reminders: [{ time: '1day', sent: false }]
      };

      console.log('Submitting event data:', eventData);

      if (editingEvent) {
        const response = await axios.patch(`/api/events/${editingEvent._id}`, eventData);
        setEvents(events.map(event => 
          event._id === editingEvent._id ? response.data : event
        ));
        toast.success('Event updated successfully');
      } else {
        const response = await axios.post('/api/events', eventData);
        setEvents([response.data, ...events]);
        toast.success('Event created successfully');
      }
      resetForm();
    } catch (error) {
      console.error('Event submit error:', error);
      const errorMessage = error.response?.data?.message || 'Failed to save event';
      toast.error(errorMessage);
    }
  };

  const resetForm = () => {
    setNewEvent({
      title: '',
      description: '',
      date: '',
      time: ''
    });
    setShowAddForm(false);
    setEditingEvent(null);
  };

  const handleEdit = (event) => {
    try {
      const eventDate = new Date(event.date);
      
      if (isNaN(eventDate.getTime())) {
        toast.error('Invalid event date');
        return;
      }

      setEditingEvent(event);
      setNewEvent({
        title: event.title,
        description: event.description || '',
        date: eventDate.toISOString().split('T')[0], // YYYY-MM-DD
        time: eventDate.toTimeString().slice(0, 5)    // HH:MM
      });
      setShowAddForm(true);
    } catch (error) {
      console.error('Error editing event:', error);
      toast.error('Failed to edit event');
    }
  };

  const deleteEvent = async (eventId) => {
    if (window.confirm('Are you sure you want to delete this event?')) {
      try {
        await axios.delete(`/api/events/${eventId}`);
        setEvents(events.filter(event => event._id !== eventId));
        toast.success('Event deleted successfully');
      } catch (error) {
        console.error('Error deleting event:', error);
        toast.error('Failed to delete event');
      }
    }
  };

  const formatDateTime = (dateString) => {
    try {
      const date = new Date(dateString);
      
      if (isNaN(date.getTime())) {
        return { date: 'Invalid Date', time: 'Invalid Time' };
      }

      return {
        date: date.toLocaleDateString('en-US', {
          weekday: 'long',
          year: 'numeric',
          month: 'long',
          day: 'numeric'
        }),
        time: date.toLocaleTimeString('en-US', {
          hour: '2-digit',
          minute: '2-digit',
          hour12: true
        })
      };
    } catch (error) {
      console.error('Date formatting error:', error);
      return { date: 'Invalid Date', time: 'Invalid Time' };
    }
  };

  const isUpcoming = (dateString) => {
    try {
      const eventDate = new Date(dateString);
      const now = new Date();
      return eventDate.getTime() > now.getTime();
    } catch (error) {
      return false;
    }
  };

  const sortedEvents = events.sort((a, b) => {
    const dateA = new Date(a.date);
    const dateB = new Date(b.date);
    return dateB.getTime() - dateA.getTime(); // Most recent first
  });

  const upcomingEvents = sortedEvents.filter(event => isUpcoming(event.date));
  const pastEvents = sortedEvents.filter(event => !isUpcoming(event.date));

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Events</h1>
          <p className="text-gray-600 dark:text-gray-400">Keep track of your important events and appointments</p>
        </div>
        <button
          onClick={() => setShowAddForm(true)}
          className="bg-primary-600 hover:bg-primary-700 text-white px-4 py-2 rounded-lg flex items-center space-x-2 transition-colors"
        >
          <Plus className="w-5 h-5" />
          <span>Add Event</span>
        </button>
      </div>

      {/* Add/Edit Event Form */}
      {showAddForm && (
        <div className="bg-white dark:bg-gray-800 rounded-lg shadow-lg border border-gray-200 dark:border-gray-700 p-6">
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
              {editingEvent ? 'Edit Event' : 'Add New Event'}
            </h3>
            <button
              onClick={resetForm}
              className="text-gray-400 hover:text-gray-600 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Event Title *
              </label>
              <input
                type="text"
                required
                value={newEvent.title}
                onChange={(e) => setNewEvent({ ...newEvent, title: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500 dark:bg-gray-700 dark:text-white"
                placeholder="Enter event title"
              />
            </div>
            
            <div>
              <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Description
              </label>
              <textarea
                value={newEvent.description}
                onChange={(e) => setNewEvent({ ...newEvent, description: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500 dark:bg-gray-700 dark:text-white"
                rows="3"
                placeholder="Enter event description (optional)"
              />
            </div>
            
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Date *
                </label>
                <input
                  type="date"
                  required
                  value={newEvent.date}
                  onChange={(e) => setNewEvent({ ...newEvent, date: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500 dark:bg-gray-700 dark:text-white"
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                  Time
                </label>
                <input
                  type="time"
                  value={newEvent.time}
                  onChange={(e) => setNewEvent({ ...newEvent, time: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-md focus:outline-none focus:ring-2 focus:ring-primary-500 dark:bg-gray-700 dark:text-white"
                />
              </div>
            </div>
            
            <div className="flex space-x-3 pt-4">
              <button
                type="submit"
                className="bg-primary-600 hover:bg-primary-700 text-white px-6 py-2 rounded-md transition-colors"
              >
                {editingEvent ? 'Update Event' : 'Create Event'}
              </button>
              <button
                type="button"
                onClick={resetForm}
                className="bg-gray-200 hover:bg-gray-300 dark:bg-gray-600 dark:hover:bg-gray-500 text-gray-800 dark:text-gray-200 px-6 py-2 rounded-md transition-colors"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Upcoming Events */}
      <div>
        <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-4">Upcoming Events</h2>
        {upcomingEvents.length === 0 ? (
          <div className="text-center py-8 bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700">
            <Calendar className="w-12 h-12 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-600 dark:text-gray-400">No upcoming events</p>
          </div>
        ) : (
          <div className="space-y-3">
            {upcomingEvents.map((event) => {
              const { date, time } = formatDateTime(event.date);
              return (
                <EventCard
                  key={event._id}
                  event={event}
                  date={date}
                  time={time}
                  isUpcoming={true}
                  onEdit={handleEdit}
                  onDelete={deleteEvent}
                />
              );
            })}
          </div>
        )}
      </div>

      {/* Past Events */}
      <div>
        <h2 className="text-xl font-semibold text-gray-900 dark:text-white mb-4">Past Events</h2>
        {pastEvents.length === 0 ? (
          <div className="text-center py-8 bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700">
            <p className="text-gray-600 dark:text-gray-400">No past events</p>
          </div>
        ) : (
          <div className="space-y-3">
            {pastEvents.map((event) => {
              const { date, time } = formatDateTime(event.date);
              return (
                <EventCard
                  key={event._id}
                  event={event}
                  date={date}
                  time={time}
                  isUpcoming={false}
                  onEdit={handleEdit}
                  onDelete={deleteEvent}
                />
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

// Event Card Component
const EventCard = ({ event, date, time, isUpcoming, onEdit, onDelete }) => {
  return (
    <div className={`bg-white dark:bg-gray-800 rounded-lg shadow-sm border p-4 transition-all hover:shadow-md ${
      isUpcoming 
        ? 'border-primary-200 dark:border-primary-800 bg-gradient-to-r from-primary-50 to-white dark:from-primary-900/20 dark:to-gray-800' 
        : 'border-gray-200 dark:border-gray-700'
    }`}>
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <div className="flex items-start space-x-3">
            {isUpcoming && <Bell className="w-5 h-5 text-primary-500 mt-1 flex-shrink-0" />}
            <div className="flex-1">
              <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-2">
                {event.title}
              </h3>
              
              {event.description && (
                <p className="text-gray-600 dark:text-gray-400 text-sm mb-3 line-clamp-2">
                  {event.description}
                </p>
              )}
              
              <div className="flex items-center space-x-4 mb-2">
                <div className="flex items-center space-x-2">
                  <Calendar className="w-4 h-4 text-gray-400 flex-shrink-0" />
                  <span className="text-sm text-gray-600 dark:text-gray-400">
                    {date}
                  </span>
                </div>
                
                <div className="flex items-center space-x-2">
                  <Clock className="w-4 h-4 text-gray-400 flex-shrink-0" />
                  <span className="text-sm text-gray-600 dark:text-gray-400">
                    {time}
                  </span>
                </div>
              </div>
              
              <div className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium">
                {isUpcoming ? (
                  <span className="bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300">
                    📅 Upcoming
                  </span>
                ) : (
                  <span className="bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-300">
                    ✅ Past Event
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
        
        <div className="flex items-center space-x-2 ml-4">
          <button
            onClick={() => onEdit(event)}
            className="text-gray-400 hover:text-primary-600 p-2 rounded-md hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
            title="Edit event"
          >
            <Edit3 className="w-4 h-4" />
          </button>
          <button
            onClick={() => onDelete(event._id)}
            className="text-gray-400 hover:text-red-600 p-2 rounded-md hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
            title="Delete event"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default Events;