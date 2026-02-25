import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { BookOpen, Calendar, GraduationCap } from 'lucide-react';
import { format } from 'date-fns';
import { ru } from 'date-fns/locale';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import './Grades.css';

const MyGrades = () => {
  const { user, isStudent } = useAuth();
  const [grades, setGrades] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [group, setGroup] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadMyGrades();
  }, [user]);

  const loadMyGrades = async () => {
    try {
      setLoading(true);
      
      // For students, load their own grades
      if (isStudent) {
        // Load student info to get group
        const studentRes = await axios.get(`/api/students/${user.id}`);
        const studentData = studentRes.data.data.student;
        
        if (studentData.group_id) {
          // Load group info
          const groupRes = await axios.get(`/api/groups/${studentData.group_id}`);
          setGroup(groupRes.data.data.group);
          
          // Load subjects for this course
          if (groupRes.data.data.group.course) {
            const subjectsRes = await axios.get(`/api/subjects?course=${groupRes.data.data.group.course}`);
            setSubjects(subjectsRes.data.data.subjects || []);
          }
        }
        
        // Load grades for this student
        const gradesRes = await axios.get(`/api/grades?student_id=${user.id}`);
        setGrades(gradesRes.data.data.grades || []);
      } else {
        // For teachers/admins, show all grades
        const gradesRes = await axios.get('/api/grades?limit=100');
        setGrades(gradesRes.data.data.grades || []);
      }
      
    } catch (error) {
      console.error('Failed to load grades:', error);
      toast.error('Не удалось загрузить оценки');
    } finally {
      setLoading(false);
    }
  };

  const getGradeTypeLabel = (type) => {
    const types = {
      exam: 'Экзамен',
      midterm: 'Промежуточный',
      quiz: 'Контрольная',
      homework: 'Домашнее задание',
      project: 'Проект',
      attendance: 'Посещаемость',
      test: 'Зачет',
      coursework: 'Курсовая',
      lab: 'Лабораторная'
    };
    return types[type] || type;
  };

  const getGradeColor = (grade) => {
    if (grade >= 90) return 'var(--color-success)';
    if (grade >= 75) return 'var(--color-primary)';
    if (grade >= 60) return 'var(--color-accent)';
    return 'var(--color-error)';
  };

  if (loading) {
    return (
      <div className="flex-center" style={{ height: '400px' }}>
        <div className="loading"></div>
      </div>
    );
  }

  // Student view - grouped by subject
  if (isStudent) {
    const gradesBySubject = subjects.map(subject => {
      const subjectGrades = grades.filter(g => g.subject_id === subject.id);
      const avg = subjectGrades.length > 0
        ? (subjectGrades.reduce((sum, g) => sum + parseFloat(g.grade || 0), 0) / subjectGrades.length).toFixed(2)
        : null;
      
      return {
        subject,
        grades: subjectGrades,
        average: avg
      };
    });

    const overallAverage = grades.length > 0
      ? (grades.reduce((sum, g) => sum + parseFloat(g.grade || 0), 0) / grades.length).toFixed(2)
      : null;

    return (
      <div className="container">
        <div className="page-header">
          <div>
            <h1>
              <GraduationCap size={32} style={{ marginRight: '0.5rem', verticalAlign: 'middle' }} />
              Мои оценки
            </h1>
            <p className="text-muted">
              {group ? `Группа: ${group.name} | Курс: ${group.course}` : 'Просмотр ваших оценок'}
            </p>
          </div>
        </div>

        {overallAverage && (
          <div className="card" style={{ marginBottom: '1.5rem', padding: '1.5rem', textAlign: 'center' }}>
            <div style={{ fontSize: '0.875rem', color: '#6b7280', marginBottom: '0.5rem' }}>
              Общий средний балл
            </div>
            <div style={{ fontSize: '3rem', fontWeight: 'bold', color: getGradeColor(parseFloat(overallAverage)) }}>
              {overallAverage}
            </div>
          </div>
        )}

        {grades.length === 0 ? (
          <div className="card" style={{ textAlign: 'center', padding: '3rem' }}>
            <BookOpen size={64} color="var(--color-muted)" style={{ opacity: 0.3, marginBottom: '1rem' }} />
            <h2>Оценок пока нет</h2>
            <p className="text-muted">Ваши оценки будут отображаться здесь после того, как преподаватели их выставят</p>
          </div>
        ) : (
          gradesBySubject.map(({ subject, grades: subjectGrades, average }) => (
            <div key={subject.id} className="card" style={{ marginBottom: '1.5rem' }}>
              <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <BookOpen size={20} />
                    {subject.name}
                  </h3>
                  <p className="text-muted" style={{ margin: '0.25rem 0 0 0', fontSize: '0.875rem' }}>
                    {subject.code}
                    {subject.teacher_name && ` • Преподаватель: ${subject.teacher_name}`}
                  </p>
                </div>
                {average && (
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '0.75rem', color: '#6b7280', marginBottom: '0.25rem' }}>
                      Средний балл
                    </div>
                    <div style={{ fontSize: '1.5rem', fontWeight: 'bold', color: getGradeColor(parseFloat(average)) }}>
                      {average}
                    </div>
                  </div>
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
                      </tr>
                    </thead>
                    <tbody>
                      {subjectGrades.map((grade) => (
                        <tr key={grade.id}>
                          <td>
                            <strong style={{ 
                              fontSize: '1.25rem', 
                              color: getGradeColor(parseFloat(grade.grade || 0))
                            }}>
                              {grade.grade || grade.grade_value || '-'}
                            </strong>
                          </td>
                          <td>
                            <span className="badge badge-info">
                              {getGradeTypeLabel(grade.type || grade.grade_type)}
                            </span>
                          </td>
                          <td>
                            <Calendar size={14} style={{ marginRight: '0.25rem', verticalAlign: 'middle' }} />
                            {grade.date ? format(new Date(grade.date), 'dd MMM yyyy', { locale: ru }) : '-'}
                          </td>
                          <td>{grade.comment || grade.notes || '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    );
  }

  // Teacher/Admin view - all grades
  return (
    <div className="container">
      <div className="page-header">
        <div>
          <h1>
            <BookOpen size={32} style={{ marginRight: '0.5rem', verticalAlign: 'middle' }} />
            Все оценки
          </h1>
          <p className="text-muted">Просмотр всех оценок студентов</p>
        </div>
      </div>

      {grades.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '3rem' }}>
          <BookOpen size={64} color="var(--color-muted)" style={{ opacity: 0.3, marginBottom: '1rem' }} />
          <h2>Оценок пока нет</h2>
          <p className="text-muted">Оценки будут отображаться здесь после их выставления</p>
        </div>
      ) : (
        <div className="card">
          <div className="table-container">
            <table className="table">
              <thead>
                <tr>
                  <th>Студент</th>
                  <th>Предмет</th>
                  <th>Оценка</th>
                  <th>Тип</th>
                  <th>Дата</th>
                  <th>Примечание</th>
                </tr>
              </thead>
              <tbody>
                {grades.map((grade) => (
                  <tr key={grade.id}>
                    <td><strong>{grade.student_name || grade.username || '-'}</strong></td>
                    <td>{grade.subject_name || '-'}</td>
                    <td>
                      <strong style={{ 
                        fontSize: '1.25rem', 
                        color: getGradeColor(parseFloat(grade.grade || grade.grade_value || 0))
                      }}>
                        {grade.grade || grade.grade_value || '-'}
                      </strong>
                    </td>
                    <td>
                      <span className="badge badge-info">
                        {getGradeTypeLabel(grade.type || grade.grade_type)}
                      </span>
                    </td>
                    <td>
                      {grade.date ? format(new Date(grade.date), 'dd MMM yyyy', { locale: ru }) : '-'}
                    </td>
                    <td>{grade.comment || grade.notes || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default MyGrades;
