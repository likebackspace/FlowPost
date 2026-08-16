import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { isPlatformId } from "@/lib/platforms";
import { getConnection } from "@/lib/server/accounts";
import { getImage } from "@/lib/server/image-store";
import { publishToX } from "@/lib/publish/x";
import { publishToReddit } from "@/lib/publish/reddit";
import { publishToLinkedIn } from "@/lib/publish/linkedin";
import { publishToInstagram } from "@/lib/publish/instagram";
import type { PublishResult } from "@/lib/types";

export const maxDuration = 120;

/** Origin the outside world can reach this app at (for hosted image URLs). */
function publicOrigin(req: Request): URL {
  if (process.env.AUTH_URL) return new URL(process.env.AUTH_URL);
  const url = new URL(req.url);
  const proto = req.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? url.host;
  return new URL(`${proto}://${host}`);
}

export async function POST(req: Request) {
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const platform = typeof body?.platform === "string" ? body.platform : "";
  const text = typeof body?.text === "string" ? body.text.trim() : "";
  if (!isPlatformId(platform)) {
    return NextResponse.json({ error: "Unknown platform" }, { status: 400 });
  }
  if (!text) {
    return NextResponse.json({ error: "Post text is empty" }, { status: 400 });
  }

  const conn = await getConnection(session.user.id, platform);
  if (!conn) {
    return NextResponse.json(
      { error: `Your ${platform} account is not connected` },
      { status: 403 }
    );
  }
  if (conn.error) {
    return NextResponse.json(
      { error: `Your ${platform} session expired — please reconnect` },
      { status: 403 }
    );
  }

  const imageId = typeof body?.imageId === "string" ? body.imageId : undefined;
  const image = imageId ? await getImage(imageId) : null;

  let result: PublishResult;
  switch (platform) {
    case "twitter":
      result = await publishToX(conn, text, image ?? undefined);
      break;
    case "reddit":
      result = await publishToReddit(conn, text, {
        title: typeof body?.title === "string" ? body.title : undefined,
        subreddit: typeof body?.subreddit === "string" ? body.subreddit : undefined,
      });
      break;
    case "linkedin":
      result = await publishToLinkedIn(conn, text, image ?? undefined);
      break;
    case "instagram": {
      // Prefer an explicit override; otherwise auto-host the generated image
      // from this app's public origin so Instagram can fetch it.
      let imageUrl = typeof body?.imageUrl === "string" && body.imageUrl ? body.imageUrl : undefined;
      if (!imageUrl && image && imageId) {
        const origin = publicOrigin(req);
        const isLocal = /^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(origin.hostname);
        if (origin.protocol === "https:" && !isLocal) {
          imageUrl = new URL(`/api/images/${imageId}`, origin).toString();
        }
      }
      result = await publishToInstagram(conn, text, imageUrl);
      break;
    }
  }

  return NextResponse.json(result, { status: result.ok ? 200 : 502 });
}
