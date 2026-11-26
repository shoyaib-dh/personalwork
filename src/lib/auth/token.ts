import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "poms_session";

export type SessionPayload = { sub: string; tv: number };

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) {
    throw new Error("SESSION_SECRET must be set and at least 32 characters long.");
  }
  return new TextEncoder().encode(s);
}

export function sessionMaxAgeSeconds() {
  const hours = Number(process.env.SESSION_MAX_AGE_HOURS ?? 12);
  return Math.max(1, Number.isFinite(hours) ? hours : 12) * 60 * 60;
}

export async function signSession(payload: SessionPayload) {
  return new SignJWT({ tv: payload.tv })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(`${sessionMaxAgeSeconds()}s`)
    .sign(secret());
}

export async function verifySession(token: string | undefined | null): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    if (!payload.sub || typeof payload.tv !== "number") return null;
    return { sub: payload.sub, tv: payload.tv };
  } catch {
    return null;
  }
}
