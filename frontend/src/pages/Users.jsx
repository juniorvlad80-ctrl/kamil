import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { Users as UsersIcon, Plus, Edit2, Trash2, Shield, BookOpen, GraduationCap, CheckCircle, XCircle } from 'lucide-react';
import axios from 'axios';
import toast from 'react-hot-toast';

const Users = () => {
  const { user, canManageUsers, canCreateAdmin, canCreateTeacher, canCreateStudent } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [formData, setFormData] = useState({
    username: '',
    email: '',
    password: '',
    role: 'student'
  });

  useEffect(() => {
    if (canManageUsers) {
      fetchUsers();
    }
  }, [canManageUsers]);

  const fetchUsers = async () => {
    try {
      setLoading(true);
      const response = await axios.get('/api/users');
      setUsers(response.data.data.users);
    } catch (error) {
      toast.error('Не удалось загрузить пользователей');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    try {
      if (editingUser) {
        // Update user
        await axios.put(`/api/users/${editingUser.id}`, {
          email: formData.email,
          role: formData.role,
          is_active: formData.is_active
        });
        toast.success('Пользователь обновлен');
      } else {
        // Create user
        await axios.post('/api/users', formData);
        toast.success('Пользователь создан');
      }
      
      setShowModal(false);
      setEditingUser(null);
      setFormData({ username: '', email: '', password: '', role: 'student' });
      fetchUsers();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Ошибка операции');
    }
  };

  const handleDelete = async (userId) => {
    if (!window.confirm('Вы уверены, что хотите удалить этого пользователя?')) {
      return;
    }
    
    try {
      await axios.delete(`/api/users/${userId}`);
      toast.success('Пользователь удален');
      fetchUsers();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Ошибка удаления');
    }
  };

  const handleEdit = (user) => {
    setEditingUser(user);
    setFormData({
      username: user.username,
      email: user.email,
      password: '',
      role: user.role,
      is_active: user.is_active
    });
    setShowModal(true);
  };

  const handleCreateNew = () => {
    setEditingUser(null);
    setFormData({ username: '', email: '', password: '', role: 'student' });
    setShowModal(true);
  };

  const getRoleIcon = (role) => {
    switch (role) {
      case 'superadmin':
      case 'sysadmin':
      case 'admin':
        return <Shield size={18} className="text-blue-500" />;
      case 'teacher':
        return <BookOpen size={18} className="text-green-500" />;
      case 'student':
        return <GraduationCap size={18} className="text-orange-500" />;
      default:
        return null;
    }
  };

  const getRoleLabel = (role) => {
    const labels = {
      superadmin: 'Суперадмин',
      sysadmin: 'Системный админ',
      admin: 'Администратор',
      teacher: 'Преподаватель',
      student: 'Студент'
    };
    return labels[role] || role;
  };

  const canCreateRole = (role) => {
    if (role === 'superadmin' || role === 'sysadmin' || role === 'admin') {
      return canCreateAdmin;
    } else if (role === 'teacher') {
      return canCreateTeacher;
    } else if (role === 'student') {
      return canCreateStudent;
    }
    return false;
  };

  if (!canManageUsers) {
    return (
      <div className="access-denied">
        <h2>Доступ запрещен</h2>
        <p>У вас нет прав для управления пользователями.</p>
      </div>
    );
  }

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="header-content">
          <div className="header-icon">
            <UsersIcon size={32} />
          </div>
          <div>
            <h1 className="page-title">Управление пользователями</h1>
            <p className="page-subtitle">Создавайте и управляйте учетными записями пользователей</p>
          </div>
        </div>
        <button className="btn btn-primary" onClick={handleCreateNew}>
          <Plus size={20} />
          Создать пользователя
        </button>
      </div>

      {loading ? (
        <div className="loading-container">
          <div className="loading"></div>
        </div>
      ) : (
        <div className="card">
          <div className="table-responsive">
            <table className="table">
              <thead>
                <tr>
                  <th>Пользователь</th>
                  <th>Email</th>
                  <th>Роль</th>
                  <th>Статус</th>
                  <th>Дата создания</th>
                  <th>Действия</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id}>
                    <td>
                      <div className="user-info">
                        {getRoleIcon(user.role)}
                        <span className="font-medium">{user.username}</span>
                      </div>
                    </td>
                    <td>{user.email}</td>
                    <td>
                      <span className="badge badge-info">
                        {getRoleLabel(user.role)}
                      </span>
                    </td>
                    <td>
                      {user.is_active ? (
                        <span className="status-badge status-success">
                          <CheckCircle size={16} />
                          Активен
                        </span>
                      ) : (
                        <span className="status-badge status-error">
                          <XCircle size={16} />
                          Неактивен
                        </span>
                      )}
                    </td>
                    <td>{new Date(user.created_at).toLocaleDateString('ru-RU')}</td>
                    <td>
                      <div className="action-buttons">
                        <button
                          className="btn btn-sm btn-secondary"
                          onClick={() => handleEdit(user)}
                          title="Edit"
                        >
                          <Edit2 size={16} />
                        </button>
                        <button
                          className="btn btn-sm btn-danger"
                          onClick={() => handleDelete(user.id)}
                          title="Delete"
                          disabled={user.id === window.currentUserId}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>{editingUser ? 'Редактировать пользователя' : 'Создать пользователя'}</h2>
              <button className="modal-close" onClick={() => setShowModal(false)}>×</button>
            </div>
            
            <form onSubmit={handleSubmit}>
              <div className="modal-body">
                {!editingUser && (
                  <div className="form-group">
                    <label className="form-label">Имя пользователя</label>
                    <input
                      type="text"
                      className="form-input"
                      value={formData.username}
                      onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                      required
                      disabled={editingUser}
                    />
                  </div>
                )}
                
                <div className="form-group">
                  <label className="form-label">Email</label>
                  <input
                    type="email"
                    className="form-input"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    required
                  />
                </div>
                
                {!editingUser && (
                  <div className="form-group">
                    <label className="form-label">Пароль</label>
                    <input
                      type="password"
                      className="form-input"
                      value={formData.password}
                      onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                      required={!editingUser}
                      minLength="6"
                    />
                  </div>
                )}
                
                <div className="form-group">
                  <label className="form-label">Роль</label>
                  <select
                    className="form-input"
                    value={formData.role}
                    onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                    required
                  >
                    {canCreateStudent && <option value="student">Студент</option>}
                    {canCreateTeacher && <option value="teacher">Преподаватель</option>}
                    {canCreateAdmin && <option value="admin">Администратор</option>}
                    {canCreateAdmin && <option value="sysadmin">Системный админ</option>}
                    {canCreateAdmin && <option value="superadmin">Суперадмин</option>}
                  </select>
                </div>
                
                {editingUser && (
                  <div className="form-group">
                    <label className="checkbox-label">
                      <input
                        type="checkbox"
                        checked={formData.is_active}
                        onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                      />
                      <span>Активный аккаунт</span>
                    </label>
                  </div>
                )}
              </div>
              
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>
                  Отмена
                </button>
                <button type="submit" className="btn btn-primary">
                  {editingUser ? 'Сохранить' : 'Создать'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Users;
