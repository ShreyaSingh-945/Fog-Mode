import mongoose from 'mongoose';
import { ApiError } from '../utils/ApiError.js';

export function validateObjectIdParam(paramName = 'id') {
  return (req, res, next) => {
    const value = req.params[paramName];
    if (!mongoose.Types.ObjectId.isValid(value)) {
      return next(new ApiError(400, `Invalid ${paramName} format`));
    }
    next();
  };
}

export function validateJourneyPayload(req, res, next) {
  const { leg1, leg2, consequenceType } = req.body || {};

  if (!leg1 || !leg2) {
    return next(new ApiError(400, 'Both leg1 and leg2 objects are required'));
  }

  const requiredLeg1 = ['trainNumber', 'boardingStation', 'alightingStation'];
  const requiredLeg2 = ['trainNumber', 'boardingStation', 'destinationStation'];

  for (const field of requiredLeg1) {
    if (!leg1[field] || String(leg1[field]).trim() === '') {
      return next(new ApiError(400, `leg1.${field} is required`));
    }
  }

  for (const field of requiredLeg2) {
    if (!leg2[field] || String(leg2[field]).trim() === '') {
      return next(new ApiError(400, `leg2.${field} is required`));
    }
  }

  if (String(leg1.alightingStation).toUpperCase() !== String(leg2.boardingStation).toUpperCase()) {
    return next(
      new ApiError(
        400,
        'Interchange station mismatch: leg1.alightingStation must match leg2.boardingStation'
      )
    );
  }

  const allowedConsequences = ['routine', 'work_critical', 'flight_link', 'late_night'];
  if (consequenceType && !allowedConsequences.includes(consequenceType)) {
    return next(
      new ApiError(400, `consequenceType must be one of: ${allowedConsequences.join(', ')}`)
    );
  }

  next();
}

export function validateGroupPayload(req, res, next) {
  const { members } = req.body || {};
  if (!Array.isArray(members) || members.length === 0) {
    return next(new ApiError(400, 'members must be a non-empty array'));
  }

  for (let i = 0; i < members.length; i += 1) {
    const m = members[i];
    if (!m.name || String(m.name).trim() === '') {
      return next(new ApiError(400, `members[${i}].name is required`));
    }
    if (
      m.walkSpeedFactor !== undefined &&
      (Number.isNaN(Number(m.walkSpeedFactor)) ||
        Number(m.walkSpeedFactor) < 0.4 ||
        Number(m.walkSpeedFactor) > 1.4)
    ) {
      return next(
        new ApiError(400, `members[${i}].walkSpeedFactor must be between 0.4 and 1.4`)
      );
    }
  }

  next();
}
