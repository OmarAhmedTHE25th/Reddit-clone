import axios from 'axios';

export interface AuthUser {
  id: string;
  username: string;
  email?: string;
  displayName: string | null;
  bio: string | null;
  avatarUrl: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface PublicProfileUser extends AuthUser {
  counts: {
    posts: number;
    comments: number;
  };
  joinedCommunities: Array<{
    id: string;
    name: string;
    iconUrl?: string | null;
  }>;
  isOwnProfile: boolean;
}

const api = axios.create({
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('authToken');

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

export default api;