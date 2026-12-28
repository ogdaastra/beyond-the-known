import {
  AdditiveBlending,
  BackSide,
  Box3,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Camera,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  LinearFilter,
  MaxEquation,
  CustomBlending,
  Mesh,
  NoColorSpace,
  OneFactor,
  Quaternion,
  RGFormat,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  Matrix4,
  WebGLRenderTarget,
  type IUniform,
  type PerspectiveCamera,
  type WebGLRenderer,
} from 'three';
import type { ColliderDesc, ScanLight, Sway } from '../contracts';
import { picture } from './sea-view';

/** Metres that a drawn face may be from the shape that stands for it. */
const NEAR = 0.05;
/** The light has never further to go than this, or it would race over something very large. */
const FARTHEST = 14;

/** The point in the world that is drawn at `at`. */
const world = /* glsl */ `
  uniform sampler2D distances;
  uniform mat4 back;
  vec3 drawnAt(vec2 at) {
    vec4 p = back * vec4(vec3(at, texture2D(distances, at).r) * 2.0 - 1.0, 1.0);
    return p.xyz / p.w;
  }`;

function turned({ position, rotation, turn = 0, lean = 0 }: ColliderDesc, scale: Vector3): Matrix4 {
  const quaternion = new Quaternion();
  if (rotation) quaternion.fromArray(rotation);
  else
    quaternion
      .setFromAxisAngle(new Vector3(0, 1, 0), turn)
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), lean));
  return new Matrix4().compose(new Vector3(...position), quaternion, scale);
}

/**
 * Lights up one thing in the finished picture: a thin line round it, and a light that goes over it
 * while it is scanned. First the thing is found in the picture, by drawing its shape and keeping only
 * where that lies on something that is there already. So a shape that is only near it, or bigger than
 * it, or behind something else, never shows.
 */
