import "server-only";
import { NextResponse } from "next/server";
import { AuthError, currentUser, type User } from "./auth";

export const json = (data: unknown, status = 200) => NextResponse.json(data, { status });
export const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function body<T>(req: Request): Promise<Partial<T>> {
  return ((await req.json().catch(() => ({}))) ?? {}) as Partial<T>;
}

/** Wrap a route handler that needs a signed-in user. */
export function authed<A extends unknown[]>(handler: (user: User, req: Request, ...rest: A) => Promise<Response>) {
  return async (req: Request, ...rest: A) => {
    try {
      const user = await currentUser();
      if (!user) return fail("Please sign in.", 401);
      return await handler(user, req, ...rest);
    } catch (e) {
      return handleError(e);
    }
  };
}

export function handleError(e: unknown) {
  if (e instanceof AuthError) return fail(e.message, 400);
  console.error(e);
  return fail("Something went wrong. Please try again.", 500);
}
