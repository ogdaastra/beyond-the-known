import { landmarkGeometry, landmarkKeys } from '../../src/rendering/materials/landmarks';
import { encodeMesh } from './model';

export function basinModel() {
  return encodeMesh(
    'basin',
    landmarkKeys.slice(0, 13).flatMap((key) =>
      ([0, 1] as const).map((level) => ({
        geometry: landmarkGeometry(key, level),
        node: key + '-' + String(level),
        tint: '#ffffff',
      })),
    ),
  );
}
