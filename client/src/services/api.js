const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';
const AUTH_TOKEN_KEY = 'fogmode_cognito_id_token';

export function getAuthToken() {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setAuthToken(token) {
  try {
    if (token) localStorage.setItem(AUTH_TOKEN_KEY, token);
    else localStorage.removeItem(AUTH_TOKEN_KEY);
  } catch {
    // Ignore storage errors in private mode
  }
}

async function request(path, options = {}) {
  const token = getAuthToken();
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
    ...options,
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const message =
      data?.details?.join(', ') || data?.error || `Request failed with HTTP ${response.status}`;
    throw new Error(message);
  }

  return data;
}

export const api = {
  getHealth: () => request('/health'),
  getAuthMe: () => request('/auth/me'),
  getStations: () => request('/stations'),
  getTrains: () => request('/trains'),
  getCorridors: () => request('/corridors'),

  getJourneys: () => request('/journeys'),
  getJourney: (id) => request(`/journeys/${id}`),
  createJourney: (payload) =>
    request('/journeys', { method: 'POST', body: JSON.stringify(payload) }),
  updateJourney: (id, payload) =>
    request(`/journeys/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteJourney: (id) => request(`/journeys/${id}`, { method: 'DELETE' }),

  getGroup: (journeyId) => request(`/groups/${journeyId}`),
  saveGroup: (journeyId, payload) =>
    request(`/groups/${journeyId}`, { method: 'PUT', body: JSON.stringify(payload) }),

  getChaosState: () => request('/chaos/state'),
  triggerChaos: (payload) =>
    request('/chaos/trigger', { method: 'POST', body: JSON.stringify(payload) }),
  resetChaos: () => request('/chaos/reset', { method: 'POST' }),

  getTrainStatus: (trainNo) => request(`/trains/${trainNo}/status`),
  ingestTrainUpdate: (payload) =>
    request('/trains/ingest', { method: 'POST', body: JSON.stringify(payload) }),
  simulateTrainTick: (trainNo, mode = 'NORMAL') =>
    request(`/trains/${trainNo}/simulate-tick`, {
      method: 'POST',
      body: JSON.stringify({ mode }),
    }),

  evaluateJourney: (journeyId) =>
    request(`/journeys/${journeyId}/evaluate`, { method: 'POST' }),
  evaluateAlternatives: (payload) =>
    request('/evaluate/alternatives', { method: 'POST', body: JSON.stringify(payload) }),
  resetAlternativesLoad: (windowKey = 'CNB-PRYJ-EVENING') =>
    request('/evaluate/alternatives/reset-load', {
      method: 'POST',
      body: JSON.stringify({ windowKey }),
    }),
  evaluateMultiModal: (payload) =>
    request('/evaluate/multimodal', { method: 'POST', body: JSON.stringify(payload) }),
  evaluateRegret: (payload) =>
    request('/evaluate/regret', { method: 'POST', body: JSON.stringify(payload) }),
  evaluateCommitment: (payload) =>
    request('/evaluate/commitment', { method: 'POST', body: JSON.stringify(payload) }),

  getJourneyAlerts: (journeyId) => request(`/journeys/${journeyId}/alerts`),
  testSnsAlert: (payload) =>
    request('/alerts/test-sns', { method: 'POST', body: JSON.stringify(payload) }),

  getOfflineBundle: (journeyId) => request(`/journeys/${journeyId}/offline-bundle`),

  getAwsStatus: () => request('/aws/status'),
  syncS3Static: () => request('/aws/s3/sync-static', { method: 'POST' }),
  testLambdaIngest: (payload) =>
    request('/aws/lambda/test-ingest', { method: 'POST', body: JSON.stringify(payload || {}) }),
};
