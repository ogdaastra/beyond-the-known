/// <reference types="vite/client" />

declare const __APP_VERSION__: string;
declare const __APP_COMMIT__: string;

/** A whole program as the text of one script. See `framed` in vite.config.ts. */
declare module '*?framed' {
  const code: string;
  export default code;
}

/** Read-only status for automated browser tests. */
interface BootStatus {
  ready: boolean;
  error: string | null;
  version: string;
  contentSet: 'mock' | 'main' | null;
  frames: number;
}
interface Window {
  __BTK_STATUS__?: BootStatus;
}
