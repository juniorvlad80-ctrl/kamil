import React, { createContext, useContext, useState, useEffect } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';

const AuthContext = createContext(null);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token) {
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
      loadUser();
    } else {
      setLoading(false);
    }
  }, []);

  const loadUser = async () => {
    try {
      const response = await axios.get('/api/auth/profile');
      setUser(response.data.data.user);
    } catch (error) {
      console.error('Failed to load user:', error);
      localStorage.removeItem('token');
      delete axios.defaults.headers.common['Authorization'];
    } finally {
      setLoading(false);
    }
  };

  const login = async (username, password, captchaId, captchaAnswer) => {
    try {
      const response = await axios.post('/api/auth/login', { 
        username, 
        password,
        captchaId,
        captchaAnswer
      });
      const { token, user } = response.data.data;
      
      localStorage.setItem('token', token);
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
      setUser(user);
      
      toast.success('Login successful!');
      return true;
    } catch (error) {
      const message = error.response?.data?.message || 'Login failed';
      toast.error(message);
      return false;
    }
  };

  const logout = async () => {
    try {
      await axios.post('/api/auth/logout');
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      localStorage.removeItem('token');
      delete axios.defaults.headers.common['Authorization'];
      setUser(null);
      toast.success('Logged out successfully');
    }
  };

  const value = {
    user,
    loading,
    login,
    logout,
    // Role checks
    isSuperAdmin: user?.role === 'superadmin',
    isSysAdmin: user && ['superadmin', 'sysadmin'].includes(user.role),
    isAdmin: user && ['superadmin', 'sysadmin', 'admin'].includes(user.role),
    isTeacher: user?.role === 'teacher',
    isStudent: user?.role === 'student',
    // Permission checks
    canManageUsers: user && ['superadmin', 'sysadmin', 'admin'].includes(user.role),
    canManageBackups: user && ['superadmin', 'sysadmin', 'admin'].includes(user.role),
    canManageGrades: user && ['superadmin', 'sysadmin', 'admin', 'teacher'].includes(user.role),
    canViewGrades: user && ['superadmin', 'sysadmin', 'admin', 'teacher', 'student'].includes(user.role),
    // Role creation permissions
    canCreateAdmin: user?.role === 'superadmin',
    canCreateTeacher: user && ['superadmin', 'sysadmin', 'admin'].includes(user.role),
    canCreateStudent: user && ['superadmin', 'sysadmin', 'admin'].includes(user.role)
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
