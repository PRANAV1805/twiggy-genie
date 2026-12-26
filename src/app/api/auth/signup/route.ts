import { NextResponse } from "next/server";
import { z } from "zod";
import { signupUser } from "@/lib/auth";
import { handleApiError, setSessionCookie } from "@/lib/http";

const signupSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  name: z.string().min(1).max(80),
  city: z.string().optional(),
  address: z.string().optional(),
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]).optional(),
  allergens: z.array(z.string()).optional(),
  defaultBudget: z.number().positive().optional(),
});

export async function POST(req: Request) {
  try {
    const body = signupSchema.parse(await req.json());
    const { user, token } = await signupUser(body);
    const res = NextResponse.json({ user, token }, { status: 201 });
    return setSessionCookie(res, token);
  } catch (err) {
    return handleApiError(err);
  }
}
