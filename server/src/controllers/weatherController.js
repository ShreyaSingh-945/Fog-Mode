import {
  fetchAllStationsWeather,
  fetchStationWeather,
  getWeatherProviderStatus,
} from '../services/weatherService.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const getAllStationsWeather = asyncHandler(async (req, res) => {
  const forceRefresh = String(req.query.refresh || '').toLowerCase() === 'true';
  const stations = await fetchAllStationsWeather({ forceRefresh });

  res.json({
    ok: true,
    provider: getWeatherProviderStatus(),
    count: stations.length,
    stations,
  });
});

export const getStationWeather = asyncHandler(async (req, res) => {
  const stationCode = req.params.stationCode.toUpperCase().trim();
  const forceRefresh = String(req.query.refresh || '').toLowerCase() === 'true';
  const weather = await fetchStationWeather(stationCode, { forceRefresh });

  if (weather.source === 'UNKNOWN_STATION') {
    throw new ApiError(404, weather.error);
  }

  res.json({
    ok: weather.ok,
    provider: getWeatherProviderStatus(),
    weather,
  });
});
