import React, { useState, useEffect } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { format } from 'date-fns';
import { RotateCcw, AlertTriangle, CheckCircle, XCircle, Clock } from 'lucide-react';

const RestoreManager = () => {
  const [backups, setBackups] = useState([]);
  const [restores, setRestores] = useState([]);
  const [selectedBackup, setSelectedBackup] = useState('');
  // const [restoreType, setRestoreType] = useState('logical'); // Always logical now
  const [isDryRun, setIsDryRun] = useState(true);
  // const [targetTime, setTargetTime] = useState(''); // Not needed for logical
  const [loading, setLoading] = useState(true);
  const [restoring, setRestoring] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [backupsRes, restoresRes] = await Promise.all([
        axios.get('/api/backups?status=completed'),
        axios.get('/api/restore')
      ]);

      setBackups(backupsRes.data.data.backups);
      setRestores(restoresRes.data.data.restores);
    } catch (error) {
      toast.error('Failed to load data');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const handleRestore = async (e) => {
    e.preventDefault();

    if (!selectedBackup) {
      toast.error('Please select a backup');
      return;
    }

    const backup = backups.find(b => b.id === parseInt(selectedBackup));
    const confirmMsg = isDryRun
      ? 'Run a dry-run test of this restore operation?'
      : `⚠️ WARNING: This will restore the database from backup!\n\nThis is a DESTRUCTIVE operation that will replace current data.\n\nBackup: ${backup?.type}\nDry Run: ${isDryRun ? 'Yes' : 'NO - ACTUAL RESTORE'}\n\nAre you absolutely sure?`;

    if (!confirm(confirmMsg)) return;

    setRestoring(true);
    try {
      // Only logical restore is enabled
      const endpoint = '/api/restore/logical';

      const payload = {
        backupId: parseInt(selectedBackup),
        isDryRun
      };

      const response = await axios.post(endpoint, payload);

      if (response.data.data.requiresManualIntervention) {
        // Show PITR instructions
        alert('PITR Restore Instructions:\n\n' + response.data.data.instructions);
      } else if (response.data.data.requiresRestart) {
        // Show restart notice for physical restore
        alert(
          '✅ Physical restore preparation completed!\n\n' +
          'Important: For full restore, please restart PostgreSQL:\n\n' +
          'Run: docker-compose restart postgres\n\n' +
          response.data.data.message
        );
      }

      toast.success(isDryRun ? 'Dry run completed successfully' : 'Restore initiated successfully');
      loadData();
      setSelectedBackup('');
    } catch (error) {
      toast.error(error.response?.data?.message || 'Restore operation failed');
    } finally {
      setRestoring(false);
    }
  };

  const getStatusBadge = (status) => {
    const badges = {
      completed: { className: 'badge-success', icon: CheckCircle },
      failed: { className: 'badge-error', icon: XCircle },
      running: { className: 'badge-info', icon: Clock }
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

  if (loading) {
    return <div className="flex-center" style={{ height: '400px' }}><div className="loading"></div></div>;
  }

  return (
    <div>
      <div className="flex-between mb-4">
        <div>
          <h1>Restore Manager</h1>
          <p className="text-muted">Restore database from logical backups (SQL dumps)</p>
        </div>
      </div>

      <div className="card mb-4" style={{ backgroundColor: '#fff3cd', borderColor: '#ffc107' }}>
        <div className="flex gap-2">
          <AlertTriangle size={24} color="#856404" />
          <div>
            <h3 style={{ color: '#856404', marginBottom: '0.5rem' }}>⚠️ Critical Warning</h3>
            <p style={{ color: '#856404', fontSize: '0.9375rem' }}>
              Restore operations are DESTRUCTIVE and will replace current database data.
              Always use dry-run mode first to verify the backup before performing actual restore.
              Ensure you have a current backup before proceeding.
            </p>
          </div>
        </div>
      </div>

      <div className="card mb-4">
        <h2 className="mb-4">Initiate Restore</h2>
        <form onSubmit={handleRestore}>
          <div className="form-group">
            <label className="form-label">Select Backup</label>
            <select className="form-select" value={selectedBackup} onChange={(e) => setSelectedBackup(e.target.value)} required>
              <option value="">Choose a backup...</option>
              {backups.map((backup) => (
                <option key={backup.id} value={backup.id}>
                  #{backup.id} - {backup.type} - {format(new Date(backup.started_at), 'MMM dd, yyyy HH:mm')} - {((backup.size || 0) / 1024 / 1024).toFixed(2)} MB
                </option>
              ))}
            </select>
          </div>

          {/* Restore type removed - only logical restore is available */}
          <div className="alert alert-info" style={{ marginBottom: '1rem' }}>
            <strong>Note:</strong> Only logical restore (SQL dump) is available. Physical restore has been disabled for safety.
          </div>

          <div className="form-group">
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={isDryRun}
                onChange={(e) => setIsDryRun(e.target.checked)}
                style={{ width: '18px', height: '18px' }}
              />
              <span>Dry Run (Test mode - does not restore actual data)</span>
            </label>
          </div>

          <button type="submit" className={`btn ${isDryRun ? 'btn-primary' : 'btn-danger'}`} disabled={restoring}>
            {restoring ? <div className="loading"></div> : <><RotateCcw size={16} /> {isDryRun ? 'Test Restore' : 'Execute Restore'}</>}
          </button>
        </form>
      </div>

      <h2 className="mb-2">Restore History</h2>
      {restores.length === 0 ? (
        <div className="card text-center">
          <p className="text-muted">No restore operations yet</p>
        </div>
      ) : (
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>ID</th>
                <th>Backup</th>
                <th>Started</th>
                <th>Duration</th>
                <th>Type</th>
                <th>Target Time</th>
                <th>Dry Run</th>
                <th>Status</th>
                <th>Initiated By</th>
              </tr>
            </thead>
            <tbody>
              {restores.map((restore) => (
                <tr key={restore.id}>
                  <td>#{restore.id}</td>
                  <td>#{restore.backup_id}</td>
                  <td>{format(new Date(restore.started_at), 'MMM dd, HH:mm')}</td>
                  <td>
                    {restore.finished_at
                      ? `${Math.round((new Date(restore.finished_at) - new Date(restore.started_at)) / 1000)}s`
                      : '-'}
                  </td>
                  <td><span className="badge badge-info">{restore.backup_type}</span></td>
                  <td>{restore.target_time ? format(new Date(restore.target_time), 'MMM dd, HH:mm') : '-'}</td>
                  <td>{restore.is_dry_run ? <CheckCircle size={16} color="var(--color-success)" /> : '-'}</td>
                  <td>{getStatusBadge(restore.status)}</td>
                  <td>{restore.initiated_by_username}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default RestoreManager;
