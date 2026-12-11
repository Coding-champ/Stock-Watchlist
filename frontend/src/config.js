// Centralized frontend configuration
// Export the base URL the frontend should use to contact the backend API.
// Development: '/api', which the Vite dev proxy forwards to the backend without the prefix.
// Production build: '' because FastAPI serves the build and the API from the same origin.
// VITE_API_BASE is preferred; REACT_APP_API_BASE remains supported for deployments.
const DEFAULT_API_BASE = import.meta.env.PROD ? '' : '/api';
const API_BASE = (
  import.meta.env.VITE_API_BASE
  ?? import.meta.env.REACT_APP_API_BASE
  ?? DEFAULT_API_BASE
).replace(/\/$/, '');

export default API_BASE;
