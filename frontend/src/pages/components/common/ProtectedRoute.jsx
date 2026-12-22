import { useEffect } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import Loader from './Loader';

const normalizeRole = (role) => {
  if (role === 'admin') return 'super_admin';
  if (role === 'local_guide') return 'guide';
  if (role === 'traveller') return 'user';
  return role;
};

const ProtectedRoute = ({ children, allowedRoles = ['user', 'super_admin'] }) => {
  const { isAuthenticated, user, loading, openLoginModal } = useAuth();

  useEffect(() => {
    if (!loading && !isAuthenticated) {
      openLoginModal('login');
    }
  }, [loading, isAuthenticated, openLoginModal]);

  if (loading) {
    return <Loader fullPage message="Verifying your session..." />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  const userRole = normalizeRole(user?.role);
  const normalizedAllowed = allowedRoles.map(normalizeRole);

  if (allowedRoles.length && !normalizedAllowed.includes(userRole)) {
    return <Navigate to="/" replace />;
  }

  return children;
};

export default ProtectedRoute;
