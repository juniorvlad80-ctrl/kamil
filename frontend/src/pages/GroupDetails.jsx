import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { ArrowLeft, Users, GraduationCap, BookOpen, Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import './Groups.css';

const GroupDetails = () => {
  const { groupId } = useParams();
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  const [group, setGroup] = useState(null);
  const [students, setStudents] = useState([]);
  const [groupSubjects, setGroupSubjects] = useState([]);
  const [availableStudents, setAvailableStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showStudentModal, setShowStudentModal] = useState(false);

  useEffect(() => {
    loadGroupData();
  }, [groupId]);

  const loadGroupData = async () => {
    try {
      setLoading(true);
      
      // Load group info
      const groupRes = await axios.get(`/api/groups/${groupId}`);
      setGroup(groupRes.data.data.group);
      
      // Load students in this group
      const studentsRes = await axios.get(`/api/students?groupId=${groupId}`);
      setStudents(studentsRes.data.data.students || []);
      
      // Load subjects for this group's course (subjects now filtered by course, not by group)
      if (groupRes.data.data.group.course) {
        const subjectsForCourseRes = await axios.get(`/api/subjects?course=${groupRes.data.data.group.course}`);
        setGroupSubjects(subjectsForCourseRes.data.data.subjects || []);
      }
      
      // Load students without a group (available to add)
      if (isAdmin) {
        const availableStudentsRes = await axios.get('/api/students?limit=1000');
        const studentsWithoutGroup = availableStudentsRes.data.data.students.filter(s => !s.group_id);
        setAvailableStudents(studentsWithoutGroup);
      }
      
    } catch (error) {
      console.error('Failed to load group data:', error);
      toast.error('Не удалось загрузить данные группы');
    } finally {
      setLoading(false);
    }
  };

  // Note: Subjects are now assigned per course, not per group
  // Group automatically sees all subjects for its course
  const handleNavigateToSubjects = () => {
    navigate('/subjects');
  };

  const handleAddStudentToGroup = async (studentId) => {
    try {
      await axios.put(`/api/students/${studentId}`, {
        groupId: parseInt(groupId)
      });
      toast.success('Студент добавлен в группу');
      
      // Remove student from available list immediately
      setAvailableStudents(prev => prev.filter(s => s.id !== studentId));
      
      setShowStudentModal(false);
      loadGroupData();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Ошибка добавления студента');
    }
  };

  const handleRemoveStudentFromGroup = async (studentId) => {
    if (!window.confirm('Удалить студента из группы?')) return;
    
    try {
      await axios.put(`/api/students/${studentId}`, {
        groupId: null
      });
      toast.success('Студент удален из группы');
      loadGroupData();
    } catch (error) {
      toast.error('Ошибка удаления студента');
    }
  };

  const handleStudentClick = (student) => {
    navigate(`/groups/${groupId}/students/${student.id}`);
  };

  if (loading) {
    return (
      <div className="flex-center" style={{ height: '400px' }}>
        <div className="loading"></div>
      </div>
    );
  }

  if (!group) {
    return (
      <div className="container">
        <div className="card" style={{ textAlign: 'center', padding: '3rem' }}>
          <h2>Группа не найдена</h2>
          <button onClick={() => navigate('/groups')} className="btn btn-primary" style={{ marginTop: '1rem' }}>
            Вернуться к группам
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="container">
      <div className="page-header">
        <button onClick={() => navigate('/groups')} className="btn btn-secondary btn-sm">
          <ArrowLeft size={16} />
          Назад к группам
        </button>
        <div>
          <h1>
            <GraduationCap size={32} style={{ marginRight: '0.5rem', verticalAlign: 'middle' }} />
            {group.name}
          </h1>
          <p className="text-muted">
            Курс: {group.course} | Факультет: {group.faculty || 'Не указан'}
          </p>
        </div>
      </div>

      <div className="stats-grid" style={{ marginBottom: '2rem' }}>
        <div className="stat-card">
          <div className="stat-icon" style={{ backgroundColor: 'rgba(30, 58, 138, 0.1)' }}>
            <Users size={24} color="var(--color-primary)" />
          </div>
          <div className="stat-content">
            <div className="stat-label">Студентов в группе</div>
            <div className="stat-value">{students.length}</div>
          </div>
          {isAdmin && (
            <button 
              onClick={() => setShowStudentModal(true)}
              className="btn btn-primary btn-sm"
              style={{ marginLeft: 'auto' }}
              title="Добавить студента"
            >
              <Plus size={16} />
            </button>
          )}
        </div>

        <div className="stat-card">
          <div className="stat-icon" style={{ backgroundColor: 'rgba(34, 197, 94, 0.1)' }}>
            <BookOpen size={24} color="var(--color-success)" />
          </div>
          <div className="stat-content">
            <div className="stat-label">Предметов группы</div>
            <div className="stat-value">{groupSubjects.length}</div>
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-icon" style={{ backgroundColor: 'rgba(234, 179, 8, 0.1)' }}>
            <GraduationCap size={24} color="var(--color-accent)" />
          </div>
          <div className="stat-content">
            <div className="stat-label">Курс</div>
            <div className="stat-value">{group.course}</div>
          </div>
        </div>
      </div>

      {/* Subjects Section */}
      <div className="card" style={{ marginBottom: '1.5rem' }}>
        <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2>
            <BookOpen size={24} style={{ marginRight: '0.5rem', verticalAlign: 'middle' }} />
            Предметы группы
          </h2>
          <div style={{ fontSize: '0.875rem', color: '#6b7280' }}>
            Предметы курса {group.course}
          </div>
        </div>

        {groupSubjects.length === 0 ? (
          <div style={{ padding: '2rem', textAlign: 'center' }}>
            <BookOpen size={48} color="var(--color-muted)" style={{ opacity: 0.3, marginBottom: '1rem' }} />
            <p className="text-muted">Нет предметов для курса {group.course}</p>
            {isAdmin && (
              <button onClick={handleNavigateToSubjects} className="btn btn-primary btn-sm" style={{ marginTop: '1rem' }}>
                <Plus size={16} />
                Создать предмет для этого курса
              </button>
            )}
          </div>
        ) : (
          <div style={{ padding: '1.5rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))', gap: '1rem' }}>
              {groupSubjects.map((subject) => (
                <div key={subject.id} style={{
                  border: '1px solid #e5e7eb',
                  borderRadius: '8px',
                  padding: '1rem',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center'
                }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, marginBottom: '0.25rem' }}>{subject.name}</div>
                    <div style={{ fontSize: '0.875rem', color: '#6b7280' }}>
                      {subject.code}
                      {subject.teacher_name && ` • ${subject.teacher_name}`}
                    </div>
                    <div style={{ fontSize: '0.75rem', color: '#9ca3af', marginTop: '0.25rem' }}>
                      Семестр {subject.semester} • {subject.credits || 3} кредитов
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Students Section */}
      <div className="card">
        <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2>Студенты группы {group.name}</h2>
          {isAdmin && (
            <button onClick={() => setShowStudentModal(true)} className="btn btn-primary btn-sm">
              <Plus size={16} />
              Добавить студента
            </button>
          )}
        </div>

        {students.length === 0 ? (
          <div style={{ padding: '3rem', textAlign: 'center' }}>
            <Users size={64} color="var(--color-muted)" style={{ opacity: 0.3, marginBottom: '1rem' }} />
            <p className="text-muted">В этой группе пока нет студентов</p>
          </div>
        ) : (
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Имя пользователя</th>
                  <th>Номер студента</th>
                  <th>Email</th>
                  <th>Действия</th>
                </tr>
              </thead>
              <tbody>
                {students.map((student) => (
                  <tr key={student.id} style={{ cursor: 'pointer' }} onClick={() => handleStudentClick(student)}>
                    <td>{student.id}</td>
                    <td>
                      <strong>{student.username}</strong>
                    </td>
                    <td>{student.student_number || '-'}</td>
                    <td>{student.email || '-'}</td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <button
                          onClick={() => handleStudentClick(student)}
                          className="btn btn-primary btn-sm"
                        >
                          Просмотр оценок
                        </button>
                        {isAdmin && (
                          <button
                            onClick={() => handleRemoveStudentFromGroup(student.id)}
                            className="btn btn-sm"
                            style={{ backgroundColor: 'var(--color-error)', color: 'white' }}
                            title="Удалить из группы"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Subject modal removed - subjects are now managed globally by course */}

      {/* Modal for adding student */}
      {showStudentModal && (
        <div className="modal-overlay" onClick={() => setShowStudentModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Добавить студента в группу</h2>
              <button onClick={() => setShowStudentModal(false)} className="modal-close">×</button>
            </div>
            
            <div className="modal-body">
              <p className="text-muted" style={{ marginBottom: '1rem' }}>
                Выберите студента для добавления в группу {group.name}
              </p>
              
              {availableStudents.length === 0 ? (
                <p style={{ textAlign: 'center', padding: '2rem', color: '#6b7280' }}>
                  Нет доступных студентов без группы
                </p>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: '400px', overflowY: 'auto' }}>
                  {availableStudents.map((student) => (
                    <div
                      key={student.id}
                      onClick={() => handleAddStudentToGroup(student.id)}
                      style={{
                        padding: '1rem',
                        border: '1px solid #e5e7eb',
                        borderRadius: '8px',
                        cursor: 'pointer',
                        transition: 'all 0.2s'
                      }}
                      onMouseOver={(e) => e.currentTarget.style.backgroundColor = '#f9fafb'}
                      onMouseOut={(e) => e.currentTarget.style.backgroundColor = 'white'}
                    >
                      <div style={{ fontWeight: 600, marginBottom: '0.25rem' }}>
                        {student.username}
                      </div>
                      <div style={{ fontSize: '0.875rem', color: '#6b7280' }}>
                        {student.student_number} • {student.email || 'Нет email'}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="modal-footer">
              <button onClick={() => setShowStudentModal(false)} className="btn btn-secondary">
                Отмена
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default GroupDetails;
