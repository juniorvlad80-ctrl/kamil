import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { ArrowLeft, BookOpen, Plus, Edit2, Trash2, Calendar } from 'lucide-react';
import { format } from 'date-fns';
import { ru } from 'date-fns/locale';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import './Grades.css';

const StudentGrades = () => {
  const { groupId, studentId } = useParams();
  const navigate = useNavigate();
  const { user, isAdmin, isTeacher } = useAuth();
  
  const [student, setStudent] = useState(null);
  const [group, setGroup] = useState(null);
  const [subjects, setSubjects] = useState([]);
  const [grades, setGrades] = useState([]);
  const [loading, setLoading] = useState(true);
  
  const [showModal, setShowModal] = useState(false);
  const [selectedSubject, setSelectedSubject] = useState(null);
  const [gradeForm, setGradeForm] = useState({
    id: null,
    subject_id: '',
    grade_value: '',
    grade_type: 'exam',
    date: new Date().toISOString().split('T')[0],
    notes: ''
  });

  useEffect(() => {
    loadData();
  }, [studentId, groupId]);

  const loadData = async () => {
    try {
      setLoading(true);
      
      // Load student info
      const studentRes = await axios.get(`/api/students/${studentId}`);
      setStudent(studentRes.data.data.student);
      
      // Load group info
      const groupRes = await axios.get(`/api/groups/${groupId}`);
      setGroup(groupRes.data.data.group);
      
      // Load subjects for this group's course
      if (groupRes.data.data.group.course) {
        const subjectsRes = await axios.get(`/api/subjects?course=${groupRes.data.data.group.course}`);
        setSubjects(subjectsRes.data.data.subjects || []);
      }
      
      // Load grades for this student
      const gradesRes = await axios.get(`/api/grades?student_id=${studentId}`);
      setGrades(gradesRes.data.data.grades || []);
      
    } catch (error) {
      console.error('Failed to load data:', error);
      toast.error('Не удалось загрузить данные');
    } finally {
      setLoading(false);
    }
  };

  const canManageSubject = (subjectId) => {
    if (isAdmin) return true;
    if (isTeacher) {
      // Check if this teacher is assigned to this subject
      const subject = subjects.find(s => s.id === subjectId);
      return subject && subject.teacher_user_id === user.id;
    }
    return false;
  };

  const handleAddGrade = (subject) => {
    if (!canManageSubject(subject.id)) {
      toast.error('У вас нет прав для выставления оценок по этому предмету');
      return;
    }
    
    setSelectedSubject(subject);
    setGradeForm({
      id: null,
      subject_id: subject.id,
      grade_value: '',
      grade_type: 'exam',
      date: new Date().toISOString().split('T')[0],
      notes: ''
    });
    setShowModal(true);
  };

  const handleEditGrade = (grade, subject) => {
    if (!canManageSubject(subject.id)) {
      toast.error('У вас нет прав для редактирования оценок по этому предмету');
      return;
    }
    
    setSelectedSubject(subject);
    setGradeForm({
      id: grade.id,
      subject_id: grade.subject_id,
      grade_value: grade.grade_value,
      grade_type: grade.grade_type || 'exam',
      date: grade.date ? new Date(grade.date).toISOString().split('T')[0] : new Date().toISOString().split('T')[0],
      notes: grade.notes || ''
    });
    setShowModal(true);
  };

  const handleSubmitGrade = async (e) => {
    e.preventDefault();
    
    try {
      const payload = {
        user_id: parseInt(studentId),
        subject_id: gradeForm.subject_id,
        grade_value: parseInt(gradeForm.grade_value),
        grade_type: gradeForm.grade_type,
        date: gradeForm.date,
        notes: gradeForm.notes
      };

      if (gradeForm.id) {
        await axios.put(`/api/grades/${gradeForm.id}`, payload);
        toast.success('Оценка обновлена');
      } else {
        await axios.post('/api/grades', payload);
        toast.success('Оценка добавлена');
      }
      
      setShowModal(false);
      loadData();
    } catch (error) {
      console.error('Failed to save grade:', error);
      toast.error(error.response?.data?.message || 'Не удалось сохранить оценку');
    }
  };

  const handleDeleteGrade = async (gradeId, subjectId) => {
    if (!canManageSubject(subjectId)) {
      toast.error('У вас нет прав для удаления оценок по этому предмету');
      return;
    }
    
    if (!window.confirm('Вы уверены, что хотите удалить эту оценку?')) {
      return;
    }
    
    try {
      await axios.delete(`/api/grades/${gradeId}`);
      toast.success('Оценка удалена');
      loadData();
    } catch (error) {
      console.error('Failed to delete grade:', error);
      toast.error('Не удалось удалить оценку');
    }
  };

  const getGradeTypeLabel = (type) => {
    const types = {
      exam: 'Экзамен',
      test: 'Зачет',
      coursework: 'Курсовая',
      lab: 'Лабораторная',
      homework: 'Домашнее задание',
      quiz: 'Контрольная'
    };
    return types[type] || type;
  };

  if (loading) {
    return (
      <div className="flex-center" style={{ height: '400px' }}>
        <div className="loading"></div>
      </div>
    );
  }

  if (!student || !group) {
    return (
      <div className="container">
        <div className="card" style={{ textAlign: 'center', padding: '3rem' }}>
          <h2>Студент не найден</h2>
          <button onClick={() => navigate(`/groups/${groupId}`)} className="btn btn-primary" style={{ marginTop: '1rem' }}>
            Вернуться к группе
          </button>
        </div>
      </div>
    );
  }

  const studentGradesBySubject = subjects.map(subject => {
    const subjectGrades = grades.filter(g => g.subject_id === subject.id);
    const avg = subjectGrades.length > 0
      ? (subjectGrades.reduce((sum, g) => sum + g.grade_value, 0) / subjectGrades.length).toFixed(2)
      : null;
    
    return {
      subject,
      grades: subjectGrades,
      average: avg,
      canManage: canManageSubject(subject.id)
    };
  });

  return (
    <div className="container">
      <div className="page-header">
        <button onClick={() => navigate(`/groups/${groupId}`)} className="btn btn-secondary btn-sm">
          <ArrowLeft size={16} />
          Назад к группе
        </button>
        <div>
          <h1>
            Оценки студента: {student.username}
          </h1>
          <p className="text-muted">
            Группа: {group.name} | Курс: {group.course}
          </p>
        </div>
      </div>

      {studentGradesBySubject.map(({ subject, grades: subjectGrades, average, canManage }) => (
        <div key={subject.id} className="card" style={{ marginBottom: '1.5rem' }}>
          <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <BookOpen size={20} />
                {subject.name}
              </h3>
              {average && (
                <p className="text-muted" style={{ margin: '0.25rem 0 0 0' }}>
                  Средний балл: <strong style={{ color: 'var(--color-primary)' }}>{average}</strong>
                </p>
              )}
            </div>
            {canManage && (
              <button onClick={() => handleAddGrade(subject)} className="btn btn-primary btn-sm">
                <Plus size={16} />
                Добавить оценку
              </button>
            )}
          </div>

          {subjectGrades.length === 0 ? (
            <div style={{ padding: '2rem', textAlign: 'center' }}>
              <p className="text-muted">Оценок по этому предмету пока нет</p>
            </div>
          ) : (
            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    <th>Оценка</th>
                    <th>Тип</th>
                    <th>Дата</th>
                    <th>Примечание</th>
                    {canManage && <th>Действия</th>}
                  </tr>
                </thead>
                <tbody>
                  {subjectGrades.map((grade) => (
                    <tr key={grade.id}>
                      <td>
                        <strong style={{ fontSize: '1.25rem', color: 'var(--color-primary)' }}>
                          {grade.grade_value}
                        </strong>
                      </td>
                      <td>{getGradeTypeLabel(grade.grade_type)}</td>
                      <td>
                        <Calendar size={14} style={{ marginRight: '0.25rem', verticalAlign: 'middle' }} />
                        {grade.date ? format(new Date(grade.date), 'dd MMM yyyy', { locale: ru }) : '-'}
                      </td>
                      <td>{grade.notes || '-'}</td>
                      {canManage && (
                        <td>
                          <div style={{ display: 'flex', gap: '0.5rem' }}>
                            <button
                              onClick={() => handleEditGrade(grade, subject)}
                              className="btn btn-sm"
                              style={{ padding: '0.25rem 0.5rem' }}
                            >
                              <Edit2 size={14} />
                            </button>
                            <button
                              onClick={() => handleDeleteGrade(grade.id, subject.id)}
                              className="btn btn-sm"
                              style={{ padding: '0.25rem 0.5rem', backgroundColor: 'var(--color-error)', color: 'white' }}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ))}

      {/* Modal for adding/editing grade */}
      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{gradeForm.id ? 'Редактировать оценку' : 'Добавить оценку'}</h2>
              <button onClick={() => setShowModal(false)} className="modal-close">×</button>
            </div>
            
            <form onSubmit={handleSubmitGrade}>
              <div className="modal-body">
                <div className="form-group">
                  <label>Предмет</label>
                  <input
                    type="text"
                    className="form-input"
                    value={selectedSubject?.name || ''}
                    disabled
                  />
                </div>

                <div className="form-group">
                  <label>Оценка *</label>
                  <input
                    type="number"
                    className="form-input"
                    min="0"
                    max="100"
                    value={gradeForm.grade_value}
                    onChange={(e) => setGradeForm({ ...gradeForm, grade_value: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Тип оценки *</label>
                  <select
                    className="form-input"
                    value={gradeForm.grade_type}
                    onChange={(e) => setGradeForm({ ...gradeForm, grade_type: e.target.value })}
                    required
                  >
                    <option value="exam">Экзамен</option>
                    <option value="test">Зачет</option>
                    <option value="coursework">Курсовая</option>
                    <option value="lab">Лабораторная</option>
                    <option value="homework">Домашнее задание</option>
                    <option value="quiz">Контрольная</option>
                  </select>
                </div>

                <div className="form-group">
                  <label>Дата *</label>
                  <input
                    type="date"
                    className="form-input"
                    value={gradeForm.date}
                    onChange={(e) => setGradeForm({ ...gradeForm, date: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Примечание</label>
                  <textarea
                    className="form-input"
                    rows="3"
                    value={gradeForm.notes}
                    onChange={(e) => setGradeForm({ ...gradeForm, notes: e.target.value })}
                    placeholder="Комментарий к оценке (необязательно)"
                  />
                </div>
              </div>

              <div className="modal-footer">
                <button type="button" onClick={() => setShowModal(false)} className="btn btn-secondary">
                  Отмена
                </button>
                <button type="submit" className="btn btn-primary">
                  {gradeForm.id ? 'Сохранить' : 'Добавить'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default StudentGrades;
