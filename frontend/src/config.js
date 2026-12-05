// Centralized frontend configuration
// Export the base URL the frontend should use to contact the backend API.
// Development: '/api', which the dev proxy (setupProxy.js) forwards to the backend without the prefix.
// Production build: '' because FastAPI serves the build and the API from the same origin.
// Can be overridden with the REACT_APP_API_BASE environment variable.
const DEFAULT_API_BASE = process.env.NODE_ENV === 'production' ? '' : '/api';
const API_BASE = (process.env.REACT_APP_API_BASE ?? DEFAULT_API_BASE).replace(/\/$/, '');

export default API_BASE;
