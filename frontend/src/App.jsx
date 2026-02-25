import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Students from './pages/Students';
import Groups from './pages/Groups';
import GroupDetails from './pages/GroupDetails';
import StudentGrades from './pages/StudentGrades';
import MyGrades from './pages/MyGrades';
import Subjects from './pages/Subjects';
// TeacherAssignments removed - teachers now assigned directly in Subjects
import Backups from './pages/Backups';
import RestoreManager from './pages/RestoreManager'; // Only logical restore
import Users from './pages/Users';

const PrivateRoute = ({ children }) => {
  const { user, loading } = useAuth();
  
  if (loading) {
    return <div className="flex-center" style={{ height: '100vh' }}><div className="loading"></div></div>;
  }
  
  return user ? children : <Navigate to="/login" />;
};

const AdminRoute = ({ children }) => {
  const { user, loading } = useAuth();
  
  if (loading) {
    return <div className="flex-center" style={{ height: '100vh' }}><div className="loading"></div></div>;
  }
  
  if (!user) {
    return <Navigate to="/login" />;
  }
  
  if (!['superadmin', 'sysadmin', 'admin'].includes(user.role)) {
    return <Navigate to="/dashboard" />;
  }
  
  return children;
};

function App() {
  return (
    <AuthProvider>
      <Router>
        <Toaster position="top-right" />
        <Routes>
          <Route path="/login" element={<Login />} />
          
          <Route path="/" element={<PrivateRoute><Layout /></PrivateRoute>}>
            <Route index element={<Navigate to="/dashboard" />} />
            <Route path="dashboard" element={<Dashboard />} />
            <Route path="users" element={<AdminRoute><Users /></AdminRoute>} />
            <Route path="students" element={<Students />} />
            <Route path="groups" element={<Groups />} />
            <Route path="groups/:groupId" element={<GroupDetails />} />
            <Route path="groups/:groupId/students/:studentId" element={<StudentGrades />} />
            <Route path="grades" element={<MyGrades />} />
            <Route path="subjects" element={<Subjects />} />
            {/* TeacherAssignments route removed - use Subjects page to assign teachers */}
            <Route path="backups" element={<AdminRoute><Backups /></AdminRoute>} />
            <Route path="restore" element={<AdminRoute><RestoreManager /></AdminRoute>} />
          </Route>
        </Routes>
      </Router>
    </AuthProvider>
  );
}

export default App;
