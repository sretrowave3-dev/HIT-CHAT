import crypto from 'node:crypto';

export interface CoarseLocation {
  coarseCellHash: string;
  coarseLabel: string;
}

function getPrivacySalt(): string {
  return process.env.PRIVACY_SALT || process.env.BETTER_AUTH_SECRET || 'meetiour-default-salt-change-in-prod';
}

/**
 * Privacy-first coarse location hashing.
 * Rounds latitude/longitude to 0.1 degree (~11km grid cell) and hashes with HMAC-SHA256.
 * Raw GPS coordinates are NEVER persisted or returned.
 */
export function hashCoarseCell(key: string): string {
  return crypto
    .createHmac('sha256', getPrivacySalt())
    .update(`meetiour:geo:v1:${key.toLowerCase().trim()}`)
    .digest('hex')
    .slice(0, 32);
}

/**
 * Extracts zero-cost, privacy-preserving coarse location from Vercel IP geolocation headers.
 * Never returns IP address or street-level coordinates.
 */
export function extractCoarseLocationFromHeaders(headers: Headers): CoarseLocation | null {
  const rawCity = headers.get('x-vercel-ip-city');
  const rawRegion = headers.get('x-vercel-ip-country-region');
  const rawCountry = headers.get('x-vercel-ip-country');

  if (!rawCountry && !rawCity) {
    return null;
  }

  const city = rawCity ? safeDecode(rawCity) : '';
  const region = rawRegion ? safeDecode(rawRegion) : '';
  const country = rawCountry ? safeDecode(rawCountry) : '';

  const parts = [city, region || country].filter(Boolean);
  const coarseLabel = parts.length > 0 ? parts.join(', ') : country || 'Nearby Area';
  const cellKey = `${country}:${region}:${city}`.toLowerCase();

  return {
    coarseCellHash: hashCoarseCell(cellKey),
    coarseLabel,
  };
}

/**
 * Builds a coarse ~11km cell from user-approved browser coordinates.
 * Immediately discards exact coordinates after bucketing.
 */
export function buildCoarseLocationFromCoords(
  lat: number,
  lon: number,
  optionalLabel?: string
): CoarseLocation | null {
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    lat < -90 ||
    lat > 90 ||
    lon < -180 ||
    lon > 180
  ) {
    return null;
  }
  const bucketLat = (Math.round(lat * 10) / 10).toFixed(1);
  const bucketLon = (Math.round(lon * 10) / 10).toFixed(1);
  const label = optionalLabel?.trim().slice(0, 48) || `Zone ${bucketLat.replace('-', 'S')}/${bucketLon.replace('-', 'W')}`;
  return {
    coarseCellHash: hashCoarseCell(`grid:${bucketLat}:${bucketLon}`),
    coarseLabel: label,
  };
}

function safeDecode(value: string): string {
  try {
    return decodeURIComponent(value).trim();
  } catch {
    return value.trim();
  }
}