export function createScanGlow() {
  const shared = {
    distances: { value: null as unknown },
    back: { value: new Matrix4() },
    size: { value: new Vector2(1, 1) },
  };
  const blending = {
    ...{ depthTest: false, depthWrite: false, toneMapped: false, transparent: true },
    ...{ blending: CustomBlending, blendEquation: MaxEquation },
    ...{ blendSrc: OneFactor, blendDst: OneFactor },
  };
  // A surface counts where the picture has something at the same place.
  const surface = (sways?: Sway) =>
    new ShaderMaterial({
      uniforms: { ...sways?.uniforms, ...shared },
      defines: { ...sways?.defines },
      ...blending,
      side: DoubleSide,
      vertexShader: `
        ${sways ? `#define instanceMatrix modelMatrix\n${sways.head}` : ''}
        varying vec3 spot;
        varying float far;
        void main() {
          ${sways?.move ?? '#include <begin_vertex>'}
          spot = (modelMatrix * vec4(transformed, 1.0)).xyz;
          gl_Position = projectionMatrix * viewMatrix * vec4(spot, 1.0);
          far = gl_Position.w;
        }`,
      fragmentShader: `
        varying vec3 spot;
        varying float far;
        uniform vec2 size;
        ${world}
        void main() {
          vec3 there = drawnAt(gl_FragCoord.xy / size);
          if (distance(there, spot) > ${NEAR.toFixed(2)} + 0.012 * far) discard;
          gl_FragColor = vec4(1.0, 0.0, 0.0, 1.0);
        }`,
    });
  const faces = surface();
  /** One for each kind of thing that bends, by the numbers that are its own. */
  const bending = new Map<Sway['uniforms'], ShaderMaterial>();
  const bent = (sways: Sway) => {
    let material = bending.get(sways.uniforms);
    if (!material) bending.set(sways.uniforms, (material = surface(sways)));
    return material;
  };
  // A room counts wherever what is in the picture is inside it.
  const room = (round: boolean, inside: IUniform<Matrix4>) =>
    new ShaderMaterial({
      uniforms: { ...shared, inside },
      ...blending,
      side: BackSide,
      vertexShader: `
        void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform vec2 size;
        uniform mat4 inside;
        ${world}
        void main() {
          vec3 there = drawnAt(gl_FragCoord.xy / size);
          vec3 p = (inside * vec4(there, 1.0)).xyz;
          ${
            round
              ? `// The ground that an animal stands on is not a part of it.
          float level = abs(normalize(cross(dFdx(there), dFdy(there))).y);
          float ground = smoothstep(0.75, 0.9, level) * (1.0 - smoothstep(-0.2, 0.0, p.y));
          gl_FragColor = vec4(0.0, (1.0 - ground) * (1.0 - smoothstep(0.6, 1.0, length(p))), 0.0, 1.0);`
              : `if (max(abs(p.x), max(abs(p.y), abs(p.z))) > 1.0) discard;
          gl_FragColor = vec4(1.0, 0.0, 0.0, 1.0);`
          }
        }`,
    });
  const box = new BoxGeometry(2, 2, 2);
  const inBall = { value: new Matrix4() };
  const ball = new Mesh(box, room(true, inBall));
  const form = new Mesh(new BufferGeometry(), faces);
  ball.matrixAutoUpdate = form.matrixAutoUpdate = false;
  ball.frustumCulled = form.frustumCulled = false;
  const found = new Scene();
  found.matrixWorldAutoUpdate = false;
  /** What was made for the shapes at hand. */
  let made: { mesh: Mesh; own: boolean }[] = [];
  let shapes: readonly ColliderDesc[] = [];
  const bounds = new Box3();
  const corner = new Vector3();
  const from = new Vector3();

  const light = {
    ...shared,
    found: { value: null as unknown },
    from: { value: from },
    front: { value: 0 },
    level: { value: 0 },
    thick: { value: 1 },
    tint: { value: new Color(0x7dffe4) },
  };
  const glow = new ShaderMaterial({
    uniforms: light,
    blending: AdditiveBlending,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      varying vec2 at;
      void main() { at = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: `
      varying vec2 at;
      uniform sampler2D found;
      uniform vec2 size;
      uniform vec3 from, tint;
      uniform float front, level, thick;
      ${world}
      void main() {
        vec2 here = texture2D(found, at).rg;
        vec2 one = thick / size;
        float round = 0.0;
        for (int i = 0; i < 8; i++) {
          float a = 0.785398 * float(i);
          round += texture2D(found, at + one * vec2(cos(a), sin(a))).r;
        }
        round *= 0.125;
        // Half in and half out is the edge of it.
        float line = smoothstep(0.08, 0.5, round) * (1.0 - smoothstep(0.5, 0.95, round));
        float body = max(here.r, here.g);
        if (body + line < 0.004) discard;
        // What has been read stays lit, and the front of the light is a bright line.
        float behind = front - distance(drawnAt(at), from);
        float width = 0.02 + 0.03 * front;
        float read = front > 0.0 ? smoothstep(0.0, width, behind) : 0.0;
        float rim = front > 0.0 ? read * (1.0 - smoothstep(width, 4.0 * width, behind)) : 0.0;
        float sum = 0.75 * line + body * (0.07 + 0.13 * read + 0.4 * rim) + 0.16 * here.g;
        gl_FragColor = vec4(tint * sum * level, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const sheet = new Mesh(
    new BufferGeometry().setAttribute(
      'position',
      new Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3),
    ),
    glow,
  );
  sheet.frustumCulled = false;
  const over = new Scene();
  over.add(sheet);

  let distances: WebGLRenderTarget | undefined;
  let mask: WebGLRenderTarget | undefined;
  let now: ScanLight | null = null;
  const kept = new Color();

  function clear() {
    for (const { mesh, own } of made) {
      found.remove(mesh);
      if (own) mesh.geometry.dispose();
      else (mesh.material as ShaderMaterial).dispose();
    }
    made = [];
    shapes = [];
  }

  function build(next: readonly ColliderDesc[]) {
    if (next === shapes) return;
    clear();
    shapes = next;
    bounds.makeEmpty();
    for (const desc of next) {
      const { shape } = desc;
      if (shape.kind === 'heightfield' || shape.kind === 'hull') continue;
      let mesh: Mesh;
      if (shape.kind === 'trimesh') {
        const geometry = new BufferGeometry();
        geometry.setAttribute('position', new BufferAttribute(shape.vertices, 3));
        geometry.setIndex(new BufferAttribute(shape.indices, 1));
        mesh = new Mesh(geometry, faces);
        mesh.matrix.copy(turned(desc, new Vector3(1, 1, 1)));
        geometry.computeBoundingBox();
        if (geometry.boundingBox)
          bounds.union(geometry.boundingBox.clone().applyMatrix4(mesh.matrix));
      } else {
        const half =
          shape.kind === 'box'
            ? new Vector3(...shape.halfExtents)
            : shape.kind === 'sphere'
              ? new Vector3().setScalar(shape.radius)
              : new Vector3(shape.radius, shape.halfHeight + shape.radius, shape.radius);
        const inside = { value: new Matrix4() };
        const material = room(shape.kind !== 'box', inside);
        mesh = new Mesh(box, material);
        mesh.matrix.copy(turned(desc, half.addScalar(NEAR)));
        inside.value.copy(mesh.matrix).invert();
        bounds.union(
          new Box3(corner.set(-1, -1, -1).clone(), corner.set(1, 1, 1).clone()).applyMatrix4(
            mesh.matrix,
          ),
        );
      }
      mesh.matrixAutoUpdate = mesh.frustumCulled = false;
      mesh.matrixWorld.copy(mesh.matrix);
      found.add(mesh);
      made.push({ mesh, own: shape.kind === 'trimesh' });
    }
  }

  /** How far the light has to go from where it begins until it has been everywhere. */
  function reach({ ball, form }: ScanLight): number {
    if (ball) return 1.3 * ball.radius;
    if (form) {
      form.geometry.computeBoundingSphere();
      return 2 * (form.geometry.boundingSphere?.radius ?? 1) * form.matrix.getMaxScaleOnAxis();
    }
    const { min, max } = bounds;
    corner.set(
      Math.max(from.x - min.x, max.x - from.x),
      Math.max(from.y - min.y, max.y - from.y),
      Math.max(from.z - min.z, max.z - from.z),
    );
    return Math.min(FARTHEST, corner.length());
  }

  return {
    /** These are wanted later on, so they are compiled with the rest. */
    ready(ways: readonly Sway[]) {
      for (const way of ways) bent(way);
    },
    get on(): boolean {
      return !!now;
    },
    set(next: ScanLight | null) {
      now = next;
      if (!next && made.length) clear();
    },
    draw(
      renderer: WebGLRenderer,
      camera: PerspectiveCamera,
      target: WebGLRenderTarget,
      copy: (into: WebGLRenderTarget) => void,
      /** Draws on the picture, and has its edges smoothed if nothing comes after. */
      last: (draw: () => void) => void,
    ) {
      if (!now) return;
      const { width, height } = target;
      distances ??= picture(true);
      mask ??= new WebGLRenderTarget(1, 1, {
        ...{ format: RGFormat, colorSpace: NoColorSpace, depthBuffer: false },
        ...{ minFilter: LinearFilter, magFilter: LinearFilter },
      });
      for (const one of [distances, mask])
        if (one.width !== width || one.height !== height) one.setSize(width, height);
      copy(distances);
      shared.distances.value = distances.depthTexture;
      shared.size.value.set(width, height);
      shared.back.value
        .multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
        .invert();

      build(now.shapes);
      if (now.form) {
        form.geometry = now.form.geometry;
        form.material = now.form.sways ? bent(now.form.sways) : faces;
        form.matrixWorld.copy(now.form.matrix);
        found.add(form);
      } else found.remove(form);
      if (now.ball) {
        const { at, radius } = now.ball;
        ball.matrixWorld.makeScale(1.3 * radius, 1.3 * radius, 1.3 * radius).setPosition(...at);
        inBall.value.copy(ball.matrixWorld).invert();
        found.add(ball);
      } else found.remove(ball);

      from.fromArray(now.from);
      light.level.value = now.level;
      light.front.value = now.progress > 0 ? now.progress * reach(now) + 0.01 : 0;
      light.thick.value = Math.max(1, height / 500);
      light.found.value = mask.texture;

      const { autoClear, shadowMap } = renderer;
      const shadows = shadowMap.autoUpdate;
      const draw = (scene: Scene, eye: Camera) => {
        renderer.render(scene, eye);
      };
      shadowMap.autoUpdate = false;
      try {
        renderer.setRenderTarget(mask);
        renderer.autoClear = false;
        const alpha = renderer.getClearAlpha();
        renderer.getClearColor(kept);
        renderer.setClearColor(0, 0);
        renderer.clear(true, false, false);
        renderer.setClearColor(kept, alpha);
        draw(found, camera);
        renderer.setRenderTarget(target);
        last(() => {
          draw(over, camera);
        });
      } finally {
        renderer.autoClear = autoClear;
        shadowMap.autoUpdate = shadows;
      }
    },
    /** Draw the light alone, as it is in the picture that has just been made. */
    again(renderer: WebGLRenderer, camera: PerspectiveCamera) {
      renderer.render(over, camera);
    },
    /** Compile it all before it is wanted. */
    warm(renderer: WebGLRenderer) {
      const stand = room(false, { value: new Matrix4() });
      const all = new Scene();
      for (const material of [stand, faces, ...bending.values(), ball.material, glow])
        all.add(new Mesh(box, material));
      renderer.compile(all, new Camera());
      stand.dispose();
    },
    dispose() {
      clear();
      distances?.dispose();
      mask?.dispose();
      for (const material of [faces, ...bending.values(), glow, ball.material]) material.dispose();
      box.dispose();
      sheet.geometry.dispose();
    },
  };
}
