import { NextResponse } from "next/server";
import { z } from "zod";
import { updateUserProfile } from "@/lib/auth";
import { handleApiError, requireApiUser } from "@/lib/http";

const profilePatchSchema = z.object({
  name: z.string().min(1).max(80).optional(),
  address: z.string().min(3).max(240).optional(),
  city: z.string().min(2).max(60).optional(),
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]).optional(),
  allergens: z.array(z.string()).optional(),
  defaultBudget: z.number().min(50).max(50000).optional(),
});

export async function GET(req: Request) {
  try {
    const user = await requireApiUser(req);
    return NextResponse.json({ user });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: Request) {
  try {
    const user = await requireApiUser(req);
    const patch = profilePatchSchema.parse(await req.json());
    const updated = await updateUserProfile(user.id, patch);
    return NextResponse.json({ user: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
