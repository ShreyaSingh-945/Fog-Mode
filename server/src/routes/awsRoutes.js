import { Router } from 'express';
import {
  getAwsStatusEndpoint,
  syncStaticS3Endpoint,
  testLambdaIngestEndpoint,
} from '../controllers/awsController.js';

const router = Router();

router.get('/aws/status', getAwsStatusEndpoint);
router.post('/aws/s3/sync-static', syncStaticS3Endpoint);
router.post('/aws/lambda/test-ingest', testLambdaIngestEndpoint);

export default router;
