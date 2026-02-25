import React, { useState, useEffect } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { format } from 'date-fns';
import { HardDrive, RefreshCw, Download, Trash2, Shield, CheckCircle, XCircle, Clock } from 'lucide-react';

const Backups = () => {
  const [backups, setBackups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [filters, setFilters] = useState({ type: '', status: '' });

  useEffect(() => {
    loadBackups();
  }, [filters]);

  const loadBackups = async () => {
    try {
      const params = new URLSearchParams();
      if (filters.type) params.append('type', filters.type);
      if (filters.status) params.append('status', filters.status);
      
      const response = await axios.get(`/api/backups?${params}`);
      setBackups(response.data.data.backups);
    } catch (error) {
      toast.error('Failed to load backups');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const createLogicalBackup = async () => {
    if (!confirm('Create a new logical backup? This will dump the entire database.')) return;
    
    setCreating(true);
    try {
      await axios.post('/api/backups/logical', { compress: true, encrypt: false });
      toast.success('Logical backup initiated successfully');
      setTimeout(loadBackups, 2000);
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to create backup');
    } finally {
      setCreating(false);
    }
  };

  // DISABLED: Physical backup removed - it can corrupt the database
  // const createPhysicalBackup = async () => {
  //   if (!confirm('Create a new physical backup? This will create a base backup for PITR.')) return;
  //   
  //   setCreating(true);
  //   try {
  //     await axios.post('/api/backups/physical', { encrypt: false });
  //     toast.success('Physical backup initiated successfully');
  //     setTimeout(loadBackups, 2000);
  //   } catch (error) {
  //     toast.error(error.response?.data?.message || 'Failed to create backup');
  //   } finally {
  //     setCreating(false);
  //   }
  // };

  const verifyBackup = async (id) => {
    try {
      await axios.post(`/api/backups/${id}/verify`);
      toast.success('Backup verified successfully');
      loadBackups();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Backup verification failed');
    }
  };

  const deleteBackup = async (id) => {
    if (!confirm('Are you sure you want to delete this backup? This action cannot be undone.')) return;
    
    try {
      await axios.delete(`/api/backups/${id}`);
      toast.success('Backup deleted successfully');
      loadBackups();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Failed to delete backup');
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
      completed: { className: 'badge-success', icon: CheckCircle },
      failed: { className: 'badge-error', icon: XCircle },
      running: { className: 'badge-info', icon: Clock },
      verifying: { className: 'badge-warning', icon: Shield },
      verified: { className: 'badge-success', icon: Shield }
    };

    const badge = badges[status] || badges.running;
    const Icon = badge.icon;

    return (
      <span className={`badge ${badge.className}`}>
        <Icon size={12} />
        {status}
      </span>
    );
  };

  return (
    <div>
      <div className="flex-between mb-4">
        <div>
          <h1>Backup Management</h1>
          <p className="text-muted">Create, manage, and monitor database backups</p>
        </div>
        <div className="flex gap-2">
          <button onClick={createLogicalBackup} className="btn btn-primary" disabled={creating}>
            {creating ? <div className="loading"></div> : <><HardDrive size={16} /> Logical Dump</>}
          </button>
          <button onClick={loadBackups} className="btn btn-secondary">
            <RefreshCw size={16} /> Refresh
          </button>
        </div>
      </div>

      <div className="card mb-4">
        <div className="flex gap-2">
          <div className="form-group" style={{ marginBottom: 0, flex: 1 }}>
            <select className="form-select" value={filters.type} onChange={(e) => setFilters({ ...filters, type: e.target.value })}>
              <option value="">All Types</option>
              <option value="logical_dump">Logical Dump</option>
              <option value="wal_archive">WAL Archive</option>
            </select>
          </div>

          <div className="form-group" style={{ marginBottom: 0, flex: 1 }}>
            <select className="form-select" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}>
              <option value="">All Statuses</option>
              <option value="completed">Completed</option>
              <option value="failed">Failed</option>
              <option value="running">Running</option>
              <option value="verified">Verified</option>
            </select>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="flex-center" style={{ height: '400px' }}>
          <div className="loading"></div>
        </div>
      ) : backups.length === 0 ? (
        <div className="card text-center">
          <HardDrive size={48} style={{ margin: '0 auto 1rem', color: 'var(--color-text-secondary)' }} />
          <p className="text-muted">No backups found. Create your first backup to get started.</p>
        </div>
      ) : (
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Type</th>
                <th>Started</th>
                <th>Duration</th>
                <th>Size</th>
                <th>Status</th>
                <th>Compression</th>
                <th>Initiated By</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {backups.map((backup) => (
                <tr key={backup.id}>
                  <td>#{backup.id}</td>
                  <td><span className="badge badge-info">{backup.type.replace(/_/g, ' ')}</span></td>
                  <td>{format(new Date(backup.started_at), 'MMM dd, HH:mm')}</td>
                  <td>
                    {backup.finished_at
                      ? `${Math.round((new Date(backup.finished_at) - new Date(backup.started_at)) / 1000)}s`
                      : '-'}
                  </td>
                  <td>{formatBytes(backup.size)}</td>
                  <td>{getStatusBadge(backup.status)}</td>
                  <td>{backup.compression_ratio ? `${backup.compression_ratio}%` : '-'}</td>
                  <td>{backup.initiated_by_username || 'System'}</td>
                  <td>
                    <div className="flex gap-2">
                      {backup.status === 'completed' && (
                        <button onClick={() => verifyBackup(backup.id)} className="btn btn-sm btn-secondary" title="Verify">
                          <Shield size={14} />
                        </button>
                      )}
                      <button onClick={() => deleteBackup(backup.id)} className="btn btn-sm btn-danger" title="Delete">
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default Backups;
