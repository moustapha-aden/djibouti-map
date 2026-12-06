/** Position of the device, shared by "Ma position" and the route start. */

export interface DevicePosition {
  longitude: number;
  latitude: number;
  /** Metres (radius of the 68 % confidence circle). */
  accuracy: number;
}

/** Readings are accepted as soon as they reach this precision (metres)… */
const GOOD_ACCURACY = 20;
/** …otherwise the best reading after this delay is used. */
const SETTLE_MS = 8000;
/** Beyond this, the position is flagged as approximate (computer: Wi-Fi / Internet location). */
export const ROUGH_ACCURACY = 100;

/**
 * Current position, letting the GPS settle: the first reading of a phone is often rough, so the
 * position is watched (no cached value) and the most precise reading is kept.
 */
export function currentPosition(): Promise<DevicePosition> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      reject(new Error("Cet appareil ne fournit pas de position."));
      return;
    }
    let best: GeolocationPosition | null = null;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      navigator.geolocation.clearWatch(watchId);
      clearTimeout(timer);
      if (best) {
        resolve({ longitude: best.coords.longitude, latitude: best.coords.latitude, accuracy: best.coords.accuracy });
      } else {
        reject(new Error("Position indisponible : placez-vous à découvert ou vérifiez la localisation de l'appareil."));
      }
    };
    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        if (!best || position.coords.accuracy < best.coords.accuracy) best = position;
        if (position.coords.accuracy <= GOOD_ACCURACY) finish();
      },
      (failure) => {
        if (failure.code !== failure.PERMISSION_DENIED) return; // keep waiting for a reading
        finished = true;
        navigator.geolocation.clearWatch(watchId);
        clearTimeout(timer);
        reject(new Error("Position refusée : autorisez la localisation pour ce site dans le navigateur."));
      },
      { enableHighAccuracy: true, timeout: SETTLE_MS, maximumAge: 0 },
    );
    const timer = setTimeout(finish, SETTLE_MS);
  });
}

/** Circle of `radius` metres around a point, as a GeoJSON polygon (for the accuracy halo). */
export function accuracyCircle(center: { longitude: number; latitude: number }, radius: number, steps = 64) {
  const metresPerDegreeLat = 111_320;
  const metresPerDegreeLon = 111_320 * Math.cos((center.latitude * Math.PI) / 180);
  const ring = Array.from({ length: steps + 1 }, (_, index) => {
    const angle = (index / steps) * 2 * Math.PI;
    return [center.longitude + (radius * Math.cos(angle)) / metresPerDegreeLon, center.latitude + (radius * Math.sin(angle)) / metresPerDegreeLat];
  });
  return { type: "Feature" as const, properties: {}, geometry: { type: "Polygon" as const, coordinates: [ring] } };
}
