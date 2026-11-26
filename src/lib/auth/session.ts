import "server-only";
import { cookies } from "next/headers";
import { SESSION_COOKIE, sessionMaxAgeSeconds, signSession, verifySession } from "./token";

export async function createSession(adminId: string, tokenVersion: number) {
  const token = await signSession({ sub: adminId, tv: tokenVersion });
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: sessionMaxAgeSeconds(),
  });
}

export async function destroySession() {
  const store = await cookies();
  store.set(SESSION_COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
}

export async function readSession() {
  const store = await cookies();
  return verifySession(store.get(SESSION_COOKIE)?.value);
}
