import {
  CullFaceBack,
  CullFaceFront,
  DoubleSide,
  Mesh,
  type CullFace,
  type Material,
  type Object3D,
  type WebGLRenderer,
} from 'three';

/** Set on what is drawn twice, first its far side and then the near one. */
const TWICE = 'twice';

/** The parts of three's own state that are used here. */
interface State {
  setMaterial(material: Material, frontFaceCW: boolean): void;
  setCullFace(face: CullFace): void;
}

/**
 * Whatever can be seen through and has two sides is drawn twice, so that its far side lies behind the
 * near one. For that three makes a material of one side and then of the other. Each has a shader of
 * its own to be built, and three looks both of them up again for every single draw.
 *
 * The shader for both sides at once can do either. So here it is that one all the time, and only the
 * graphics card is told which of the two sides to leave out.
 */
export function createBothSides(renderer: WebGLRenderer) {
  const state = renderer.state as unknown as State;
  const draw = renderer.renderBufferDirect.bind(renderer);
  const set = state.setMaterial.bind(state);
  let left: CullFace | null = null;

  state.setMaterial = (material, frontFaceCW) => {
    set(material, frontFaceCW);
    if (left !== null) state.setCullFace(left);
  };
  renderer.renderBufferDirect = (camera, scene, geometry, material, object, group) => {
    const again = () => {
      draw(camera, scene, geometry, material, object, group);
    };
    if (!material.transparent || material.side !== DoubleSide || !material.userData[TWICE]) {
      again();
      return;
    }
    try {
      left = CullFaceFront;
      again();
      left = CullFaceBack;
      again();
    } finally {
      left = null;
      state.setCullFace(CullFaceBack);
    }
  };

  return {
    /** Call before anything of it is drawn. What becomes transparent later is taken care of as well. */
    take(object: Object3D): void {
      if (!(object instanceof Mesh)) return;
      for (const material of [(object as Mesh).material].flat()) {
        if (material.forceSinglePass) continue;
        material.forceSinglePass = true;
        material.userData[TWICE] = true;
      }
    },
  };
}
