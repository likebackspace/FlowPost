import type { PlatformId } from "./platforms";

/** Full connection details, only ever available server-side inside the JWT. */
export interface Connection {
  provider: PlatformId;
  accessToken: string;
  refreshToken?: string;
  /** Unix seconds when the access token expires */
  expiresAt?: number;
  /** Platform username/handle for display and URL building */
  username?: string;
  /** Platform-specific account id (e.g. LinkedIn member sub, Instagram user id) */
  accountId?: string;
  /** Set when a token refresh failed and the user must reconnect */
  error?: string;
}

/** What the browser is allowed to see about a connection. */
export interface SafeConnection {
  provider: PlatformId;
  username?: string;
  error?: string;
}

export interface GeneratedPost {
  text: string;
  /** data URL (base64) of the generated image, for in-browser preview */
  imageDataUrl?: string;
  /** id of the server-stored copy of the image, used when publishing */
  imageId?: string;
  /** true when produced by the built-in demo generator (no OpenAI key) */
  demo: boolean;
}

export interface PublishResult {
  ok: boolean;
  platform: PlatformId;
  url?: string;
  id?: string;
  error?: string;
}
