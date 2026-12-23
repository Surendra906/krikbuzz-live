import { useState } from 'react';
import { api, setToken } from '../api.js';

const USER_KEY = 'kk_user';

export function useAuth() {
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem(USER_KEY)); } catch { return null; }
  });

  const save = (data) => {
    setToken(data.token);
    localStorage.setItem(USER_KEY, JSON.stringify(data.user));
    setUser(data.user);
  };

  const login = async (email, password) =>
    save(await api('/api/auth/login', { method: 'POST', body: { email, password }, auth: false }));

  const signup = async (name, email, password) =>
    save(await api('/api/auth/signup', { method: 'POST', body: { name, email, password }, auth: false }));

  const logout = () => {
    setToken(null);
    localStorage.removeItem(USER_KEY);
    setUser(null);
  };

  return { user, login, signup, logout };
}