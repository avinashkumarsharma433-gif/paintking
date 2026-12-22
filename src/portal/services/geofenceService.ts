import { GeofenceTarget, LocationStamp } from '../types/hrAttendanceTypes';

export const HEAD_OFFICE_LOCATION_ID = 'mumbai-hq';

// Official PaintKing Units
export const PAINTKING_LOCATIONS: GeofenceTarget[] = [
  {
    id: 'haridwar-unit',
    name: 'Haridwar Integrated Manufacturing Unit',
    address: 'Plot 18, Sector 3, IIE SIDCUL, Haridwar, Uttarakhand 249403',
    lat: 29.9457,
    lng: 78.1642,
    radiusMeters: 500,
  },
  {
    id: 'mumbai-hq',
    name: 'Mumbai Head Office & R&D Lab',
    address: 'Plot 42, Charkop Industrial Estate, Kandivali West, Mumbai 400067',
    lat: 19.208702,
    lng: 72.824278,
    radiusMeters: 20,
  },
  {
    id: 'vapi-unit',
    name: 'Vapi Industrial Coating Unit',
    address: 'GIDC Industrial Estate, Phase II, Vapi, Gujarat 396195',
    lat: 20.3717,
    lng: 72.9056,
    radiusMeters: 500,
  },
  {
    id: 'vasai-unit',
    name: 'Vasai Manufacturing & Moulding Unit',
    address: 'Sativali Industrial Area, Vasai East, Maharashtra 401208',
    lat: 19.3919,
    lng: 72.8397,
    radiusMeters: 500,
  },
];

export function resolveLocationIdForPlant(plant?: string): string {
  const p = (plant || '').trim().toLowerCase();
  if (p.includes('mumbai')) return 'mumbai-hq';
  if (p.includes('vapi')) return 'vapi-unit';
  if (p.includes('vasai')) return 'vasai-unit';
  return 'haridwar-unit';
}

/**
 * Calculates straight line surface distance between two GPS coordinates using Haversine formula
 * Returns distance in meters.
 */
export function calculateHaversineDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000; // Earth radius in meters
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

/**
 * Detects phones and tablets where hardware GPS is available and geofencing is mandatory.
 * Returns false on desktop/laptop kiosk computers mounted inside the company premises.
 */
export function isMobileBrowserDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const navWithUaData = navigator as Navigator & { userAgentData?: { mobile?: boolean } };
  if (navWithUaData.userAgentData?.mobile === true) return true;
  const ua = navigator.userAgent || '';
  if (/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(ua)) {
    return true;
  }
  // Modern iPadOS reports MacIntel with multi-touch points
  if (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1) {
    return true;
  }
  return false;
}

/**
 * Requests device GPS and verifies whether it falls within the authorized PaintKing boundary
 */
export async function getVerifiedDeviceLocation(
  targetLocationId: string = HEAD_OFFICE_LOCATION_ID,
  bypassForDesktopOrDev: boolean = false,
  forceFresh: boolean = false
): Promise<{
  stamp: LocationStamp;
  error?: string;
}> {
  const target =
    PAINTKING_LOCATIONS.find((l) => l.id === targetLocationId) ||
    PAINTKING_LOCATIONS.find((l) => l.id === HEAD_OFFICE_LOCATION_ID) ||
    PAINTKING_LOCATIONS[0];

  if (bypassForDesktopOrDev) {
    return {
      stamp: {
        lat: target.lat,
        lng: target.lng,
        accuracy: 10,
        distanceToHQ: 0,
        isHQVerified: true,
        locationName: `${target.name} (Company PC / Desktop Mode)`,
      },
    };
  }

  if (!navigator.geolocation) {
    return {
      stamp: {
        lat: 0,
        lng: 0,
        accuracy: 0,
        distanceToHQ: 999999,
        isHQVerified: false,
        locationName: 'Geolocation Unsupported',
      },
      error: 'Geolocation is not supported by your browser.',
    };
  }

  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude, accuracy } = pos.coords;
        const distance = calculateHaversineDistance(
          latitude,
          longitude,
          target.lat,
          target.lng
        );
        const isVerified = distance <= target.radiusMeters;

        resolve({
          stamp: {
            lat: latitude,
            lng: longitude,
            accuracy: Math.round(accuracy),
            distanceToHQ: distance,
            isHQVerified: isVerified,
            locationName: target.name,
          },
          error: isVerified
            ? undefined
            : `Outside permitted perimeter! You are ${distance}m away from ${target.name} (Max allowed: ${target.radiusMeters}m).`,
        });
      },
      (err) => {
        let msg = 'Unable to acquire GPS location.';
        if (err.code === err.PERMISSION_DENIED) {
          msg = 'Location permission was denied. Please allow GPS access to record attendance.';
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          msg = 'Location information is currently unavailable.';
        } else if (err.code === err.TIMEOUT) {
          msg = 'Location request timed out. Please check device GPS.';
        }
        resolve({
          stamp: {
            lat: 0,
            lng: 0,
            accuracy: 0,
            distanceToHQ: 999999,
            isHQVerified: false,
            locationName: target.name,
          },
          error: msg,
        });
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: forceFresh ? 0 : 5000,
      }
    );
  });
}

