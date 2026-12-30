import api from './api';

export const authService = {
  async login(username, password) {
    const { data } = await api.post('/auth/login', { username, password });
    return data.data;
  },

  async register({ fullName, username, password, role }) {
    const { data } = await api.post('/auth/register', {
      fullName,
      username,
      password,
      role,
    });
    return data.data;
  },

  async logout() {
    const { data } = await api.post('/auth/logout');
    return data;
  },

  async getMe() {
    const { data } = await api.get('/auth/me');
    return data.data.user;
  },

  async changePassword(currentPassword, newPassword) {
    const { data } = await api.patch('/auth/change-password', {
      currentPassword,
      newPassword,
    });
    return data;
  },
};
