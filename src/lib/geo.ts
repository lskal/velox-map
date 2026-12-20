import type { LngLat } from '@/types/camera';

// Small geometry helpers for short distances (up to a few km): around one point the
// earth is treated as flat, in metres. Shared by the map (road angle, VXM-010 D1) and,
// later, the OSM matching.

const METRES_PER_DEGREE = 111_320;

// [lng, lat] → metres east and north of `origin`.
export function toLocalMetres(point: LngLat, origin: LngLat): [number, number] {
	const cosLat = Math.cos((origin[1] * Math.PI) / 180);
	return [
		(point[0] - origin[0]) * METRES_PER_DEGREE * cosLat,
		(point[1] - origin[1]) * METRES_PER_DEGREE,
	];
}

// Distance in metres between two points.
export function distance(a: LngLat, b: LngLat): number {
	return Math.hypot(...toLocalMetres(b, a));
}

// Distance in metres from `point` to the segment a - b.
export function distanceToSegment(point: LngLat, a: LngLat, b: LngLat): number {
	const [ax, ay] = toLocalMetres(a, point);
	const [bx, by] = toLocalMetres(b, point);
	const dx = bx - ax;
	const dy = by - ay;
	const lengthSquared = dx * dx + dy * dy;
	// Where the closest point sits along a → b: 0 = at a, 1 = at b.
	const t =
		lengthSquared === 0
			? 0
			: Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lengthSquared));
	return Math.hypot(ax + t * dx, ay + t * dy);
}

// Compass bearing from a to b in degrees: 0 = north, 90 = east.
export function bearing(a: LngLat, b: LngLat): number {
	const [x, y] = toLocalMetres(b, a);
	return ((Math.atan2(x, y) * 180) / Math.PI + 360) % 360;
}

// UTM (ETRS89 / GRS80 ellipsoid, northern hemisphere) → [lng, lat] in degrees: the
// standard inverse series, no library (VXM-014; gis-basics.md chapter 13). Accurate to
// well under a metre inside its zone - checked: A-2 km 445.35 (288075.46, 4601625.06,
// zone 31) → 0.45946, 41.53823. Catalonia's cameras (zone 31).
export function utmToLngLat(x: number, y: number, zone: number): LngLat {
	const a = 6378137; // GRS80
	const f = 1 / 298.257222101;
	const k0 = 0.9996;
	const e2 = f * (2 - f);
	const ep2 = e2 / (1 - e2);
	const e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));
	// The footpoint latitude, from the distance along the central meridian
	const mu =
		y / k0 / (a * (1 - e2 / 4 - (3 * e2 ** 2) / 64 - (5 * e2 ** 3) / 256));
	const phi1 =
		mu +
		((3 * e1) / 2 - (27 * e1 ** 3) / 32) * Math.sin(2 * mu) +
		((21 * e1 ** 2) / 16 - (55 * e1 ** 4) / 32) * Math.sin(4 * mu) +
		((151 * e1 ** 3) / 96) * Math.sin(6 * mu) +
		((1097 * e1 ** 4) / 512) * Math.sin(8 * mu);
	const sin = Math.sin(phi1);
	const cos = Math.cos(phi1);
	const tan = Math.tan(phi1);
	const n1 = a / Math.sqrt(1 - e2 * sin ** 2);
	const r1 = (a * (1 - e2)) / (1 - e2 * sin ** 2) ** 1.5;
	const t1 = tan ** 2;
	const c1 = ep2 * cos ** 2;
	const d = (x - 500000) / (n1 * k0); // 500 km = the zone's false easting
	const lat =
		phi1 -
		((n1 * tan) / r1) *
			(d ** 2 / 2 -
				((5 + 3 * t1 + 10 * c1 - 4 * c1 ** 2 - 9 * ep2) * d ** 4) / 24 +
				((61 +
					90 * t1 +
					298 * c1 +
					45 * t1 ** 2 -
					252 * ep2 -
					3 * c1 ** 2) *
					d ** 6) /
					720);
	const lng =
		(d -
			((1 + 2 * t1 + c1) * d ** 3) / 6 +
			((5 - 2 * c1 + 28 * t1 - 3 * c1 ** 2 + 8 * ep2 + 24 * t1 ** 2) *
				d ** 5) /
				120) /
		cos;
	const centralMeridian = zone * 6 - 183;
	return [centralMeridian + (lng * 180) / Math.PI, (lat * 180) / Math.PI];
}
