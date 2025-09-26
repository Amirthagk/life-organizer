  import React, { useState, useEffect } from 'react';
  import { NavLink } from 'react-router-dom'; 
  import axios from 'axios';
  import { CheckSquare, BookOpen, Target, Calendar as CalendarIcon } from 'lucide-react';
  import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

  const Dashboard = () => {
    const [stats, setStats] = useState({
      tasks: { total: 0, completed: 0, pending: 0, overdue: 0 },
      habits: { total: 0, completedToday: 0, longestStreak: 0 },
      diary: { totalEntries: 0, thisWeek: 0 },
      events: { upcoming: 0, today: 0 }
    });
    const [recentActivity, setRecentActivity] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
      fetchDashboardData();
    }, []);

    const fetchDashboardData = async () => {
      try {
        setLoading(true);
        
        // Fetch data from all endpoints
        const [tasksRes, habitsRes, diaryRes, eventsRes] = await Promise.all([
          axios.get('/api/tasks'),
          axios.get('/api/habits'),
          axios.get('/api/diary?limit=5'),
          axios.get('/api/events')
        ]);

        // Calculate task stats
        const tasks = tasksRes.data;
        const now = new Date();
        const taskStats = {
          total: tasks.length,
          completed: tasks.filter(t => t.status === 'completed').length,
          pending: tasks.filter(t => t.status === 'pending').length,
          overdue: tasks.filter(t => t.status === 'pending' && new Date(t.dueDate) < now).length
        };

        // Calculate habit stats
        const habits = habitsRes.data;
        const today = new Date().toDateString();
        const habitStats = {
          total: habits.length,
          completedToday: habits.filter(h => 
            h.completions.some(c => new Date(c.date).toDateString() === today)
          ).length,
          longestStreak: Math.max(...habits.map(h => h.streak.longest), 0)
        };

        // Calculate diary stats
        const diary = diaryRes.data.entries || [];
        const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
        const diaryStats = {
          totalEntries: diaryRes.data.pagination?.total || 0,
          thisWeek: diary.filter(d => new Date(d.createdAt) > weekAgo).length
        };

        // Calculate event stats
        const events = eventsRes.data;
        const todayStart = new Date();
        todayStart.setHours(0, 0, 0, 0);
        const todayEnd = new Date();
        todayEnd.setHours(23, 59, 59, 999);
        
        const eventStats = {
          upcoming: events.filter(e => new Date(e.date) > now).length,
          today: events.filter(e => {
            const eventDate = new Date(e.date);
            return eventDate >= todayStart && eventDate <= todayEnd;
          }).length
        };

        setStats({
          tasks: taskStats,
          habits: habitStats,
          diary: diaryStats,
          events: eventStats
        });

        // Set recent activity (combine recent items from all categories)
        const recentItems = [
          ...diary.slice(0, 3).map(d => ({
            type: 'diary',
            title: d.title,
            date: d.createdAt,
            icon: BookOpen
          })),
          ...tasks.filter(t => t.status === 'completed')
            .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
            .slice(0, 2)
            .map(t => ({
              type: 'task',
              title: `Completed: ${t.title}`,
              date: t.updatedAt,
              icon: CheckSquare
            }))
        ].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 5);

        setRecentActivity(recentItems);
      } catch (error) {
        console.error('Error fetching dashboard data:', error);
      } finally {
        setLoading(false);
      }
    };

    const StatCard = ({ title, value, subtitle, icon: Icon, color }) => (
      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm p-6 border border-gray-200 dark:border-gray-700">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-gray-600 dark:text-gray-400">{title}</p>
            <p className="text-2xl font-semibold text-gray-900 dark:text-white">{value}</p>
            {subtitle && <p className="text-xs text-gray-500 dark:text-gray-500">{subtitle}</p>}
          </div>
          <div className={`p-3 rounded-full ${color}`}>
            <Icon className="w-6 h-6 text-white" />
          </div>
        </div>
      </div>
    );

    const chartData = [
      { name: 'Tasks', completed: stats.tasks.completed, pending: stats.tasks.pending },
      { name: 'Habits', completed: stats.habits.completedToday, pending: stats.habits.total - stats.habits.completedToday },
      { name: 'Events', today: stats.events.today, upcoming: stats.events.upcoming }
    ];

    if (loading) {
      return (
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
        </div>
      );
    }

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Dashboard</h1>
          <p className="text-gray-600 dark:text-gray-400">Welcome back! Here's what's happening today.</p>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <StatCard
            title="Tasks"
            value={stats.tasks.pending}
            subtitle={`${stats.tasks.overdue} overdue`}
            icon={CheckSquare}
            color="bg-blue-500"
          />
          <StatCard
            title="Habits Today"
            value={`${stats.habits.completedToday}/${stats.habits.total}`}
            subtitle={`Longest streak: ${stats.habits.longestStreak}`}
            icon={Target}
            color="bg-green-500"
          />
          <StatCard
            title="Diary Entries"
            value={stats.diary.thisWeek}
            subtitle="This week"
            icon={BookOpen}
            color="bg-purple-500"
          />
          <StatCard
            title="Events Today"
            value={stats.events.today}
            subtitle={`${stats.events.upcoming} upcoming`}
            icon={CalendarIcon}
            color="bg-orange-500"
          />
        </div>

        {/* Charts and Recent Activity */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Progress Chart */}
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm p-6 border border-gray-200 dark:border-gray-700">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
              Progress Overview
            </h3>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                <XAxis dataKey="name" className="text-xs" />
                <YAxis className="text-xs" />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: 'rgb(31 41 55)', 
                    border: 'none', 
                    borderRadius: '8px',
                    color: 'white'
                  }}
                />
                <Bar dataKey="completed" fill="#3b82f6" name="Completed" />
                <Bar dataKey="pending" fill="#e5e7eb" name="Pending" />
                <Bar dataKey="today" fill="#10b981" name="Today" />
                <Bar dataKey="upcoming" fill="#f59e0b" name="Upcoming" />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Recent Activity */}
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm p-6 border border-gray-200 dark:border-gray-700">
            <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
              Recent Activity
            </h3>
            <div className="space-y-3">
              {recentActivity.length > 0 ? (
                recentActivity.map((item, index) => (
                  <div key={index} className="flex items-center space-x-3">
                    <div className="flex-shrink-0">
                      <item.icon className="w-5 h-5 text-gray-400" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-gray-900 dark:text-white truncate">
                        {item.title}
                      </p>
                      <p className="text-xs text-gray-500">
                        {new Date(item.date).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-gray-500 dark:text-gray-400 text-sm">
                  No recent activity
                </p>
              )}
            </div>
          </div>
        </div>

          {/* Quick Actions */}
  <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm p-6 border border-gray-200 dark:border-gray-700">
    <h3 className="text-lg font-semibold text-gray-900 dark:text-white mb-4">
      Quick Actions
    </h3>
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      <NavLink 
        to="/tasks"
        className={({ isActive }) =>
          `p-4 text-center rounded-lg transition-colors ${
            isActive
              ? "bg-blue-200 dark:bg-blue-800 text-blue-700 dark:text-blue-300"
              : "bg-blue-50 dark:bg-blue-900/20 hover:bg-blue-100 dark:hover:bg-blue-900/30 text-blue-600 dark:text-blue-400"
          }`
        }
      >
        <CheckSquare className="w-6 h-6 mx-auto mb-2" />
        <span className="text-sm">Add Task</span>
      </NavLink>

      <NavLink 
        to="/diary"
        className={({ isActive }) =>
          `p-4 text-center rounded-lg transition-colors ${
            isActive
              ? "bg-purple-200 dark:bg-purple-800 text-purple-700 dark:text-purple-300"
              : "bg-purple-50 dark:bg-purple-900/20 hover:bg-purple-100 dark:hover:bg-purple-900/30 text-purple-600 dark:text-purple-400"
          }`
        }
      >
        <BookOpen className="w-6 h-6 mx-auto mb-2" />
        <span className="text-sm">Write Diary</span>
      </NavLink>

      <NavLink 
        to="/habits"
        className={({ isActive }) =>
          `p-4 text-center rounded-lg transition-colors ${
            isActive
              ? "bg-green-200 dark:bg-green-800 text-green-700 dark:text-green-300"
              : "bg-green-50 dark:bg-green-900/20 hover:bg-green-100 dark:hover:bg-green-900/30 text-green-600 dark:text-green-400"
          }`
        }
      >
        <Target className="w-6 h-6 mx-auto mb-2" />
        <span className="text-sm">Track Habit</span>
      </NavLink>

      <NavLink 
        to="/events"
        className={({ isActive }) =>
          `p-4 text-center rounded-lg transition-colors ${
            isActive
              ? "bg-orange-200 dark:bg-orange-800 text-orange-700 dark:text-orange-300"
              : "bg-orange-50 dark:bg-orange-900/20 hover:bg-orange-100 dark:hover:bg-orange-900/30 text-orange-600 dark:text-orange-400"
          }`
        }
      >
        <CalendarIcon className="w-6 h-6 mx-auto mb-2" />
        <span className="text-sm">Add Event</span>
      </NavLink>
    </div>
  </div>
</div>   
  );
};
const createTestNotification = async () => {
  try {
    const token = localStorage.getItem('token');
    const response = await fetch('/api/notifications/test', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      }
    });

    if (response.ok) {
      toast.success('Test notification created! Check in 30 seconds.');
    } else {
      toast.error('Failed to create test notification');
    }
  } catch (error) {
    toast.error('Error creating test notification');
  }
};

// Add this button somewhere in your dashboard JSX
<button
  onClick={createTestNotification}
  className="bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-lg"
>
  Create Test Notification
</button>
export default Dashboard;