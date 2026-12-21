import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import api, { setUnauthorizedHandler } from '../services/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('voyantra_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem('voyantra_token')));
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState('login');

  const clearSession = useCallback(() => {
    localStorage.removeItem('voyantra_token');
    localStorage.removeItem('voyantra_user');
    setUser(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearSession();
    });
  }, [clearSession]);

  useEffect(() => {
    const controller = new AbortController();
    const token = localStorage.getItem('voyantra_token');

    if (!token) {
      return () => controller.abort();
    }

    api
      .get('/auth/me', { signal: controller.signal })
      .then((res) => {
        if (res.data?.data?.user) {
          setUser(res.data.data.user);
          localStorage.setItem('voyantra_user', JSON.stringify(res.data.data.user));
        }
      })
      .catch(() => {
        clearSession();
      })
      .finally(() => {
        setLoading(false);
      });

    return () => controller.abort();
  }, [clearSession]);

  const persistAuth = (data) => {
    if (data?.token) {
      localStorage.setItem('voyantra_token', data.token);
    }
    if (data?.user) {
      localStorage.setItem('voyantra_user', JSON.stringify(data.user));
      setUser(data.user);
    }
  };

  const login = async ({ email, password }) => {
    const res = await api.post('/auth/login', { email, password });
    persistAuth(res.data.data);
    setAuthModalOpen(false);
    toast.success(`Welcome back, ${res.data.data.user.firstName}!`);
    return res.data.data.user;
  };

  const register = async ({ fullName, email, password, role = 'traveller' }) => {
    const res = await api.post('/auth/register', { fullName, email, password, role });
    persistAuth(res.data.data);
    setAuthModalOpen(false);
    toast.success(`Welcome to VOYANTRA, ${res.data.data.user.firstName}!`);
    return res.data.data.user;
  };

  const loginWithGoogle = async (idToken, role = 'traveller') => {
    const res = await api.post('/auth/google', { idToken, role });
    persistAuth(res.data.data);
    setAuthModalOpen(false);
    toast.success(`Signed in as ${res.data.data.user.firstName}`);
    return res.data.data.user;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Clear local session regardless of network response
    } finally {
      clearSession();
      toast.success('You have been logged out.');
    }
  };

  const openLoginModal = (mode = 'login') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  };

  const closeLoginModal = () => {
    setAuthModalOpen(false);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: Boolean(user),
        loading,
        authModalOpen,
        authModalMode,
        setAuthModalMode,
        openLoginModal,
        closeLoginModal,
        login,
        register,
        loginWithGoogle,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
};

export default AuthContext;