export interface OfficePresenceGeofenceResult {
  inOffice: boolean;
  permissionGranted: boolean;
  locationName?: string;
  distanceMeters?: number;
}

const OFFICE_CHECK_CACHE_TTL_MS = 3 * 60 * 1000;
let cachedOfficeCheck: {
  atMs: number;
  result: OfficePresenceGeofenceResult;
} | null = null;
let inFlightOfficeCheck: Promise<OfficePresenceGeofenceResult> | null = null;

/**
 * Checks live browser/device geolocation against all PaintKing plants & offices.
 * Returns `inOffice: true` ONLY when location permission is granted and GPS coordinates
 * fall inside a PaintKing premises perimeter (so off-site/home employees never get Punch-IN alerts).
 */
export async function checkDeviceAtPaintKingOffice(
  preferredPlant?: string,
  options?: { forceFresh?: boolean }
): Promise<OfficePresenceGeofenceResult> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return { inOffice: false, permissionGranted: false };
  }

  const nowMs = Date.now();
  if (
    !options?.forceFresh &&
    cachedOfficeCheck &&
    nowMs - cachedOfficeCheck.atMs < OFFICE_CHECK_CACHE_TTL_MS
  ) {
    return cachedOfficeCheck.result;
  }

  if (!options?.forceFresh && inFlightOfficeCheck) {
    return inFlightOfficeCheck;
  }

  const preferredLocId =
    preferredPlant && preferredPlant !== 'ALL' ? resolveLocationIdForPlant(preferredPlant) : null;

  const run = new Promise<OfficePresenceGeofenceResult>((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        let matchedLoc: GeofenceTarget | null = null;
        let bestDist = Infinity;

        // Prioritize assigned plant first, then check any other PaintKing plant/office
        const orderedLocations = preferredLocId
          ? [
              ...PAINTKING_LOCATIONS.filter((l) => l.id === preferredLocId),
              ...PAINTKING_LOCATIONS.filter((l) => l.id !== preferredLocId),
            ]
          : PAINTKING_LOCATIONS;

        for (const loc of orderedLocations) {
          const dist = calculateHaversineDistance(latitude, longitude, loc.lat, loc.lng);
          const effectiveRadius = Math.max(loc.radiusMeters, 150);
          if (dist < bestDist) {
            bestDist = dist;
          }
          if (dist <= effectiveRadius) {
            matchedLoc = loc;
            bestDist = dist;
            break;
          }
        }

        const result: OfficePresenceGeofenceResult = matchedLoc
          ? {
              inOffice: true,
              permissionGranted: true,
              locationName: matchedLoc.name,
              distanceMeters: bestDist,
            }
          : {
              inOffice: false,
              permissionGranted: true,
              distanceMeters: Number.isFinite(bestDist) ? bestDist : undefined,
            };

        cachedOfficeCheck = { atMs: Date.now(), result };
        resolve(result);
      },
      () => {
        const result: OfficePresenceGeofenceResult = {
          inOffice: false,
          permissionGranted: false,
        };
        // Cache brief denied/error response to avoid hammering prompt on rapid tab switches
        cachedOfficeCheck = { atMs: Date.now(), result };
        resolve(result);
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: options?.forceFresh ? 0 : 30000,
      }
    );
  }).finally(() => {
    inFlightOfficeCheck = null;
  });

  inFlightOfficeCheck = run;
  return run;
}
