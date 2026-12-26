import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { claimPhoto, recordAdd } from "@/lib/server/data";
import { viewer } from "@/lib/server/viewer";

export const dynamic = "force-dynamic";

/** The shortcut opens this after sending a photo: it goes into the signed-in person's Liked, then they name it. */
export default async function ClaimPhoto({ params }: { params: Promise<{ id: string }> }) {
  const me = await viewer();
  if (!me) redirect("/welcome");
  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const likeId = await claimPhoto(me.id, (await params).id, origin);
  if (!likeId)
    redirect(`/new/problem?m=${encodeURIComponent("That photo link has already been used or has run out. Share the photo to Liked again.")}`);
  await recordAdd(me.id, "share"); // a photo shared from the phone's camera roll
  redirect(`/new/${likeId}`);
}
