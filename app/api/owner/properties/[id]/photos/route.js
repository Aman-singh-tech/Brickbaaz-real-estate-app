import { getOwner } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { UPLOAD_DIR } from "@/lib/media";
import { tooMany } from "@/lib/ratelimit";
import { buildPhotoArchive } from "@/lib/property-photos.mjs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
const error = (message, status) => Response.json({ error: message }, {
  status, headers: { "Cache-Control": "private, no-store" },
});

export async function GET(_request, { params }) {
  const owner = await getOwner();
  if (!owner) return error("Please sign in to the owner app.", 401);
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0 || id > 2147483647) return error("Invalid listing.", 400);
  const property = await prisma.property.findFirst({
    where: { id, ownerId: owner.id },
    select: { media: { where: { kind: "IMAGE" }, orderBy: [{ sort: "asc" }, { id: "asc" }], select: { url: true } } },
  });
  if (!property) return error("Listing not found.", 404);
  if (!property.media.length) return error("This listing has no photos to download.", 404);
  if (tooMany(`photo-download:${owner.id}`, 4, 60000)) return error("Please wait a minute before downloading again.", 429);
  try {
    const archive = await buildPhotoArchive(property.media, {
      propertyId: id, cloud: process.env.CLOUDINARY_CLOUD_NAME, uploadDir: UPLOAD_DIR,
    });
    return new Response(archive, { headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="Brickbaaz-Property-${id}-Photos.zip"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    } });
  } catch {
    return error("Could not prepare all photos. Please try again or check that the listing photos are available.", 502);
  }
}
