import { getAuthToken, setAuthToken } from './api';

const COGNITO_DOMAIN = import.meta.env.VITE_AWS_COGNITO_DOMAIN || '';
const COGNITO_CLIENT_ID = import.meta.env.VITE_AWS_COGNITO_CLIENT_ID || '';
const COGNITO_REGION = import.meta.env.VITE_AWS_COGNITO_REGION || 'ap-south-1';

export function isCognitoUiConfigured() {
  return Boolean(COGNITO_DOMAIN && COGNITO_CLIENT_ID);
}

/**
 * Extracts `id_token` from Cognito Hosted UI implicit/hash redirect callback
 * and stores it in localStorage so API requests include Authorization: Bearer <token>.
 */
export function captureCognitoHashToken() {
  if (typeof window === 'undefined' || !window.location.hash) return '';
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const idToken = params.get('id_token');
  if (idToken) {
    setAuthToken(idToken);
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    return idToken;
  }
  return getAuthToken();
}

export function buildCognitoLoginUrl(redirectUri = window.location.origin) {
  if (!isCognitoUiConfigured()) return '';
  const domain = COGNITO_DOMAIN.replace(/^https?:\/\//, '').replace(/\/$/, '');
  const query = new URLSearchParams({
    client_id: COGNITO_CLIENT_ID,
    response_type: 'token',
    scope: 'email openid profile',
    redirect_uri: redirectUri,
  });
  return `https://${domain}/login?${query.toString()}`;
}

export function buildCognitoLogoutUrl(redirectUri = window.location.origin) {
  setAuthToken('');
  if (!isCognitoUiConfigured()) return '';
  const domain = COGNITO_DOMAIN.replace(/^https?:\/\//, '').replace(/\/$/, '');
  const query = new URLSearchParams({
    client_id: COGNITO_CLIENT_ID,
    logout_uri: redirectUri,
  });
  return `https://${domain}/logout?${query.toString()}`;
}

export function getCognitoConfigSummary() {
  return {
    configured: isCognitoUiConfigured(),
    region: COGNITO_REGION,
    hasToken: Boolean(getAuthToken()),
  };
}
