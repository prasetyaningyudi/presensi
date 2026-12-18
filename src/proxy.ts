import { NextResponse, type NextRequest } from "next/server";
import { decrypt, SESSION_COOKIE } from "@/lib/session";

const protectedPages = ["/admin"];
const protectedApi = "/api/admin";

export default async function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;

  const isProtectedPage = protectedPages.some(
    (p) => path === p || path.startsWith(p + "/")
  );
  const isProtectedApi = path.startsWith(protectedApi);

  if (!isProtectedPage && !isProtectedApi) return NextResponse.next();

  const token = req.cookies.get(SESSION_COOKIE)?.value;
  const session = await decrypt(token);

  if (!session) {
    if (isProtectedApi) {
      return NextResponse.json(
        { error: "Sesi tidak valid, silakan login ulang." },
        { status: 401 }
      );
    }
    return NextResponse.redirect(new URL("/login", req.nextUrl));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!api/auth|api/absen|_next/static|_next/image|favicon.ico|uploads).*)",
  ],
};
