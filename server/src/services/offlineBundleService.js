import Journey from '../models/Journey.js';
import Corridor from '../models/Corridor.js';
import ChaosScenario from '../models/ChaosScenario.js';
import { evaluateJourneyIntelligence } from './intelligenceOrchestrator.js';
import { uploadOfflineBundleToS3 } from './s3Service.js';
import { ApiError } from '../utils/ApiError.js';

/**
 * Feature 8: Dead-Zone & Signal-Blackout Pre-Alerting + Offline Contingency Bundle.
 * Pre-computes a complete self-contained JSON bundle (evaluation, top 3 backups,
 * multi-modal escapes, coach/FOB guide, commitment deadline, dead-zones) for IndexedDB + Service Worker.
 */
export async function generateOfflineContingencyBundle(journeyId) {
  const journey = await Journey.findById(journeyId).populate('groupProfileId').lean();
  if (!journey) {
    throw new ApiError(404, `Journey not found: ${journeyId}`);
  }

  const evaluation = await evaluateJourneyIntelligence(journeyId);
  const [corridors, chaos] = await Promise.all([
    Corridor.find().lean(),
    ChaosScenario.findOne({ scenarioKey: 'ACTIVE_DEMO' }).lean(),
  ]);

  const relevantDeadZones = corridors.flatMap((c) =>
    (c.deadZones || []).map((dz) => ({
      ...dz,
      corridorId: c.corridorId,
      corridorName: c.name,
    }))
  );

  const deadZoneActive = Boolean(chaos?.deadZoneActive);
  const hasUpcomingDeadZone = relevantDeadZones.length > 0;

  const syncedAt = new Date().toISOString();
  const top3Backups = (evaluation.modules?.f9Alternatives || []).slice(0, 3);
  const topEscapes = (evaluation.modules?.f13MultiModal || []).slice(0, 3);

  const bundle = {
    bundleVersion: '2.0',
    journeyId: String(journey._id),
    journeyTitle: journey.title,
    syncedAt,
    syncMode: deadZoneActive ? 'CACHED_DEADZONE_PREEMPT' : 'LIVE_SYNCED',
    deadZonePreAlert: {
      active: deadZoneActive || hasUpcomingDeadZone,
      simulatedBlackoutOn: deadZoneActive,
      upcomingZones: relevantDeadZones,
      message: deadZoneActive
        ? 'DEAD-ZONE ACTIVE: Cellular blackout simulated — running seamlessly from pre-cached IndexedDB contingency bundle.'
        : hasUpcomingDeadZone
          ? `Pre-alert: ${relevantDeadZones[0].name} (~${relevantDeadZones[0].expectedBlackoutMins}m shadow zone) ahead — contingency bundle synced.`
          : 'No signal dead-zones configured on this corridor.',
    },
    journey: {
      _id: journey._id,
      title: journey.title,
      leg1: journey.leg1,
      leg2: journey.leg2,
      consequenceType: journey.consequenceType,
      uiModeOverride: journey.uiModeOverride,
      groupProfile: journey.groupProfileId || null,
    },
    evaluation,
    contingencyPlan: {
      coachAndFobGuide: evaluation.modules?.f2CoachRouting || null,
      commitmentCountdown: evaluation.modules?.f12Commitment || null,
      top3RailBackups: top3Backups,
      topMultiModalEscapes: topEscapes,
      alertState: evaluation.modules?.f4Alerts || null,
    },
  };

  // Phase 9: Persist offline contingency bundle to Amazon S3 when enabled
  const s3Sync = await uploadOfflineBundleToS3(String(journey._id), bundle);
  bundle.s3Sync = s3Sync;

  return bundle;
}
