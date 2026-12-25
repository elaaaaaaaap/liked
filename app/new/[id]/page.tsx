import { notFound, redirect } from "next/navigation";
import { NewPhotoForm } from "@/components/NewPhotoForm";
import { likeById } from "@/lib/server/data";
import { viewer } from "@/lib/server/viewer";

export const dynamic = "force-dynamic";

/** Where the shortcut lands after uploading a photo: name it and pick its category. */
export default async function NewPhoto({ params }: { params: Promise<{ id: string }> }) {
  const me = await viewer();
  if (!me) redirect("/welcome");
  const like = await likeById(me.id, (await params).id);
  if (!like) notFound();
  return (
    <main className="welcome new-photo">
      <h1 className="welcome-logo">Liked.</h1>
      <NewPhotoForm like={like} />
    </main>
  );
}
