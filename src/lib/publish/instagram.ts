import type { Connection, PublishResult } from "@/lib/types";

const API = "https://graph.instagram.com/v23.0";

/**
 * Instagram content publishing requires a *publicly reachable* image URL —
 * the Graph API downloads it server-side, so base64 data cannot be sent
 * directly. Callers must supply `imageUrl` (e.g. the app deployed with the
 * generated image re-hosted, or any hosted image).
 */
export async function publishToInstagram(
  conn: Connection,
  caption: string,
  imageUrl?: string
): Promise<PublishResult> {
  try {
    if (!conn.accountId) {
      throw new Error("Missing Instagram user id — reconnect your account");
    }
    if (!imageUrl || !/^https:\/\//.test(imageUrl)) {
      throw new Error(
        "Instagram requires a publicly hosted image (https). Generated images are auto-hosted when the app runs on a public https domain — on localhost, paste a hosted image URL in the Instagram options or use a tunnel like ngrok."
      );
    }

    const containerRes = await fetch(`${API}/${conn.accountId}/media`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        image_url: imageUrl,
        caption,
        access_token: conn.accessToken,
      }),
    });
    const container = await containerRes.json().catch(() => ({}));
    if (!containerRes.ok || !container?.id) {
      throw new Error(
        container?.error?.message ?? `Media container creation failed (${containerRes.status})`
      );
    }

    const publishRes = await fetch(`${API}/${conn.accountId}/media_publish`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        creation_id: container.id,
        access_token: conn.accessToken,
      }),
    });
    const published = await publishRes.json().catch(() => ({}));
    if (!publishRes.ok || !published?.id) {
      throw new Error(
        published?.error?.message ?? `Publishing failed (${publishRes.status})`
      );
    }

    return {
      ok: true,
      platform: "instagram",
      id: published.id,
      url: conn.username ? `https://www.instagram.com/${conn.username}/` : undefined,
    };
  } catch (err) {
    return {
      ok: false,
      platform: "instagram",
      error: err instanceof Error ? err.message : "Failed to post to Instagram",
    };
  }
}
