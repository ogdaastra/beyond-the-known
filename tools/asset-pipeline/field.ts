import { encodeMesh } from './model';
import { lampModule, reserveModule, scanner } from './scanner';

export function fieldKitModel() {
  return encodeMesh('field-kit', [scanner()], 'joint');
}

export function fieldFittings() {
  return encodeMesh('field-fittings', [lampModule(), reserveModule()], 'joint');
}
