import { createContext, useContext, useEffect, useState } from 'react';
import api from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadUser = async () => {
    const token =
      localStorage.getItem('canteeniq_token') ||
      sessionStorage.getItem('canteeniq_token');
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const { data } = await api.get('/auth/me');
      setUser(data);
    } catch {
      localStorage.removeItem('canteeniq_token');
      sessionStorage.removeItem('canteeniq_token');
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUser();
  }, []);

  const login = async (email, password, portal, rememberMe) => {
    const { data } = await api.post('/auth/login', {
      email,
      password,
      portal,
      remember_me: rememberMe,
    });
    if (rememberMe) {
      localStorage.setItem('canteeniq_token', data.access_token);
      sessionStorage.removeItem('canteeniq_token');
    } else {
      sessionStorage.setItem('canteeniq_token', data.access_token);
      localStorage.removeItem('canteeniq_token');
    }
    setUser(data.user);
    return data.user;
  };

  const registerStudent = async (payload) => {
    const { data } = await api.post('/auth/register', payload);
    localStorage.setItem('canteeniq_token', data.access_token);
    setUser(data.user);
    return data.user;
  };

  const logout = () => {
    localStorage.removeItem('canteeniq_token');
    sessionStorage.removeItem('canteeniq_token');
    setUser(null);
  };

  const refreshUser = async () => {
    const { data } = await api.get('/auth/me');
    setUser(data);
    return data;
  };

  return (
    <AuthContext.Provider
      value={{ user, loading, login, registerStudent, logout, refreshUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
