import "server-only";
import { SignJWT, jwtVerify } from "jose";

const secretKey =
  process.env.SESSION_SECRET || "presensi-satpam-dev-secret-ganti-di-produksi";
const encodedKey = new TextEncoder().encode(secretKey);

export type AbsenTokenPayload = {
  kind: "absen";
  satpamId: number;
};

export async function createAbsenToken(satpamId: number) {
  return new SignJWT({ kind: "absen", satpamId } as AbsenTokenPayload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("15m")
    .sign(encodedKey);
}

export async function verifyAbsenToken(
  token: string | undefined
): Promise<AbsenTokenPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, encodedKey, {
      algorithms: ["HS256"],
    });
    if (payload.kind !== "absen" || typeof payload.satpamId !== "number") {
      return null;
    }
    return { kind: "absen", satpamId: payload.satpamId };
  } catch {
    return null;
  }
}
