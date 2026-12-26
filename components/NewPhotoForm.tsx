"use client";

import { useRouter } from "next/navigation";
import { PhotoNamer } from "./PhotoNamer";
import type { Like } from "@/lib/types";

/** The shortcut's page: name the photo you just shared and pick its list. */
export function NewPhotoForm({ like }: { like: Like }) {
  const router = useRouter();
  return (
    <div className="new-photo-body">
      <p className="welcome-tagline">Saved to Liked ♥</p>
      <PhotoNamer
        likeId={like.id}
        photo={like.photos?.[0] ?? null}
        asDialog={false}
        onSaved={() => {
          router.push("/");
          router.refresh();
        }}
      />
    </div>
  );
}
