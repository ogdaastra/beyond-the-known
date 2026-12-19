import { meshTerrain } from './mesh';
import type { MeshRequest, MeshReply } from './mesher';

self.onmessage = ({ data }: MessageEvent<MeshRequest>) => {
  try {
    const mesh = meshTerrain(data.heights, data.lod);
    self.postMessage({ mesh } satisfies MeshReply, {
      transfer: [mesh.positions.buffer, mesh.normals.buffer, mesh.indices.buffer],
    });
  } catch (error) {
    self.postMessage({ error: String(error) } satisfies MeshReply);
  }
};
