// Single source for the versioned API prefix. Used by app.ts mounts, the refresh cookie path, and the OpenAPI document.
export const API_V1 = '/api/v1';
// Versioned prefix for Entra (OAuth 2.0 access token) routes. Mounted only when ENTRA_AUTH_ENABLED is true.
export const API_V2 = '/api/v2';
