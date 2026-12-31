// Relative API base works both with the CRA dev proxy and single-origin production build.
export const API_URL = (process.env.REACT_APP_API_URL || '').replace(/\/$/, '');
export const DEMO_PASSWORD = 'Demo@123';
