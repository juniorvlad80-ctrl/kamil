import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import toast from 'react-hot-toast';
import { GraduationCap, Plus, Users, ArrowRight, UserPlus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import './Groups.css';

const Groups = () => {
  const navigate = useNavigate();
  const { isAdmin } = useAuth();
  const [groups, setGroups] = useState([]);
  const [availableStudents, setAvailableStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showStudentModal, setShowStudentModal] = useState(false);
  const [selectedGroupId, setSelectedGroupId] = useState(null);

  useEffect(() => {
    loadGroups();
  }, []);

  const loadGroups = async () => {
    try {
      const response = await axios.get('/api/groups');
      setGroups(response.data.data.groups);
      
      // Load students without groups if admin
      if (isAdmin) {
        const studentsRes = await axios.get('/api/students?limit=1000');
        const studentsWithoutGroup = studentsRes.data.data.students.filter(s => !s.group_id);
        setAvailableStudents(studentsWithoutGroup);
      }
    } catch (error) {
      toast.error('Не удалось загрузить группы');
    } finally {
      setLoading(false);
    }
  };

  const handleGroupClick = (groupId) => {
    navigate(`/groups/${groupId}`);
  };

  const handleOpenAddStudentModal = (groupId, e) => {
    e.stopPropagation();
    setSelectedGroupId(groupId);
    setShowStudentModal(true);
  };

  const handleAddStudentToGroup = async (studentId) => {
    try {
      await axios.put(`/api/students/${studentId}`, {
        groupId: selectedGroupId
      });
      toast.success('Студент добавлен в группу');
      
      // Remove student from available list immediately
      setAvailableStudents(prev => prev.filter(s => s.id !== studentId));
      
      setShowStudentModal(false);
      loadGroups();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Ошибка добавления студента');
    }
  };

  if (loading) {
    return (
      <div className="flex-center" style={{ height: '400px' }}>
        <div className="loading"></div>
      </div>
    );
  }

  return (
    <div className="container">
      <div className="page-header">
        <div>
          <h1>
            <GraduationCap size={32} style={{ marginRight: '0.5rem', verticalAlign: 'middle' }} />
            Группы
          </h1>
          <p className="text-muted">Выберите группу для просмотра студентов</p>
        </div>
      </div>

      {groups.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '3rem' }}>
          <GraduationCap size={64} color="var(--color-muted)" style={{ opacity: 0.3, marginBottom: '1rem' }} />
          <h2>Групп пока нет</h2>
          <p className="text-muted">Группы будут отображаться здесь после создания</p>
        </div>
      ) : (
        <div className="groups-grid">
          {groups.map((group) => (
            <div
              key={group.id}
              className="group-card"
              onClick={() => handleGroupClick(group.id)}
            >
              <div className="group-card-header">
                <div className="group-icon">
                  <GraduationCap size={32} />
                </div>
                <h3>{group.name}</h3>
              </div>
              
              <div className="group-card-body">
                <div className="group-info-row">
                  <span className="group-info-label">Курс:</span>
                  <span className="group-info-value">{group.course}</span>
                </div>
                
                {group.faculty && (
                  <div className="group-info-row">
                    <span className="group-info-label">Факультет:</span>
                    <span className="group-info-value">{group.faculty}</span>
                  </div>
                )}
                
                <div className="group-info-row">
                  <span className="group-info-label">
                    <Users size={14} style={{ marginRight: '0.25rem', verticalAlign: 'middle' }} />
                    Студентов:
                  </span>
                  <span className="group-info-value badge badge-primary">
                    {group.student_count || 0}
                  </span>
                </div>
              </div>
              
              <div className="group-card-footer">
                <button className="btn btn-primary btn-sm" style={{ flex: 1 }}>
                  Открыть группу
                  <ArrowRight size={16} style={{ marginLeft: '0.5rem' }} />
                </button>
                {isAdmin && (
                  <button 
                    className="btn btn-secondary btn-sm"
                    onClick={(e) => handleOpenAddStudentModal(group.id, e)}
                    style={{ marginLeft: '0.5rem' }}
                    title="Добавить студента"
                  >
                    <UserPlus size={16} />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal for adding student to group */}
      {showStudentModal && (
        <div className="modal-overlay" onClick={() => setShowStudentModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Добавить студента в группу</h2>
              <button onClick={() => setShowStudentModal(false)} className="modal-close">×</button>
            </div>
            
            <div className="modal-body">
              <p className="text-muted" style={{ marginBottom: '1rem' }}>
                Выберите студента для добавления в группу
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

export default Groups;
