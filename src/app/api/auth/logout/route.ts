import { NextResponse } from "next/server";
import { extractBearerToken, revokeToken } from "@/lib/auth";
import { clearSessionCookie, getSessionCookie, handleApiError } from "@/lib/http";

export async function POST(req: Request) {
  try {
    const cookieToken = await getSessionCookie();
    const token = extractBearerToken(req.headers.get("authorization"), cookieToken);
    await revokeToken(token);
    const res = NextResponse.json({ ok: true });
    return clearSessionCookie(res);
  } catch (err) {
    return handleApiError(err);
  }
}
