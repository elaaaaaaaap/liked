import { startReset } from "@/lib/server/auth";
import { body, fail, json } from "@/lib/server/http";
import { mailReady, sendMail } from "@/lib/server/mail";

export async function POST(req: Request) {
  if (!mailReady()) return fail("Password reset emails aren’t switched on yet. Ask whoever invited you to reset it for you.", 503);
  const { email } = await body<{ email: string }>(req);
  const reset = await startReset(email);
  if (reset) {
    const link = `${new URL(req.url).origin}/reset#${reset.token}`;
    await sendMail(
      reset.email,
      "Reset your Liked password",
      `Hi ${reset.name},\n\nChoose a new password for Liked here (the link works for an hour):\n${link}\n\nIf you didn’t ask for this, you can ignore this email.`,
      `<p>Hi ${reset.name.replace(/[<>&]/g, "")},</p><p><a href="${link}">Choose a new password for Liked</a>. The link works for an hour.</p><p>If you didn’t ask for this, you can ignore this email.</p>`,
    ).catch(() => null);
  }
  // Same answer either way, so nobody can find out who has an account.
  return json({ ok: true });
}
