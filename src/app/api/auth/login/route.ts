import { NextResponse } from "next/server";
import { z } from "zod";
import { loginUser } from "@/lib/auth";
import { handleApiError, setSessionCookie } from "@/lib/http";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(req: Request) {
  try {
    const body = loginSchema.parse(await req.json());
    const { user, token } = await loginUser(body);
    const res = NextResponse.json({ user, token });
    return setSessionCookie(res, token);
  } catch (err) {
    return handleApiError(err);
  }
}
