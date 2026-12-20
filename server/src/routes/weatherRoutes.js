import { Router } from 'express';
import {
  getAllStationsWeather,
  getStationWeather,
} from '../controllers/weatherController.js';

const router = Router();

router.get('/weather', getAllStationsWeather);
router.get('/weather/:stationCode', getStationWeather);

export default router;
