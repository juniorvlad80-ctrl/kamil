import React, { useState, useEffect } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { BookOpen, Plus, Edit2, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const Subjects = () => {
  const { isAdmin } = useAuth();
  const [subjects, setSubjects] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingSubject, setEditingSubject] = useState(null);
  const [formData, setFormData] = useState({
    name: '',
    code: '',
    teacher_user_id: '',
    course: '1',
    semester: '1',
    credits: '3',
    description: ''
  });

  useEffect(() => {
    loadSubjects();
    loadTeachers();
  }, []);

  const loadSubjects = async () => {
    try {
      const response = await axios.get('/api/subjects');
      setSubjects(response.data.data.subjects);
    } catch (error) {
      toast.error('Не удалось загрузить предметы');
    } finally {
      setLoading(false);
    }
  };

  const loadTeachers = async () => {
    try {
      const response = await axios.get('/api/users?role=teacher');
      setTeachers(response.data.data.users || []);
    } catch (error) {
      console.error('Failed to load teachers');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    try {
      if (editingSubject) {
        await axios.put(`/api/subjects/${editingSubject.id}`, formData);
        toast.success('Предмет обновлен');
      } else {
        await axios.post('/api/subjects', formData);
        toast.success('Предмет создан');
      }
      
      setShowModal(false);
      setEditingSubject(null);
      setFormData({ name: '', code: '', teacher_user_id: '', course: '1', semester: '1', credits: '3', description: '' });
      loadSubjects();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Ошибка операции');
    }
  };

  const handleEdit = (subject) => {
    setEditingSubject(subject);
    setFormData({
      name: subject.name,
      code: subject.code,
      teacher_user_id: subject.teacher_user_id || '',
      course: subject.course?.toString() || '1',
      semester: subject.semester?.toString() || '1',
      credits: subject.credits?.toString() || '3',
      description: subject.description || ''
    });
    setShowModal(true);
  };

  const handleDelete = async (subjectId) => {
    if (!window.confirm('Удалить предмет? Это удалит все связанные оценки!')) return;
    
    try {
      await axios.delete(`/api/subjects/${subjectId}`);
      toast.success('Предмет удален');
      loadSubjects();
    } catch (error) {
      toast.error('Ошибка удаления');
    }
  };

  const handleCreateNew = () => {
    setEditingSubject(null);
    setFormData({ name: '', code: '', teacher_user_id: '', course: '1', semester: '1', credits: '3', description: '' });
    setShowModal(true);
  };

  return (
    <div className="container">
      <div className="page-header">
        <div>
          <h1>
            <BookOpen size={32} style={{ marginRight: '0.5rem', verticalAlign: 'middle' }} />
            Предметы
          </h1>
          <p className="text-muted">Управление предметами и курсами</p>
        </div>
        {isAdmin && (
          <button className="btn btn-primary" onClick={handleCreateNew}>
            <Plus size={20} />
            Создать предмет
          </button>
        )}
      </div>

      {loading ? (
        <div className="flex-center" style={{ height: '400px' }}><div className="loading"></div></div>
      ) : (
        <div className="card">
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>Код</th>
                  <th>Название</th>
                  <th>Преподаватель</th>
                  <th>Курс / Семестр</th>
                  <th>Кредиты</th>
                  {isAdmin && <th>Действия</th>}
                </tr>
              </thead>
            <tbody>
              {subjects.map((subject) => (
                <tr key={subject.id}>
                  <td><span className="badge badge-info">{subject.code}</span></td>
                  <td>
                    <strong>{subject.name}</strong>
                    {subject.description && <><br/><small className="text-muted">{subject.description}</small></>}
                  </td>
                  <td>{subject.teacher_name || <span className="text-muted">Не назначен</span>}</td>
                  <td>
                    <span className="badge badge-primary">Курс {subject.course || 1}</span>{' '}
                    <span className="badge badge-secondary">Сем. {subject.semester || 1}</span>
                  </td>
                  <td>{subject.credits || 3}</td>
                  {isAdmin && (
                    <td>
                      <div className="action-buttons">
                        <button
                          className="btn btn-sm btn-secondary"
                          onClick={() => handleEdit(subject)}
                          title="Редактировать"
                        >
                          <Edit2 size={16} />
                        </button>
                        <button
                          className="btn btn-sm btn-danger"
                          onClick={() => handleDelete(subject.id)}
                          title="Удалить"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {/* Modal for creating/editing subject */}
      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{editingSubject ? 'Редактировать предмет' : 'Создать предмет'}</h2>
              <button className="modal-close" onClick={() => setShowModal(false)}>×</button>
            </div>
            
            <form onSubmit={handleSubmit}>
              <div className="modal-body">
                <div className="form-group">
                  <label className="form-label">Название предмета *</label>
                  <input
                    type="text"
                    className="form-input"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    required
                    placeholder="Например: Математический анализ"
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Код предмета *</label>
                  <input
                    type="text"
                    className="form-input"
                    value={formData.code}
                    onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                    required
                    placeholder="Например: MAT101, MATH1001 или МАТ101"
                  />
                  <small className="text-muted">Формат: 2-4 заглавные буквы (латиница или кириллица) + 3-4 цифры</small>
                </div>

                <div className="form-group">
                  <label className="form-label">Преподаватель</label>
                  <select
                    className="form-input"
                    value={formData.teacher_user_id}
                    onChange={(e) => setFormData({ ...formData, teacher_user_id: e.target.value })}
                  >
                    <option value="">Выберите преподавателя</option>
                    {teachers.map((teacher) => (
                      <option key={teacher.id} value={teacher.id}>
                        {teacher.username} ({teacher.email})
                      </option>
                    ))}
                  </select>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem' }}>
                  <div className="form-group">
                    <label className="form-label">Курс *</label>
                    <select
                      className="form-input"
                      value={formData.course}
                      onChange={(e) => setFormData({ ...formData, course: e.target.value })}
                      required
                    >
                      <option value="1">1 курс</option>
                      <option value="2">2 курс</option>
                      <option value="3">3 курс</option>
                      <option value="4">4 курс</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Семестр *</label>
                    <select
                      className="form-input"
                      value={formData.semester}
                      onChange={(e) => setFormData({ ...formData, semester: e.target.value })}
                      required
                    >
                      <option value="1">1 семестр</option>
                      <option value="2">2 семестр</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Кредиты *</label>
                    <input
                      type="number"
                      className="form-input"
                      value={formData.credits}
                      onChange={(e) => setFormData({ ...formData, credits: e.target.value })}
                      required
                      min="1"
                      max="10"
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Описание</label>
                  <textarea
                    className="form-input"
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    rows="3"
                    placeholder="Краткое описание предмета..."
                  />
                </div>
              </div>
              
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>
                  Отмена
                </button>
                <button type="submit" className="btn btn-primary">
                  {editingSubject ? 'Сохранить' : 'Создать'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Subjects;
