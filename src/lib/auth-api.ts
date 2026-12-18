import { NextResponse } from "next/server";
import { getSession } from "./session";

export async function requireAdmin() {
  const session = await getSession();
  if (!session) {
    return {
      session: null,
      error: NextResponse.json(
        { error: "Sesi tidak valid, silakan login ulang." },
        { status: 401 }
      ),
    };
  }
  return { session, error: null };
}
