export const CITY_COORDS: Record<string, { lat: number; lng: number; defaultAddress: string }> = {
  Bengaluru: {
    lat: 12.9716,
    lng: 77.5946,
    defaultAddress: "MG Road, Indiranagar, Bengaluru 560038",
  },
  Mumbai: {
    lat: 19.076,
    lng: 72.8777,
    defaultAddress: "Bandra West, Mumbai 400050",
  },
  Delhi: {
    lat: 28.6139,
    lng: 77.209,
    defaultAddress: "Connaught Place, New Delhi 110001",
  },
  Hyderabad: {
    lat: 17.385,
    lng: 78.4867,
    defaultAddress: "Jubilee Hills, Hyderabad 500033",
  },
  Chennai: {
    lat: 13.0827,
    lng: 80.2707,
    defaultAddress: "T. Nagar, Chennai 600017",
  },
  Pune: {
    lat: 18.5204,
    lng: 73.8567,
    defaultAddress: "Koregaon Park, Pune 411001",
  },
};

export function normalizeCity(city?: string | null): string {
  if (!city) return "Bengaluru";
  const lower = city.trim().toLowerCase();
  if (lower === "bangalore" || lower === "bengaluru" || lower === "blr") return "Bengaluru";
  if (lower === "bombay" || lower === "mumbai" || lower === "bom") return "Mumbai";
  if (lower === "new delhi" || lower === "delhi" || lower === "ncr" || lower === "del") return "Delhi";
  if (lower === "hyderabad" || lower === "hyd") return "Hyderabad";
  if (lower === "madras" || lower === "chennai" || lower === "maa") return "Chennai";
  if (lower === "pune" || lower === "pnq") return "Pune";
  const exact = Object.keys(CITY_COORDS).find((c) => c.toLowerCase() === lower);
  return exact ?? city.trim();
}

export function getDefaultCoordsForCity(city: string): {
  lat: number;
  lng: number;
  defaultAddress: string;
} {
  const normalized = normalizeCity(city);
  return CITY_COORDS[normalized] ?? CITY_COORDS.Bengaluru;
}

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

/**
 * Delivery ETA = dish/restaurant prep_minutes + distance-based travel time.
 * Average urban delivery speed ~ 20 km/h (3 min/km), with a 5-min pickup/handoff floor.
 */
export function calculateEtaMinutes(prepMinutes: number, distanceKm: number): number {
  const travelMinutes = Math.max(5, Math.round(distanceKm * 3));
  return Math.round(prepMinutes + travelMinutes);
}

/**
 * Delivery fee: ₹25 base + ₹4/km (capped at ₹60), waived for subtotals >= ₹499.
 */
export function calculateDeliveryFee(subtotal: number, distanceKm: number): number {
  if (subtotal >= 499) return 0;
  return Math.min(60, Math.round(25 + Math.max(0, distanceKm) * 4));
}
