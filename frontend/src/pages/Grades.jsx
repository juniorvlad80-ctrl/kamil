import React, { useState, useEffect } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import { BarChart3, Plus } from 'lucide-react';

const Grades = () => {
  const [grades, setGrades] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadGrades();
  }, []);

  const loadGrades = async () => {
    try {
      const response = await axios.get('/api/grades?limit=100');
      setGrades(response.data.data.grades);
    } catch (error) {
      toast.error('Failed to load grades');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div className="flex-between mb-4">
        <div>
          <h1>Grades</h1>
          <p className="text-muted">View and manage student grades</p>
        </div>
        <button className="btn btn-primary"><Plus size={16} /> Add Grade</button>
      </div>

      {loading ? (
        <div className="flex-center" style={{ height: '400px' }}><div className="loading"></div></div>
      ) : (
        <div className="table-container">
          <table>
            <thead>
              <tr>
                <th>Student</th>
                <th>Subject</th>
                <th>Type</th>
                <th>Grade</th>
                <th>Date</th>
                <th>Teacher</th>
              </tr>
            </thead>
            <tbody>
              {grades.map((grade) => (
                <tr key={grade.id}>
                  <td>{grade.student_name}</td>
                  <td>{grade.subject_name}</td>
                  <td><span className="badge badge-info">{grade.type}</span></td>
                  <td><strong>{grade.grade.toFixed(1)}</strong></td>
                  <td>{new Date(grade.date).toLocaleDateString()}</td>
                  <td>{grade.teacher_name || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default Grades;
