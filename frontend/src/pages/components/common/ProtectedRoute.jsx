import { useEffect } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../../context/AuthContext';
import Loader from './Loader';

const ProtectedRoute = ({ children, allowedRoles = ['traveller', 'admin'] }) => {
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

  if (allowedRoles.length && !allowedRoles.includes(user.role)) {
    return <Navigate to="/" replace />;
  }

  return children;
};

export default ProtectedRoute;
