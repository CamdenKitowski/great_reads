export const API_BASE_URL = import.meta.env.DEV
    ? 'http://localhost:3001'
    : 'https://great-reads-backend.vercel.app';

export function authenticatedFetch(path, options = {}) {
    const token = localStorage.getItem('access_token');
    const headers = new Headers(options.headers);
    if (token) headers.set('Authorization', `Bearer ${token}`);
    return fetch(`${API_BASE_URL}${path}`, { ...options, headers });
}
