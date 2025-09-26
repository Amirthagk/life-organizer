import React, { useState, useEffect } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { Plus, Trash2 } from 'lucide-react';

const Habits = ({ onUpdateRecentActivity }) => {
  const [habits, setHabits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newHabit, setNewHabit] = useState({
    name: '',
    description: '',
    frequency: 'daily',
    targetCount: 1
  });

  useEffect(() => {
    fetchHabits();
  }, []);

  const fetchHabits = async () => {
    try {
      setLoading(true);
      const response = await axios.get('/api/habits'); 
      setHabits(response.data);
    } catch (error) {
      console.error(error);
      toast.error('Failed to fetch habits');
    } finally {
      setLoading(false);
    }
  };

  const handleAddHabit = async (e) => {
    e.preventDefault();
    try {
      const response = await axios.post('/api/habits', newHabit);
      setHabits([...habits, response.data]);
      toast.success('Habit added successfully!');
      setNewHabit({ name: '', description: '', frequency: 'daily', targetCount: 1 });
      setShowAddForm(false);

      if (onUpdateRecentActivity) {
        onUpdateRecentActivity({
          type: 'habit',
          title: `New Habit: ${response.data.name}`,
          date: response.data.createdAt
        });
      }
    } catch (error) {
      console.error(error);
      toast.error('Failed to add habit');
    }
  };

  const handleDeleteHabit = async (habitId) => {
    try {
      await axios.delete(`/api/habits/${habitId}`);
      setHabits(habits.filter(h => h._id !== habitId));
      toast.success('Habit deleted!');
    } catch (error) {
      console.error(error);
      toast.error('Failed to delete habit');
    }
  };

  const handleCompleteHabit = async (habitId) => {
    try {
      const res = await axios.post(`/api/habits/${habitId}/complete`);
      setHabits(habits.map(h => h._id === habitId ? res.data : h));
      toast.success('Habit marked as done today!');

      if (onUpdateRecentActivity) {
        onUpdateRecentActivity({
          type: 'habit',
          title: `Completed Habit: ${res.data.name}`,
          date: new Date()
        });
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to mark habit done');
    }
  };

  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-4">
        <h1 className="text-2xl font-bold">My Habits</h1>
        <button
          onClick={() => setShowAddForm(!showAddForm)}
          className="flex items-center gap-2 bg-blue-500 text-white px-4 py-2 rounded"
        >
          <Plus size={16} /> Add Habit
        </button>
      </div>

      {showAddForm && (
        <form onSubmit={handleAddHabit} className="mb-4 space-y-2">
          <input
            type="text"
            placeholder="Habit Name"
            value={newHabit.name}
            onChange={(e) => setNewHabit({ ...newHabit, name: e.target.value })}
            className="border p-2 rounded w-full"
            required
          />
          <input
            type="text"
            placeholder="Description"
            value={newHabit.description}
            onChange={(e) => setNewHabit({ ...newHabit, description: e.target.value })}
            className="border p-2 rounded w-full"
          />
          <select
            value={newHabit.frequency}
            onChange={(e) => setNewHabit({ ...newHabit, frequency: e.target.value })}
            className="border p-2 rounded w-full"
          >
            <option value="daily">Daily</option>
            <option value="weekly">Weekly</option>
            <option value="monthly">Monthly</option>
          </select>
          <input
            type="number"
            min={1}
            value={newHabit.targetCount}
            onChange={(e) => setNewHabit({ ...newHabit, targetCount: e.target.value })}
            className="border p-2 rounded w-full"
            required
          />
          <button type="submit" className="bg-green-500 text-white px-4 py-2 rounded">Add</button>
        </form>
      )}

      {loading ? (
        <p>Loading habits...</p>
      ) : (
        <ul className="space-y-2">
          {habits.map(habit => {
            const doneToday = habit.completions.some(
              c => new Date(c.date).toDateString() === new Date().toDateString()
            );

            return (
              <li
                key={habit._id}
                className={`flex justify-between items-center border rounded p-2 transition-colors ${
                  doneToday ? 'bg-green-100 border-green-300' : 'bg-white border-gray-300'
                }`}
              >
                <div>
                  <h2 className={`font-semibold ${doneToday ? 'line-through text-gray-500' : 'text-gray-900'}`}>
                    {habit.name}
                  </h2>
                  <p className={`text-sm ${doneToday ? 'text-gray-500' : 'text-gray-700'}`}>
                    {habit.description}
                  </p>
                  <p className={`text-xs ${doneToday ? 'text-gray-500' : 'text-gray-500'}`}>
                    {habit.frequency} - Target: {habit.targetCount}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleCompleteHabit(habit._id)}
                    className={`w-5 h-5 flex items-center justify-center rounded border-2 transition-colors ${
                      doneToday
                        ? 'bg-green-500 border-green-500 text-white'
                        : 'border-gray-300 hover:border-green-500'
                    }`}
                  >
                    {doneToday && (
                      <svg
                        className="w-3 h-3 text-white"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                        xmlns="http://www.w3.org/2000/svg"
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                      </svg>
                    )}
                  </button>
                  <button
                    onClick={() => handleDeleteHabit(habit._id)}
                    className="text-red-500 hover:text-red-700"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
};

export default Habits;
