import { ResetForm } from "@/components/ResetForm";

export default function Reset() {
  return (
    <main className="welcome">
      <h1 className="welcome-logo">Liked.</h1>
      <p className="welcome-tagline">Choose a new password.</p>
      <ResetForm />
    </main>
  );
}
