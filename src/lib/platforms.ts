export type PlatformId = "twitter" | "reddit" | "linkedin" | "instagram";

export interface PlatformMeta {
  id: PlatformId;
  name: string;
  /** Brand accent color used in the UI */
  color: string;
  /** Max characters for a post body (0 = no practical limit for our use) */
  maxChars: number;
  supportsImage: boolean;
  /** Human-readable note about publishing constraints */
  note?: string;
}

export const PLATFORMS: Record<PlatformId, PlatformMeta> = {
  twitter: {
    id: "twitter",
    name: "X (Twitter)",
    color: "#e7e9ea",
    maxChars: 280,
    supportsImage: true,
  },
  reddit: {
    id: "reddit",
    name: "Reddit",
    color: "#ff4500",
    maxChars: 40000,
    supportsImage: false,
    note: "Published as a text post. Defaults to your profile (u/username) unless you specify a subreddit.",
  },
  linkedin: {
    id: "linkedin",
    name: "LinkedIn",
    color: "#0a66c2",
    maxChars: 3000,
    supportsImage: true,
  },
  instagram: {
    id: "instagram",
    name: "Instagram",
    color: "#e1306c",
    maxChars: 2200,
    supportsImage: true,
    note: "Requires an Instagram professional (business/creator) account and a publicly hosted image URL.",
  },
};

export const PLATFORM_IDS = Object.keys(PLATFORMS) as PlatformId[];

export function isPlatformId(value: string): value is PlatformId {
  return value in PLATFORMS;
}
