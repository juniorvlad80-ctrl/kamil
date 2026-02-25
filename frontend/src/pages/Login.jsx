import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import axios from 'axios';
import { Database, Lock, User, Shield, BookOpen, GraduationCap, RefreshCw } from 'lucide-react';
import './Login.css';

const Login = () => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [selectedRole, setSelectedRole] = useState(null);
  const [captcha, setCaptcha] = useState(null);
  const [captchaAnswer, setCaptchaAnswer] = useState('');
  const [captchaLoading, setCaptchaLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();

  const fetchCaptcha = async () => {
    setCaptchaLoading(true);
    try {
      const response = await axios.get('/api/captcha/generate');
      setCaptcha(response.data.data);
      setCaptchaAnswer('');
    } catch (error) {
      console.error('Failed to fetch captcha:', error);
    } finally {
      setCaptchaLoading(false);
    }
  };

  useEffect(() => {
    if (selectedRole) {
      fetchCaptcha();
    }
  }, [selectedRole]);

  const roles = [
    {
      id: 'admin',
      title: 'Администратор',
      icon: Shield,
      description: 'Управление пользователями, предметами, группами и резервным копированием',
      color: '#3b82f6'
    },
    {
      id: 'teacher',
      title: 'Преподаватель',
      icon: BookOpen,
      description: 'Выставление и редактирование оценок студентов',
      color: '#10b981'
    },
    {
      id: 'student',
      title: 'Студент',
      icon: GraduationCap,
      description: 'Просмотр своих оценок и успеваемости',
      color: '#f59e0b'
    }
  ];

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    
    const success = await login(username, password, captcha?.id, captchaAnswer);
    
    if (success) {
      navigate('/dashboard');
    } else {
      fetchCaptcha();
    }
    
    setLoading(false);
  };

  const handleRefreshCaptcha = (e) => {
    e.preventDefault();
    fetchCaptcha();
  };

  return (
    <div className="login-container">
      <div className="login-card">
        <div className="login-header">
          <Database size={48} className="login-icon" />
          <h1>University Data</h1>
          <p>Выберите свою роль для входа</p>
        </div>

        {!selectedRole ? (
          <div className="role-selection">
            {roles.map((role) => {
              const Icon = role.icon;
              return (
                <div
                  key={role.id}
                  className="role-card"
                  onClick={() => setSelectedRole(role.id)}
                  style={{ borderColor: role.color }}
                >
                  <Icon size={40} style={{ color: role.color }} />
                  <h3>{role.title}</h3>
                  <p>{role.description}</p>
                </div>
              );
            })}
          </div>
        ) : (
          <>
            <div className="selected-role-header">
              <button
                type="button"
                className="back-button"
                onClick={() => setSelectedRole(null)}
              >
                ← Назад
              </button>
              <div className="selected-role-info">
                {(() => {
                  const role = roles.find(r => r.id === selectedRole);
                  const Icon = role.icon;
                  return (
                    <>
                      <Icon size={24} style={{ color: role.color }} />
                      <span>{role.title}</span>
                    </>
                  );
                })()}
              </div>
            </div>

            <form onSubmit={handleSubmit} className="login-form">
          <div className="form-group">
            <label htmlFor="username" className="form-label">
              <User size={16} />
              Имя пользователя
            </label>
            <input
              id="username"
              type="text"
              className="form-input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Введите имя пользователя"
              required
              autoComplete="username"
            />
          </div>

          <div className="form-group">
            <label htmlFor="password" className="form-label">
              <Lock size={16} />
              Пароль
            </label>
            <input
              id="password"
              type="password"
              className="form-input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Введите пароль"
              required
              autoComplete="current-password"
            />
          </div>

          <div className="form-group">
            <label className="form-label">
              <Shield size={16} />
              Проверка
            </label>
            <div className="captcha-container">
              <div className="captcha-question">
                {captchaLoading ? 'Загрузка...' : captcha?.question}
              </div>
              <button 
                type="button" 
                className="captcha-refresh"
                onClick={handleRefreshCaptcha}
                disabled={captchaLoading}
              >
                <RefreshCw size={16} />
              </button>
            </div>
            <input
              type="text"
              className="form-input"
              value={captchaAnswer}
              onChange={(e) => setCaptchaAnswer(e.target.value)}
              placeholder="Введите ответ"
              required
            />
          </div>

              <button type="submit" className="btn btn-primary btn-lg" disabled={loading || captchaLoading} style={{ width: '100%' }}>
                {loading ? <div className="loading"></div> : 'Войти'}
              </button>
            </form>

            <div className="login-footer">
              <p className="text-sm text-muted">
                {selectedRole === 'admin' && 'Суперадмин: superadmin / Admin123!'}
                {selectedRole === 'teacher' && 'Войдите используя учетные данные преподавателя'}
                {selectedRole === 'student' && 'Войдите используя учетные данные студента'}
              </p>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default Login;
