import { SAME_SPOT_METRES } from '@/config/map';
import { SPOT_SHAPES } from '@/config/markers';
import { groupBySpot } from '@/lib/spots';
import type { Camera } from '@/types/camera';
import type {
	CameraFeature,
	CameraFeaturesResult,
	CameraSpot,
	MarkerKind,
} from '@/types/markers';

// What a spot's marker draws (VXM-009, VXM-013 R15) - the map and the card's header
// icon follow the same rule: one camera → its type; several of one type → that type
// (the larger shape with the count); mixed types, or a type with no larger shape (two
// sections) → 'several' (the solid grey ring with the count).
export function spotKind(cameras: Camera[]): MarkerKind {
	const [first] = cameras;
	if (cameras.length === 1) return first.type;
	const oneType = cameras.every(camera => camera.type === first.type);
	return oneType && SPOT_SHAPES[first.type] ? first.type : 'several';
}

// Cameras → what the map's source holds (plan.md → lean GeoJSON: no details in the map).
// Cameras at the same spot - within SAME_SPOT_METRES (VXM-011 T5; exactly the same
// coordinates before) - become one point at the first camera's position (DESIGN.md →
// Same position), drawn as spotKind() says (VXM-007 D2, VXM-013 R15).
export function toCameraFeatures(cameras: Camera[]): CameraFeaturesResult {
	const spots = groupBySpot(cameras, SAME_SPOT_METRES);
	const spotOf = new Map<string, CameraSpot>();

	let sharedSpots = 0;
	let mixedSpots = 0;
	const shared: CameraFeaturesResult['shared'] = [];
	const features: CameraFeature[] = [];

	for (const here of spots) {
		const [first] = here;
		const spot = {
			position: first.position,
			ids: here.map(camera => camera.id),
		};
		for (const id of spot.ids) spotOf.set(id, spot);
		const mixed = here.some(camera => camera.type !== first.type);
		if (here.length > 1) {
			sharedSpots++;
			shared.push({
				position: first.position,
				ids: here.map(camera => camera.id),
				types: here.map(camera => camera.type),
			});
		}
		if (mixed) mixedSpots++;

		features.push({
			type: 'Feature',
			geometry: { type: 'Point', coordinates: first.position },
			properties: {
				id: first.id,
				type: spotKind(here),
				count: here.length,
			},
		});
	}

	return {
		features: { type: 'FeatureCollection', features },
		cameras: cameras.length,
		spots: features.length,
		sharedSpots,
		mixedSpots,
		shared,
		spotOf,
	};
}
