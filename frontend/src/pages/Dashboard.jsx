import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { HardDrive, Database, Users, CheckCircle, XCircle, Clock, AlertTriangle, BookOpen } from 'lucide-react';
import { format } from 'date-fns';
import { useAuth } from '../context/AuthContext';
import './Dashboard.css';

const Dashboard = () => {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [backups, setBackups] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDashboardData();
  }, [user]);

  const loadDashboardData = async () => {
    try {
      // Load backup stats only for admins
      const isAdmin = user?.role && ['superadmin', 'sysadmin', 'admin'].includes(user.role);
      
      if (isAdmin) {
        const [statsRes, backupsRes] = await Promise.all([
          axios.get('/api/backups/stats/overview'),
          axios.get('/api/backups?limit=5')
        ]);

        setStats(statsRes.data.data);
        setBackups(backupsRes.data.data.backups);
      }
    } catch (error) {
      console.error('Failed to load dashboard data:', error);
    } finally {
      setLoading(false);
    }
  };

  const formatBytes = (bytes) => {
    if (!bytes) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
  };

  const getStatusBadge = (status) => {
    const badges = {
      completed: { className: 'badge-success', icon: CheckCircle, text: 'Completed' },
      failed: { className: 'badge-error', icon: XCircle, text: 'Failed' },
      running: { className: 'badge-info', icon: Clock, text: 'Running' },
      initiated: { className: 'badge-warning', icon: AlertTriangle, text: 'Initiated' }
    };

    const badge = badges[status] || badges.initiated;
    const Icon = badge.icon;

    return (
      <span className={`badge ${badge.className}`}>
        <Icon size={12} />
        {badge.text}
      </span>
    );
  };

  if (loading) {
    return <div className="flex-center" style={{ height: '400px' }}><div className="loading"></div></div>;
  }

  const isAdmin = user?.role && ['superadmin', 'sysadmin', 'admin'].includes(user.role);
  const isTeacher = user?.role === 'teacher';
  const isStudent = user?.role === 'student';

  // Teacher view
  if (isTeacher) {
    return (
      <div className="dashboard">
        <h1>Добро пожаловать, {user?.username}!</h1>
        <p className="text-muted mb-4">Портал преподавателя</p>

        <div className="card mb-4" style={{ padding: '2rem', textAlign: 'center' }}>
          <BookOpen size={64} color="var(--color-primary)" style={{ margin: '0 auto 1rem' }} />
          <h2>Здравствуйте, преподаватель!</h2>
          <p className="text-muted" style={{ maxWidth: '600px', margin: '1rem auto' }}>
            Добро пожаловать в систему управления университетом. 
            Здесь вы можете управлять оценками студентов, просматривать предметы и группы.
          </p>
          <div style={{ marginTop: '2rem', display: 'flex', gap: '1rem', justifyContent: 'center', flexWrap: 'wrap' }}>
            <a href="/grades" className="btn btn-primary">
              📊 Оценки студентов
            </a>
            <a href="/students" className="btn btn-secondary">
              👥 Студенты
            </a>
            <a href="/subjects" className="btn btn-secondary">
              📚 Предметы
            </a>
          </div>
        </div>

        <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))' }}>
          <div className="stat-card">
            <div className="stat-icon" style={{ backgroundColor: 'rgba(30, 58, 138, 0.1)' }}>
              <BookOpen size={24} color="var(--color-primary)" />
            </div>
            <div className="stat-content">
              <div className="stat-label">Ваша роль</div>
              <div className="stat-value" style={{ fontSize: '1.25rem' }}>Преподаватель</div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Student view
  if (isStudent) {
    return (
      <div className="dashboard">
        <h1>Добро пожаловать, {user?.username}!</h1>
        <p className="text-muted mb-4">Студенческий портал</p>

        <div className="card mb-4" style={{ padding: '2rem', textAlign: 'center' }}>
          <Users size={64} color="var(--color-primary)" style={{ margin: '0 auto 1rem' }} />
          <h2>Здравствуйте, студент!</h2>
          <p className="text-muted" style={{ maxWidth: '600px', margin: '1rem auto' }}>
            Добро пожаловать в систему управления университетом. 
            Здесь вы можете просматривать свои оценки и информацию о предметах.
          </p>
          <div style={{ marginTop: '2rem', display: 'flex', gap: '1rem', justifyContent: 'center', flexWrap: 'wrap' }}>
            <a href="/grades" className="btn btn-primary">
              📊 Мои оценки
            </a>
            <a href="/subjects" className="btn btn-secondary">
              📚 Предметы
            </a>
          </div>
        </div>

        <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))' }}>
          <div className="stat-card">
            <div className="stat-icon" style={{ backgroundColor: 'rgba(30, 58, 138, 0.1)' }}>
              <Users size={24} color="var(--color-primary)" />
            </div>
            <div className="stat-content">
              <div className="stat-label">Ваша роль</div>
              <div className="stat-value" style={{ fontSize: '1.25rem' }}>Студент</div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Admin view
  return (
    <div className="dashboard">
      <h1>Dashboard</h1>
      <p className="text-muted mb-4">System overview and backup status</p>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-icon" style={{ backgroundColor: 'rgba(30, 58, 138, 0.1)' }}>
            <HardDrive size={24} color="var(--color-primary)" />
          </div>
          <div className="stat-content">
            <div className="stat-label">Total Backups</div>
            <div className="stat-value">{stats?.total_backups || 0}</div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon" style={{ backgroundColor: 'rgba(34, 197, 94, 0.1)' }}>
            <CheckCircle size={24} color="var(--color-success)" />
          </div>
          <div className="stat-content">
            <div className="stat-label">Completed</div>
            <div className="stat-value">{stats?.completed_backups || 0}</div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon" style={{ backgroundColor: 'rgba(239, 68, 68, 0.1)' }}>
            <XCircle size={24} color="var(--color-error)" />
          </div>
          <div className="stat-content">
            <div className="stat-label">Failed</div>
            <div className="stat-value">{stats?.failed_backups || 0}</div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon" style={{ backgroundColor: 'rgba(234, 179, 8, 0.1)' }}>
            <Database size={24} color="var(--color-accent)" />
          </div>
          <div className="stat-content">
            <div className="stat-label">Total Size</div>
            <div className="stat-value">{formatBytes(stats?.total_size)}</div>
          </div>
        </div>
      </div>

      <div className="dashboard-section">
        <div className="section-header">
          <h2>Recent Backups</h2>
        </div>

        {backups.length === 0 ? (
          <div className="card text-center">
            <p className="text-muted">No backups found</p>
          </div>
        ) : (
          <div className="table-container">
            <table>
              <thead>
                <tr>
                  <th>Type</th>
                  <th>Started</th>
                  <th>Duration</th>
                  <th>Size</th>
                  <th>Status</th>
                  <th>Initiated By</th>
                </tr>
              </thead>
              <tbody>
                {backups.map((backup) => (
                  <tr key={backup.id}>
                    <td>
                      <span className="badge badge-info">{backup.type.replace(/_/g, ' ')}</span>
                    </td>
                    <td>{format(new Date(backup.started_at), 'MMM dd, yyyy HH:mm')}</td>
                    <td>
                      {backup.finished_at
                        ? `${Math.round((new Date(backup.finished_at) - new Date(backup.started_at)) / 1000)}s`
                        : '-'}
                    </td>
                    <td>{formatBytes(backup.size)}</td>
                    <td>{getStatusBadge(backup.status)}</td>
                    <td>{backup.initiated_by_username || 'System'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {stats?.last_backup_time && (
        <div className="card mt-4">
          <div className="flex-between">
            <div>
              <h3 className="text-sm text-muted mb-1">Last Successful Backup</h3>
              <p className="text-lg">{format(new Date(stats.last_backup_time), 'MMMM dd, yyyy HH:mm:ss')}</p>
            </div>
            {stats.avg_duration_seconds && (
              <div>
                <h3 className="text-sm text-muted mb-1">Average Duration</h3>
                <p className="text-lg">{Math.round(stats.avg_duration_seconds)}s</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default Dashboard;
