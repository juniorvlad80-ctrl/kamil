import React from 'react';
import { Outlet, NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Database, Users, BookOpen, GraduationCap, BarChart3, HardDrive, RotateCcw, LogOut, UserCog } from 'lucide-react';
import './Layout.css';

const Layout = () => {
  const { user, logout, isAdmin, canManageUsers, isTeacher, isStudent } = useAuth();

  const navItems = [
    { path: '/dashboard', label: 'Главная', icon: BarChart3 },
  ];

  // Admin-only sections
  if (canManageUsers) {
    navItems.push({ path: '/users', label: 'Пользователи', icon: UserCog });
  }

  // Admin and Teacher sections
  if (!isStudent) {
    navItems.push(
      { path: '/groups', label: 'Группы', icon: GraduationCap },
      { path: '/subjects', label: 'Предметы', icon: BookOpen }
    );
  }

  // Teacher assignments removed - now handled directly in Subjects page

  // Admin-only backup management
  if (isAdmin) {
    navItems.push(
      { path: '/backups', label: 'Резервные копии', icon: HardDrive },
      { path: '/restore', label: 'Восстановление', icon: RotateCcw } // Only logical restore
    );
  }

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="sidebar-header">
          <Database size={32} />
          <h1>University Data</h1>
        </div>
        
        <nav className="sidebar-nav">
          {navItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
            >
              <item.icon size={20} />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="user-info">
            <div className="user-avatar">{user?.username?.[0]?.toUpperCase()}</div>
            <div>
              <div className="user-name">{user?.username}</div>
              <div className="user-role">{user?.role}</div>
            </div>
          </div>
          <button onClick={logout} className="btn btn-secondary btn-sm">
            <LogOut size={16} />
            Выйти
          </button>
        </div>
      </aside>

      <main className="main-content">
        <Outlet />
      </main>
    </div>
  );
};

export default Layout;
