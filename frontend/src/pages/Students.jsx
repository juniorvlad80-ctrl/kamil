import React, { useState, useEffect } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { Users, Plus, Search, Edit2, Trash2, GraduationCap } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const Students = () => {
  const { isAdmin } = useAuth();
  const [students, setStudents] = useState([]);
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingStudent, setEditingStudent] = useState(null);
  const [formData, setFormData] = useState({
    username: '',
    email: '',
    password: '',
    studentNumber: '',
    groupId: '',
    birthdate: '',
    enrollmentDate: new Date().toISOString().split('T')[0]
  });

  useEffect(() => {
    loadStudents();
    loadGroups();
  }, [search]);

  const loadStudents = async () => {
    try {
      const params = search ? `?search=${search}` : '';
      const response = await axios.get(`/api/students${params}`);
      setStudents(response.data.data.students);
    } catch (error) {
      toast.error('Не удалось загрузить студентов');
    } finally {
      setLoading(false);
    }
  };

  const loadGroups = async () => {
    try {
      const response = await axios.get('/api/groups');
      setGroups(response.data.data.groups || []);
    } catch (error) {
      console.error('Failed to load groups');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    try {
      if (editingStudent) {
        await axios.put(`/api/students/${editingStudent.id}`, formData);
        toast.success('Студент обновлен');
      } else {
        await axios.post('/api/students', formData);
        toast.success('Студент создан');
      }
      
      setShowModal(false);
      setEditingStudent(null);
      setFormData({
        username: '',
        email: '',
        password: '',
        studentNumber: '',
        groupId: '',
        birthdate: '',
        enrollmentDate: new Date().toISOString().split('T')[0]
      });
      loadStudents();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Ошибка операции');
    }
  };

  const handleEdit = (student) => {
    setEditingStudent(student);
    setFormData({
      username: student.username,
      email: student.email || '',
      password: '', // Not editing password
      studentNumber: student.student_number || '',
      groupId: student.group_id || '',
      birthdate: student.birthdate ? student.birthdate.split('T')[0] : '',
      enrollmentDate: student.enrollment_date ? student.enrollment_date.split('T')[0] : new Date().toISOString().split('T')[0]
    });
    setShowModal(true);
  };

  const handleDelete = async (studentId) => {
    if (!window.confirm('Удалить студента? Это удалит все его оценки!')) return;
    
    try {
      await axios.delete(`/api/students/${studentId}`);
      toast.success('Студент удален');
      loadStudents();
    } catch (error) {
      toast.error('Ошибка удаления');
    }
  };

  const handleCreateNew = () => {
    setEditingStudent(null);
    setFormData({
      username: '',
      email: '',
      password: '',
      studentNumber: '',
      groupId: '',
      birthdate: '',
      enrollmentDate: new Date().toISOString().split('T')[0]
    });
    setShowModal(true);
  };

  return (
    <div>
      <div className="flex-between mb-4">
        <div>
          <h1>
            <GraduationCap size={32} style={{ marginRight: '0.5rem', verticalAlign: 'middle' }} />
            Студенты
          </h1>
          <p className="text-muted">Управление записями студентов</p>
        </div>
        {isAdmin && (
          <button className="btn btn-primary" onClick={handleCreateNew}>
            <Plus size={16} /> Добавить студента
          </button>
        )}
      </div>

      <div className="card mb-4">
        <div className="form-group" style={{ marginBottom: 0 }}>
          <div style={{ position: 'relative' }}>
            <Search size={18} style={{ position: 'absolute', left: '0.875rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--color-text-secondary)' }} />
            <input type="text" className="form-input" placeholder="Поиск по имени, email или номеру..." value={search} onChange={(e) => setSearch(e.target.value)} style={{ paddingLeft: '2.75rem' }} />
          </div>
        </div>
      </div>

      {loading ? (
        <div className="flex-center" style={{ height: '400px' }}><div className="loading"></div></div>
      ) : students.length === 0 ? (
        <div className="card text-center">
          <Users size={48} style={{ margin: '0 auto 1rem', color: 'var(--color-text-secondary)' }} />
          <p className="text-muted">No students found</p>
        </div>
      ) : (
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Номер студента</th>
                <th>Имя пользователя</th>
                <th>Email</th>
                <th>Группа</th>
                <th>Дата рождения</th>
                <th>Дата поступления</th>
                {isAdmin && <th>Действия</th>}
              </tr>
            </thead>
            <tbody>
              {students.map((student) => (
                <tr key={student.id}>
                  <td><strong>{student.student_number || '-'}</strong></td>
                  <td>{student.username}</td>
                  <td>{student.email || '-'}</td>
                  <td><span className="badge badge-info">{student.group_name || 'Не назначена'}</span></td>
                  <td>{student.birthdate ? new Date(student.birthdate).toLocaleDateString('ru-RU') : '-'}</td>
                  <td>{student.enrollment_date ? new Date(student.enrollment_date).toLocaleDateString('ru-RU') : '-'}</td>
                  {isAdmin && (
                    <td>
                      <div className="action-buttons">
                        <button className="btn btn-sm btn-secondary" onClick={() => handleEdit(student)} title="Редактировать"><Edit2 size={14} /></button>
                        <button className="btn btn-sm btn-danger" onClick={() => handleDelete(student.id)} title="Удалить"><Trash2 size={14} /></button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal for creating/editing student */}
      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '600px' }}>
            <div className="modal-header">
              <h2>{editingStudent ? 'Редактировать студента' : 'Добавить студента'}</h2>
              <button className="modal-close" onClick={() => setShowModal(false)}>×</button>
            </div>
            
            <form onSubmit={handleSubmit}>
              <div className="modal-body">
                <div className="form-group">
                  <label className="form-label">Имя пользователя *</label>
                  <input
                    type="text"
                    className="form-input"
                    value={formData.username}
                    onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                    required
                    placeholder="john_doe"
                    disabled={editingStudent !== null}
                  />
                  {editingStudent && <small className="text-muted">Имя пользователя нельзя изменить</small>}
                </div>

                <div className="form-group">
                  <label className="form-label">Email *</label>
                  <input
                    type="email"
                    className="form-input"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    required
                    placeholder="student@university.edu"
                  />
                </div>

                {!editingStudent && (
                  <div className="form-group">
                    <label className="form-label">Пароль *</label>
                    <input
                      type="password"
                      className="form-input"
                      value={formData.password}
                      onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                      required={!editingStudent}
                      placeholder="Минимум 6 символов"
                    />
                  </div>
                )}

                <div className="form-group">
                  <label className="form-label">Номер студента *</label>
                  <input
                    type="text"
                    className="form-input"
                    value={formData.studentNumber}
                    onChange={(e) => setFormData({ ...formData, studentNumber: e.target.value })}
                    required
                    placeholder="ST001234"
                  />
                  <small className="text-muted">Формат: Заглавные буквы и цифры (6-20 символов)</small>
                </div>

                <div className="form-group">
                  <label className="form-label">Дата рождения *</label>
                  <input
                    type="date"
                    className="form-input"
                    value={formData.birthdate}
                    onChange={(e) => setFormData({ ...formData, birthdate: e.target.value })}
                    required
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                  <div className="form-group">
                    <label className="form-label">Группа *</label>
                    <select
                      className="form-input"
                      value={formData.groupId}
                      onChange={(e) => setFormData({ ...formData, groupId: e.target.value })}
                      required
                    >
                      <option value="">Выберите группу</option>
                      {groups.map((group) => (
                        <option key={group.id} value={group.id}>
                          {group.name} {group.course ? `(Курс ${group.course})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Дата поступления *</label>
                    <input
                      type="date"
                      className="form-input"
                      value={formData.enrollmentDate}
                      onChange={(e) => setFormData({ ...formData, enrollmentDate: e.target.value })}
                      required
                    />
                  </div>
                </div>
              </div>
              
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>
                  Отмена
                </button>
                <button type="submit" className="btn btn-primary">
                  {editingStudent ? 'Сохранить' : 'Создать'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Students;
