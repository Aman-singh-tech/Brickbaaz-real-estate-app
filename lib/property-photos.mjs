import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { zipSync } from "fflate";

const INPUT_LIMIT = 8 * 1024 * 1024;
// Stay below the hosting platform's buffered binary-response limit.
const ARCHIVE_LIMIT = 4 * 1024 * 1024;

export function photoSource(value, cloud) {
  if (typeof value !== "string") throw Error("Invalid photo source.");
  const local = /^\/api\/media\/([\w-]+\.(?:jpg|jpeg|png|webp))$/i.exec(value);
  if (local) return { local: local[1] };
  const url = new URL(value);
  if (url.protocol !== "https:" || url.hostname !== "res.cloudinary.com" ||
      url.port || url.username || url.password || !cloud ||
      !url.pathname.startsWith(`/${cloud}/image/upload/`)) {
    throw Error("Unsupported photo source. Please re-upload this photo.");
  }
  return { remote: url.href };
}

async function readPhoto(source, { uploadDir, signal }) {
  if (source.local) {
    const file = path.join(uploadDir, source.local);
    if ((await fs.stat(file)).size > INPUT_LIMIT) throw Error("A photo is too large.");
    return fs.readFile(file);
  }
  const response = await fetch(source.remote, { signal, redirect: "error" });
  if (!response.ok || !response.headers.get("content-type")?.startsWith("image/")) {
    throw Error("Could not load a photo. Please try again.");
  }
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > INPUT_LIMIT) throw Error("A photo is too large.");
      chunks.push(value);
    }
  } finally {
    await reader.cancel();
  }
  return Buffer.concat(chunks);
}

export async function buildPhotoArchive(media, { propertyId, cloud, uploadDir, loadPhoto = readPhoto }) {
  if (!media.length) throw Error("This listing has no photos to download.");
  if (media.length > 20) throw Error("Download supports up to 20 photos per listing.");
  // Validate every URL before any network or disk read.
  const sources = media.map((photo) => photoSource(photo.url, cloud));
  const budget = Math.floor((ARCHIVE_LIMIT - 65536) / media.length);
  const files = {};
  const signal = AbortSignal.timeout(45000);
  for (let i = 0; i < sources.length; i++) {
    signal.throwIfAborted();
    const input = await loadPhoto(sources[i], { uploadDir, signal });
    if (input.length > INPUT_LIMIT) throw Error("A photo is too large.");
    let jpg;
    for (const [width, quality] of [[2560, 88], [1920, 82], [1280, 75], [960, 65], [640, 60]]) {
      jpg = await sharp(input, { limitInputPixels: 40_000_000 })
        .rotate().resize({ width, height: width, fit: "inside", withoutEnlargement: true })
        .flatten({ background: "#ffffff" }).jpeg({ quality, mozjpeg: true }).toBuffer();
      if (jpg.length <= budget) break;
    }
    if (jpg.length > budget) throw Error("Photos could not fit in a mobile-friendly ZIP. Please contact support.");
    files[`Brickbaaz-Property-${propertyId}-Photo-${String(i + 1).padStart(2, "0")}.jpg`] = new Uint8Array(jpg);
  }
  return zipSync(files, { level: 0 });
}
