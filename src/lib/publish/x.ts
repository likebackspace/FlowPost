import type { Connection, PublishResult } from "@/lib/types";
import type { StoredImage } from "@/lib/server/image-store";

const API = "https://api.x.com/2";

async function uploadMedia(token: string, image: StoredImage): Promise<string> {
  const form = new FormData();
  form.append(
    "media",
    new Blob([new Uint8Array(image.buffer)], { type: image.mimeType }),
    "image"
  );
  form.append("media_category", "tweet_image");
  const res = await fetch(`${API}/media/upload`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}` },
    body: form,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      data?.errors?.[0]?.message ?? data?.detail ?? `Media upload failed (${res.status})`
    );
  }
  return data?.data?.id ?? data?.media_id_string;
}

export async function publishToX(
  conn: Connection,
  text: string,
  image?: StoredImage
): Promise<PublishResult> {
  try {
    let mediaId: string | undefined;
    if (image) {
      mediaId = await uploadMedia(conn.accessToken, image);
    }
    const res = await fetch(`${API}/tweets`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${conn.accessToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        text,
        ...(mediaId ? { media: { media_ids: [mediaId] } } : {}),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(
        data?.errors?.[0]?.message ?? data?.detail ?? `Tweet failed (${res.status})`
      );
    }
    const id = data?.data?.id as string;
    const url = conn.username
      ? `https://x.com/${conn.username}/status/${id}`
      : `https://x.com/i/web/status/${id}`;
    return { ok: true, platform: "twitter", id, url };
  } catch (err) {
    return {
      ok: false,
      platform: "twitter",
      error: err instanceof Error ? err.message : "Failed to post to X",
    };
  }
}
