import axios from 'axios';

// Authenticated user shape returned by `/api/auth/*` and `/api/users/me`.
// `email` is optional because public search/profile endpoints intentionally omit it.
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

// Extended user payload returned by `GET /api/users/:username` for `ProfilePage`
export interface PublicProfileUser extends AuthUser {
  counts: {
    posts: number;
    comments: number;
    karma: number; // Upvotes minus downvotes from other users on their posts and comments
  };
  joinedCommunities: Array<{
    id: string;
    name: string;
    iconUrl?: string | null;
  }>;
  isOwnProfile: boolean; // True when the viewer's JWT matches the profile being viewed
}

// Shared Axios client for all API calls.
// Uses relative `/api` so Vite's dev proxy forwards requests to `http://localhost:5000`
// without hardcoding ports or hitting CORS preflight issues in development.
const api = axios.create({
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor: automatically attach `Authorization: Bearer <token>` from `localStorage`
// so individual API helpers and pages never have to manually thread the JWT header.
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('authToken');

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

export default api;
