import { promises as fs } from "fs";
import path from "path";
import crypto from "crypto";

/**
 * Minimal filesystem store for generated images. Images are saved under
 * `.data/images` and served publicly via `/api/images/[id]` so that
 * platforms which fetch media by URL (Instagram) can reach them once the
 * app is deployed on a public origin.
 */

const STORE_DIR = path.join(process.cwd(), ".data", "images");
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

const EXT_BY_MIME: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/svg+xml": "svg",
};
const MIME_BY_EXT = Object.fromEntries(
  Object.entries(EXT_BY_MIME).map(([mime, ext]) => [ext, mime])
);

export interface StoredImage {
  buffer: Buffer;
  mimeType: string;
}

export async function saveImage(buffer: Buffer, mimeType: string): Promise<string> {
  const ext = EXT_BY_MIME[mimeType];
  if (!ext) throw new Error(`Unsupported image type: ${mimeType}`);
  await fs.mkdir(STORE_DIR, { recursive: true });
  const id = crypto.randomUUID();
  await fs.writeFile(path.join(STORE_DIR, `${id}.${ext}`), buffer);
  void pruneOldImages();
  return id;
}

export async function getImage(id: string): Promise<StoredImage | null> {
  // Ids are UUIDs we issued; reject anything else to prevent path traversal.
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  for (const [ext, mime] of Object.entries(MIME_BY_EXT)) {
    try {
      const buffer = await fs.readFile(path.join(STORE_DIR, `${id}.${ext}`));
      return { buffer, mimeType: mime };
    } catch {
      // try next extension
    }
  }
  return null;
}

async function pruneOldImages(): Promise<void> {
  try {
    const entries = await fs.readdir(STORE_DIR);
    const cutoff = Date.now() - MAX_AGE_MS;
    for (const entry of entries) {
      const file = path.join(STORE_DIR, entry);
      const stat = await fs.stat(file).catch(() => null);
      if (stat && stat.mtimeMs < cutoff) await fs.unlink(file).catch(() => {});
    }
  } catch {
    // best-effort cleanup
  }
}
