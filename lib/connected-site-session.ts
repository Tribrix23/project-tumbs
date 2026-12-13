import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { ConnectedSite } from "@/lib/connected-site-admins";

export const CONNECTED_SITE_TOKEN_SECONDS = 3600;
const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
const issuer = "jdjs-connected-sites";
type Claims = { iss: string; sub: string; site: ConnectedSite; version: string; iat: number; exp: number };
function signature(value: string) {
  const secret = process.env.CONNECTED_SITE_TOKEN_SECRET || process.env.SUPABASE_SECRET_APIKEY;
  if (!secret) throw new Error("Connected-site session signing is not configured.");
  const key = createHmac("sha256", secret).update("jdjs:connected-site:v1").digest();
  return createHmac("sha256", key).update(value).digest();
}
export function connectedSitePasswordVersion(hash: string, updatedAt: string): string {
  return createHash("sha256").update(JSON.stringify([hash, updatedAt])).digest("base64url");
}
export function createConnectedSiteToken(id: string, site: ConnectedSite, hash: string, updatedAt: string): string {
  const now = Math.floor(Date.now() / 1000);
  const claims: Claims = { iss: issuer, sub: id, site, version: connectedSitePasswordVersion(hash, updatedAt), iat: now, exp: now + CONNECTED_SITE_TOKEN_SECONDS };
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
  const value = `${header}.${payload}`;
  return `${value}.${signature(value).toString("base64url")}`;
}
export function readConnectedSiteToken(token: string, site: ConnectedSite): Claims | null {
  if (!token || token.length > 2048 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) return null;
  const [encodedHeader, payload, signed] = token.split(".");
  if (encodedHeader !== header) return null;
  const expected = signature(`${encodedHeader}.${payload}`), supplied = Buffer.from(signed, "base64url");
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) return null;
  let claims: Claims;
  try { claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")); } catch { return null; }
  const now = Math.floor(Date.now() / 1000);
  if (!claims || claims.iss !== issuer || claims.site !== site || typeof claims.sub !== "string"
    || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(claims.sub)
    || typeof claims.version !== "string" || !/^[\w-]{43}$/.test(claims.version)
    || !Number.isSafeInteger(claims.exp) || !Number.isSafeInteger(claims.iat)
    || claims.iat > now || claims.exp <= now || claims.exp <= claims.iat
    || claims.exp - claims.iat > CONNECTED_SITE_TOKEN_SECONDS) return null;
  return claims;
}
