import sharp from "sharp";
import { addLike, recordAdd, savePendingPhoto, savePhoto, setPhotos, userByClipToken } from "@/lib/server/data";
import { currentUser } from "@/lib/server/auth";

export const maxDuration = 30;

/**
 * For the iPhone shortcut: a photo from the camera roll becomes a like.
 * POST /api/upload?key=YOUR_KEY with the photo as a form file (any field name) or as the whole request body.
 * Always answers with a web address, so the shortcut's "Open URLs" can open it: the page to name the photo
 * and pick its category, or a page explaining what went wrong.
 */
export async function POST(req: Request) {
  const url = new URL(req.url);
  // The photo button on the site asks for JSON; the shortcut gets a plain web address.
  const asJson = url.searchParams.get("format") === "json";
  const answer = (path: string) =>
    asJson
      ? Response.json(path.startsWith("/new/problem") ? { error: decodeURIComponent(path.split("m=")[1] ?? "") } : { next: path }, { status: path.startsWith("/new/problem") ? 400 : 200 })
      : new Response(`${url.origin}${path}`, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  const problem = (message: string) => answer(`/new/problem?m=${encodeURIComponent(message)}`);

  // The shortcut sends its key; the site's photo button is already signed in.
  const key = url.searchParams.get("key");
  const user = key ? await userByClipToken(key) : await currentUser();
  if (!user) return problem("Liked couldn’t tell whose account this is. Copy your photo address again from the Add to Liked button page and paste it into the shortcut.");

  let bytes: Buffer | null = null;
  const type = req.headers.get("content-type") ?? "";
  try {
    if (type.includes("multipart/form-data") || type.includes("application/x-www-form-urlencoded")) {
      const form = await req.formData();
      const file = form.get("photo") ?? [...form.values()].find((v) => typeof v !== "string");
      if (file && typeof file !== "string") bytes = Buffer.from(await file.arrayBuffer());
    } else {
      // "Request Body: File" sends the photo itself.
      const raw = Buffer.from(await req.arrayBuffer());
      if (raw.length) bytes = raw;
    }
  } catch {
    /* handled below */
  }
  if (!bytes) return problem("No photo arrived. In the shortcut, Get Contents of URL needs the photo in its request body (Form, with a File field).");
  if (bytes.length > 25_000_000) return problem("That photo is too big to send. Add Resize Image (1600 wide) before uploading.");

  // Turn it the right way up, shrink it, and save it as a JPEG.
  let jpeg: Buffer;
  try {
    jpeg = await sharp(bytes).rotate().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer();
  } catch {
    return problem("Liked couldn’t read that photo. Add Convert Image to JPEG in the shortcut before uploading.");
  }

  // From the shortcut: keep it until the person whose phone sent it opens the link, signed in.
  // (The shortcut may be someone else's copy, with their key in it.)
  if (!asJson) {
    const pending = await savePendingPhoto(user.id, `data:image/jpeg;base64,${jpeg.toString("base64")}`);
    return answer(`/new/claim/${pending}`);
  }
  const photoId = await savePhoto(user.id, `data:image/jpeg;base64,${jpeg.toString("base64")}`);
  const like = await addLike(user.id, {
    url: `${url.origin}/api/photo/${photoId}`,
    title: "New photo",
    image: null,
    images: [],
    description: null,
    site: "Your photo",
    category: "Other",
    kind: null,
    brand: null,
    location: null,
    price: null,
  });
  await setPhotos(user.id, like.id, [photoId], { adopt: true });
  await recordAdd(user.id, "photo"); // the camera button in the add bar
  if (asJson) return Response.json({ next: `/new/${like.id}`, id: like.id, photo: photoId });
  return answer(`/new/${like.id}`);
}
