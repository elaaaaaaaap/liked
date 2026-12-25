import { addLike, savePhoto, setPhotos, userByClipToken } from "@/lib/server/data";

export const maxDuration = 30;

const text = (body: string, status = 200) =>
  new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });

/**
 * For the iPhone shortcut: a photo from the camera roll becomes a like.
 * POST /api/upload?key=YOUR_KEY with a form field "photo" (a JPEG; the shortcut converts and shrinks it first).
 * Answers with the address of a page where you name it and pick its category; the shortcut opens that page.
 */
export async function POST(req: Request) {
  const url = new URL(req.url);
  const user = await userByClipToken(url.searchParams.get("key") ?? "");
  if (!user) return text("Liked couldn’t tell whose account this is. Copy your photo address again from the Add to Liked button page.", 403);

  let file: File | null = null;
  try {
    const form = await req.formData();
    const f = form.get("photo") ?? [...form.values()].find((v) => typeof v !== "string");
    file = f && typeof f !== "string" ? f : null;
  } catch {
    /* not a form */
  }
  if (!file) return text("No photo arrived. In the shortcut, the request body should be Form, with a File field called photo.", 400);

  const bytes = Buffer.from(await file.arrayBuffer());
  const jpeg = bytes[0] === 0xff && bytes[1] === 0xd8;
  if (!jpeg) return text("That photo isn’t a JPEG. Add “Convert Image to JPEG” in the shortcut before uploading.", 415);
  if (bytes.length > 1_100_000) return text("That photo is too big. Add “Resize Image” to 1600 wide in the shortcut before uploading.", 413);

  const photoId = await savePhoto(user.id, `data:image/jpeg;base64,${bytes.toString("base64")}`);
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
  // Shown as your own photo on the card.
  await setPhotos(user.id, like.id, [photoId], { adopt: true });
  return text(`${url.origin}/new/${like.id}`);
}
