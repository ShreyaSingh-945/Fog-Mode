const API_BASE = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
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
  getStations: () => request('/stations'),
  getTrains: () => request('/trains'),
  getCorridors: () => request('/corridors'),

  getJourneys: () => request('/journeys'),
  getJourney: (id) => request(`/journeys/${id}`),
  createJourney: (payload) =>
    request('/journeys', { method: 'POST', body: JSON.stringify(payload) }),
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
};
