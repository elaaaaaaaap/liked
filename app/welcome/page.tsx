import { redirect } from "next/navigation";
import { currentUser } from "@/lib/server/auth";
import { AuthForm } from "@/components/AuthForm";

export const dynamic = "force-dynamic";

export default async function Welcome() {
  if (await currentUser()) redirect("/");
  return (
    <main className="welcome">
      <h1 className="welcome-logo">Liked.</h1>
      <p className="welcome-tagline">Everything you like, in one place.</p>
      <AuthForm />
    </main>
  );
}
