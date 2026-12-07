import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { unzipSync } from "fflate";
import { buildPhotoArchive, photoSource } from "../lib/property-photos.mjs";

test("mixed PNG/WebP photos become real JPEGs in an ordered ZIP", async () => {
  const inputs = await Promise.all(["png", "webp"].map((format) =>
    sharp({ create: { width: 64, height: 48, channels: 4, background: "#ff000080" } }).toFormat(format).toBuffer()));
  let i = 0;
  const zip = await buildPhotoArchive([{ url: "/api/media/a.png" }, { url: "/api/media/b.webp" }], {
    propertyId: 11, loadPhoto: async () => inputs[i++],
  });
  const files = unzipSync(zip);
  assert.deepEqual(Object.keys(files), ["Brickbaaz-Property-11-Photo-01.jpg", "Brickbaaz-Property-11-Photo-02.jpg"]);
  for (const data of Object.values(files)) {
    const metadata = await sharp(data).metadata();
    assert.equal(metadata.format, "jpeg");
    assert.equal(metadata.hasAlpha, false);
  }
});

test("untrusted hosts, wrong cloud, redirects-by-source and local traversal are rejected before fetching", async () => {
  for (const url of ["http://127.0.0.1/photo.jpg", "https://res.cloudinary.com.evil.test/desk/image/upload/a.jpg", "https://res.cloudinary.com/other/image/upload/a.jpg", "https://res.cloudinary.com/desk/image/fetch/https://example.com/a.jpg", "/api/media/../secret.jpg", "/api/media/a.mp4"]) {
    let fetched = false;
    await assert.rejects(buildPhotoArchive([{ url }], { propertyId: 1, cloud: "desk", loadPhoto: async () => { fetched = true; } }));
    assert.equal(fetched, false);
  }
  assert.equal(photoSource("https://res.cloudinary.com/desk/image/upload/v123/photo.png", "desk").remote.includes("/v123/"), true);
});

test("empty, excessive and corrupt photos do not yield partial archives", async () => {
  await assert.rejects(buildPhotoArchive([], { propertyId: 1 }));
  await assert.rejects(buildPhotoArchive(Array(21).fill({ url: "/api/media/a.jpg" }), { propertyId: 1 }));
  await assert.rejects(buildPhotoArchive([{ url: "/api/media/a.jpg" }], { propertyId: 1, loadPhoto: async () => Buffer.from("not an image") }));
});

const routeSource = readFileSync("app/api/owner/properties/[id]/photos/route.js", "utf8")
  .replace(/^import .*;\r?\n/gm, "")
  .replace(/export const /g, "const ")
  .replace("export async function GET", "async function GET");
function handler(owner, property) {
  let query, built = false;
  const GET = new Function("getOwner", "prisma", "UPLOAD_DIR", "tooMany", "buildPhotoArchive", routeSource + ";return GET;")(
    async () => owner,
    { property: { findFirst: async (args) => { query = args; return property; } } },
    "unused", () => false,
    async () => { built = true; return new Uint8Array([80, 75]); },
  );
  return { GET, query: () => query, built: () => built };
}
test("anonymous requests cannot query listings or download", async () => {
  const h = handler(null, null);
  assert.equal((await h.GET(null, { params: Promise.resolve({ id: "11" }) })).status, 401);
  assert.equal(h.query(), undefined);
  assert.equal(h.built(), false);
});
test("query scopes listing to signed-in owner and missing listing returns 404", async () => {
  const h = handler({ id: 7 }, null);
  assert.equal((await h.GET(null, { params: Promise.resolve({ id: "11" }) })).status, 404);
  assert.deepEqual(h.query().where, { id: 11, ownerId: 7 });
  assert.deepEqual(h.query().select.media.where, { kind: "IMAGE" });
  assert.equal(h.built(), false);
});
test("invalid IDs and photo-less listings return helpful errors", async () => {
  const h = handler({ id: 7 }, { media: [] });
  assert.equal((await h.GET(null, { params: { id: "invalid" } })).status, 400);
  assert.equal((await h.GET(null, { params: { id: "11" } })).status, 404);
});
test("authorized download returns private ZIP attachment headers", async () => {
  const h = handler({ id: 7 }, { media: [{ url: "/api/media/a.jpg" }] });
  const response = await h.GET(null, { params: { id: "11" } });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-type"), "application/zip");
  assert.match(response.headers.get("content-disposition"), /Brickbaaz-Property-11-Photos.zip/);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
});
