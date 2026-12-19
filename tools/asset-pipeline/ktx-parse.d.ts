// Subset of the KTX2 reader/writer shipped with Three's exporter.
declare module 'three/addons/libs/ktx-parse.module.js' {
  interface Container {
    vkFormat: number;
    pixelWidth: number;
    pixelHeight: number;
    supercompressionScheme: number;
    levels: { levelData: Uint8Array; uncompressedByteLength: number }[];
  }
  export const KHR_SUPERCOMPRESSION_ZSTD: number;
  export function read(bytes: Uint8Array): Container;
  export function write(container: Container, options: { keepWriter: boolean }): Uint8Array;
}
