import { getImage } from "@/lib/server/image-store";

/**
 * Publicly serves generated images. Intentionally unauthenticated: Instagram's
 * publishing API fetches the image from this URL server-to-server. Ids are
 * unguessable UUIDs and images expire after 24 hours.
 */
export async function GET(
  _req: Request,
  { params }: RouteContext<"/api/images/[id]">
) {
  const { id } = await params;
  const image = await getImage(id);
  if (!image) {
    return new Response("Not found", { status: 404 });
  }
  return new Response(new Uint8Array(image.buffer), {
    headers: {
      "content-type": image.mimeType,
      "cache-control": "public, max-age=86400, immutable",
    },
  });
}
