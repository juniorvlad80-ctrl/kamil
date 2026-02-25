import React, { useState, useEffect } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { UserCheck, Plus, Trash2, Filter } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const TeacherAssignments = () => {
  const { isAdmin } = useAuth();
  const [assignments, setAssignments] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [groups, setGroups] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [filters, setFilters] = useState({
    teacher_id: '',
    group_id: '',
    subject_id: ''
  });
  const [formData, setFormData] = useState({
    teacher_user_id: '',
    group_id: '',
    subject_id: ''
  });

  useEffect(() => {
    loadData();
  }, [filters]);

  const loadData = async () => {
    try {
      setLoading(true);
      
      // Load assignments with filters
      const params = new URLSearchParams();
      if (filters.teacher_id) params.append('teacher_id', filters.teacher_id);
      if (filters.group_id) params.append('group_id', filters.group_id);
      if (filters.subject_id) params.append('subject_id', filters.subject_id);
      
      const assignmentsRes = await axios.get(`/api/teacher-assignments?${params}`);
      setAssignments(assignmentsRes.data.data.assignments);
      
      // Load teachers (users with role=teacher)
      const usersRes = await axios.get('/api/users');
      const teachersList = usersRes.data.data.users.filter(u => u.role === 'teacher');
      setTeachers(teachersList);
      
      // Load groups
      const groupsRes = await axios.get('/api/groups');
      setGroups(groupsRes.data.data.groups);
      
      // Load subjects
      const subjectsRes = await axios.get('/api/subjects');
      setSubjects(subjectsRes.data.data.subjects);
      
    } catch (error) {
      console.error('Failed to load data:', error);
      toast.error('Не удалось загрузить данные');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!formData.teacher_user_id || !formData.group_id || !formData.subject_id) {
      toast.error('Заполните все поля');
      return;
    }
    
    try {
      await axios.post('/api/teacher-assignments', formData);
      toast.success('Преподаватель назначен');
      setShowModal(false);
      setFormData({ teacher_user_id: '', group_id: '', subject_id: '' });
      loadData();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Ошибка назначения');
    }
  };

  const handleDelete = async (assignmentId) => {
    if (!window.confirm('Удалить назначение?')) return;
    
    try {
      await axios.delete(`/api/teacher-assignments/${assignmentId}`);
      toast.success('Назначение удалено');
      loadData();
    } catch (error) {
      toast.error('Ошибка удаления');
    }
  };

  const handleDeactivate = async (assignmentId) => {
    try {
      await axios.patch(`/api/teacher-assignments/${assignmentId}/deactivate`);
      toast.success('Назначение деактивировано');
      loadData();
    } catch (error) {
      toast.error('Ошибка деактивации');
    }
  };

  const resetFilters = () => {
    setFilters({ teacher_id: '', group_id: '', subject_id: '' });
  };

  return (
    <div className="container">
      <div className="page-header">
        <div>
          <h1>
            <UserCheck size={32} style={{ marginRight: '0.5rem', verticalAlign: 'middle' }} />
            Назначения преподавателей
          </h1>
          <p className="text-muted">Управление назначениями преподавателей к группам и предметам</p>
        </div>
        {isAdmin && (
          <button className="btn btn-primary" onClick={() => setShowModal(true)}>
            <Plus size={20} />
            Назначить преподавателя
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="card" style={{ marginBottom: '1.5rem' }}>
        <div style={{ display: 'flex', gap: '1rem', alignItems: 'flex-end' }}>
          <div style={{ flex: 1 }}>
            <label className="form-label">Преподаватель</label>
            <select
              className="form-input"
              value={filters.teacher_id}
              onChange={(e) => setFilters({ ...filters, teacher_id: e.target.value })}
            >
              <option value="">Все преподаватели</option>
              {teachers.map(t => (
                <option key={t.id} value={t.id}>{t.username} ({t.email})</option>
              ))}
            </select>
          </div>
          
          <div style={{ flex: 1 }}>
            <label className="form-label">Группа</label>
            <select
              className="form-input"
              value={filters.group_id}
              onChange={(e) => setFilters({ ...filters, group_id: e.target.value })}
            >
              <option value="">Все группы</option>
              {groups.map(g => (
                <option key={g.id} value={g.id}>{g.name}</option>
              ))}
            </select>
          </div>
          
          <div style={{ flex: 1 }}>
            <label className="form-label">Предмет</label>
            <select
              className="form-input"
              value={filters.subject_id}
              onChange={(e) => setFilters({ ...filters, subject_id: e.target.value })}
            >
              <option value="">Все предметы</option>
              {subjects.map(s => (
                <option key={s.id} value={s.id}>{s.name} ({s.code})</option>
              ))}
            </select>
          </div>
          
          <button className="btn btn-secondary" onClick={resetFilters}>
            Сбросить
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex-center" style={{ height: '400px' }}>
          <div className="loading"></div>
        </div>
      ) : (
        <div className="card">
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>Преподаватель</th>
                  <th>Группа</th>
                  <th>Предмет</th>
                  <th>Дата назначения</th>
                  <th>Статус</th>
                  {isAdmin && <th>Действия</th>}
                </tr>
              </thead>
              <tbody>
                {assignments.length === 0 ? (
                  <tr>
                    <td colSpan={isAdmin ? 6 : 5} style={{ textAlign: 'center', padding: '2rem' }}>
                      Назначений не найдено
                    </td>
                  </tr>
                ) : (
                  assignments.map((assignment) => (
                    <tr key={assignment.id}>
                      <td><strong>{assignment.teacher_name}</strong></td>
                      <td>{assignment.group_name}</td>
                      <td>{assignment.subject_name}</td>
                      <td>{new Date(assignment.assigned_at).toLocaleDateString('ru-RU')}</td>
                      <td>
                        <span className={`badge ${assignment.is_active ? 'badge-success' : 'badge-secondary'}`}>
                          {assignment.is_active ? 'Активно' : 'Неактивно'}
                        </span>
                      </td>
                      {isAdmin && (
                        <td>
                          <div className="action-buttons">
                            {assignment.is_active && (
                              <button
                                className="btn btn-sm btn-warning"
                                onClick={() => handleDeactivate(assignment.id)}
                                title="Деактивировать"
                              >
                                Деактивировать
                              </button>
                            )}
                            <button
                              className="btn btn-sm btn-danger"
                              onClick={() => handleDelete(assignment.id)}
                              title="Удалить"
                            >
                              <Trash2 size={16} />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal for creating assignment */}
      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Назначить преподавателя</h2>
              <button className="modal-close" onClick={() => setShowModal(false)}>×</button>
            </div>
            
            <form onSubmit={handleSubmit}>
              <div className="modal-body">
                <div className="form-group">
                  <label className="form-label">Преподаватель *</label>
                  <select
                    className="form-input"
                    value={formData.teacher_user_id}
                    onChange={(e) => setFormData({ ...formData, teacher_user_id: e.target.value })}
                    required
                  >
                    <option value="">Выберите преподавателя</option>
                    {teachers.map(t => (
                      <option key={t.id} value={t.id}>
                        {t.username} ({t.email})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Группа *</label>
                  <select
                    className="form-input"
                    value={formData.group_id}
                    onChange={(e) => setFormData({ ...formData, group_id: e.target.value })}
                    required
                  >
                    <option value="">Выберите группу</option>
                    {groups.map(g => (
                      <option key={g.id} value={g.id}>
                        {g.name} ({g.year})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Предмет *</label>
                  <select
                    className="form-input"
                    value={formData.subject_id}
                    onChange={(e) => setFormData({ ...formData, subject_id: e.target.value })}
                    required
                  >
                    <option value="">Выберите предмет</option>
                    {subjects.map(s => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="alert alert-info" style={{ marginTop: '1rem' }}>
                  <strong>Примечание:</strong> Преподаватель будет назначен на выбранный предмет для выбранной группы.
                  Один преподаватель может вести несколько предметов в разных группах.
                </div>
              </div>
              
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>
                  Отмена
                </button>
                <button type="submit" className="btn btn-primary">
                  Назначить
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default TeacherAssignments;
