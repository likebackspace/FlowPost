import type { Connection, PublishResult } from "@/lib/types";
import type { StoredImage } from "@/lib/server/image-store";

const API = "https://api.linkedin.com/v2";

async function uploadImage(
  token: string,
  personUrn: string,
  image: StoredImage
): Promise<string> {
  const registerRes = await fetch(`${API}/assets?action=registerUpload`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      "x-restli-protocol-version": "2.0.0",
    },
    body: JSON.stringify({
      registerUploadRequest: {
        recipes: ["urn:li:digitalmediaRecipe:feedshare-image"],
        owner: personUrn,
        serviceRelationships: [
          { relationshipType: "OWNER", identifier: "urn:li:userGeneratedContent" },
        ],
      },
    }),
  });
  const registerData = await registerRes.json().catch(() => ({}));
  if (!registerRes.ok) {
    throw new Error(
      registerData?.message ?? `Image registration failed (${registerRes.status})`
    );
  }
  const uploadUrl =
    registerData?.value?.uploadMechanism?.[
      "com.linkedin.digitalmedia.uploading.MediaUploadHttpRequest"
    ]?.uploadUrl;
  const asset = registerData?.value?.asset as string;

  const uploadRes = await fetch(uploadUrl, {
    method: "PUT",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": image.mimeType,
    },
    body: new Uint8Array(image.buffer),
  });
  if (!uploadRes.ok) throw new Error(`Image upload failed (${uploadRes.status})`);
  return asset;
}

export async function publishToLinkedIn(
  conn: Connection,
  text: string,
  image?: StoredImage
): Promise<PublishResult> {
  try {
    if (!conn.accountId) throw new Error("Missing LinkedIn member id — reconnect your account");
    const personUrn = `urn:li:person:${conn.accountId}`;

    let asset: string | undefined;
    if (image) {
      asset = await uploadImage(conn.accessToken, personUrn, image);
    }

    const res = await fetch(`${API}/ugcPosts`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${conn.accessToken}`,
        "content-type": "application/json",
        "x-restli-protocol-version": "2.0.0",
      },
      body: JSON.stringify({
        author: personUrn,
        lifecycleState: "PUBLISHED",
        specificContent: {
          "com.linkedin.ugc.ShareContent": {
            shareCommentary: { text },
            shareMediaCategory: asset ? "IMAGE" : "NONE",
            ...(asset
              ? { media: [{ status: "READY", media: asset }] }
              : {}),
          },
        },
        visibility: { "com.linkedin.ugc.MemberNetworkVisibility": "PUBLIC" },
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.message ?? `LinkedIn post failed (${res.status})`);
    }
    const id = (res.headers.get("x-restli-id") ?? data?.id) as string;
    return {
      ok: true,
      platform: "linkedin",
      id,
      url: id ? `https://www.linkedin.com/feed/update/${id}/` : undefined,
    };
  } catch (err) {
    return {
      ok: false,
      platform: "linkedin",
      error: err instanceof Error ? err.message : "Failed to post to LinkedIn",
    };
  }
}
