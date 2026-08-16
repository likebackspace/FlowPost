import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { generatePost } from "@/lib/generate";
import { isPlatformId } from "@/lib/platforms";
import { saveImage } from "@/lib/server/image-store";
import type { GeneratedPost } from "@/lib/types";

export const maxDuration = 120;

export async function POST(req: Request) {
  const session = await auth();
  if (!session) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  const topic = typeof body?.topic === "string" ? body.topic.trim() : "";
  if (!topic) {
    return NextResponse.json({ error: "Please provide a topic" }, { status: 400 });
  }
  if (topic.length > 500) {
    return NextResponse.json({ error: "Topic is too long (max 500 chars)" }, { status: 400 });
  }

  const targetPlatform =
    typeof body?.targetPlatform === "string" && isPlatformId(body.targetPlatform)
      ? body.targetPlatform
      : "twitter";
  const tone = typeof body?.tone === "string" && body.tone ? body.tone.slice(0, 50) : "engaging";
  const includeImage = body?.includeImage !== false;

  try {
    const result = await generatePost({ topic, tone, targetPlatform, includeImage });

    const post: GeneratedPost = { text: result.text, demo: result.demo };
    if (result.image) {
      // Stored server-side so publishing can reuse it (and Instagram can
      // fetch it by public URL); the data URL is only for browser preview.
      post.imageId = await saveImage(result.image.buffer, result.image.mimeType);
      post.imageDataUrl = `data:${result.image.mimeType};base64,${result.image.buffer.toString("base64")}`;
    }
    return NextResponse.json(post);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Generation failed";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
