import User from '../models/User.js';
import { isCognitoBypassEnabled } from '../config/aws.js';
import { ApiError } from '../utils/ApiError.js';

let cachedVerifier = null;
let cachedConfigKey = '';

async function getCognitoVerifier() {
  const userPoolId = process.env.AWS_COGNITO_USER_POOL_ID;
  const clientId = process.env.AWS_COGNITO_CLIENT_ID;
  const tokenUse = process.env.AWS_COGNITO_TOKEN_USE || 'id';

  if (!userPoolId || !clientId) {
    throw new Error('AWS_COGNITO_USER_POOL_ID and AWS_COGNITO_CLIENT_ID must be set');
  }

  const configKey = `${userPoolId}:${clientId}:${tokenUse}`;
  if (cachedVerifier && cachedConfigKey === configKey) {
    return cachedVerifier;
  }

  const { CognitoJwtVerifier } = await import('aws-jwt-verify');
  cachedVerifier = CognitoJwtVerifier.create({
    userPoolId,
    tokenUse,
    clientId,
  });
  cachedConfigKey = configKey;
  return cachedVerifier;
}

function extractBearerToken(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token || null;
}

async function resolveOrSyncUser(claims) {
  const sub = claims.sub;
  const email = (claims.email || `${sub}@cognito.fogmode.local`).toLowerCase();
  const name = claims.name || claims['cognito:username'] || email.split('@')[0];

  let user = await User.findOne({ $or: [{ cognitoSub: sub }, { email }] });
  if (!user) {
    user = await User.create({
      name,
      email,
      cognitoSub: sub,
      ticketClassPref: '3A',
      regretProfile: 'routine',
      snsContact: { email: claims.email || '', phone: claims.phone_number || '' },
    });
  } else if (!user.cognitoSub) {
    user.cognitoSub = sub;
    await user.save();
  }

  return user.toObject();
}

/**
 * Optional Cognito JWT verification middleware.
 * - If a Bearer token is supplied and Cognito pool config is present, verifies JWT and attaches req.user.
 * - If no token is supplied or COGNITO_LOCAL_BYPASS is active, falls back cleanly to demo mode
 *   so local/offline testing never blocks.
 */
export async function optionalCognitoAuth(req, res, next) {
  const token = extractBearerToken(req);

  if (!token || isCognitoBypassEnabled()) {
    req.auth = {
      authenticated: false,
      mode: isCognitoBypassEnabled() ? 'LOCAL_DEMO_BYPASS' : 'ANONYMOUS',
      claims: null,
    };
    return next();
  }

  try {
    const verifier = await getCognitoVerifier();
    const claims = await verifier.verify(token);
    const user = await resolveOrSyncUser(claims);
    req.user = user;
    req.auth = {
      authenticated: true,
      mode: 'AWS_COGNITO_JWT',
      claims: {
        sub: claims.sub,
        email: claims.email || null,
        tokenUse: claims.token_use || null,
        exp: claims.exp || null,
      },
    };
    return next();
  } catch (err) {
    return next(new ApiError(401, `Invalid Cognito JWT: ${err.message}`));
  }
}

/**
 * Strict Cognito JWT middleware for protected production routes.
 * Respects COGNITO_LOCAL_BYPASS=true (and disabled AWS mode) so local dev stays unblocked.
 */
export async function requireCognitoAuth(req, res, next) {
  if (isCognitoBypassEnabled()) {
    req.auth = { authenticated: false, mode: 'LOCAL_DEMO_BYPASS', claims: null };
    return next();
  }

  const token = extractBearerToken(req);
  if (!token) {
    return next(new ApiError(401, 'Missing Authorization: Bearer <Cognito JWT> header'));
  }

  try {
    const verifier = await getCognitoVerifier();
    const claims = await verifier.verify(token);
    req.user = await resolveOrSyncUser(claims);
    req.auth = {
      authenticated: true,
      mode: 'AWS_COGNITO_JWT',
      claims: {
        sub: claims.sub,
        email: claims.email || null,
        tokenUse: claims.token_use || null,
      },
    };
    return next();
  } catch (err) {
    return next(new ApiError(401, `Invalid Cognito JWT: ${err.message}`));
  }
}
