import { NextResponse } from "next/server";
import { z } from "zod";
import { createEvalUserAndToken } from "@/lib/auth";
import { handleApiError } from "@/lib/http";
import { normalizeDiet } from "@/lib/guardrails";

const evalTokenSchema = z.object({
  diet: z.enum(["veg", "jain", "eggetarian", "nonveg"]).optional().default("veg"),
  allergens: z.array(z.string()).optional().default([]),
  city: z.string().min(1).optional().default("Bengaluru"),
  budget: z.number().positive().optional().default(500),
  address: z.string().optional(),
  name: z.string().optional(),
});

/**
 * Required automated grading contract:
 * POST /api/eval/token
 * Creates a fresh isolated user with the requested profile and returns
 * { "token": "..." } usable as the Bearer token for /mcp and /api/*.
 */
export async function POST(req: Request) {
  try {
    const raw = await req.json().catch(() => ({}));
    const body = evalTokenSchema.parse(raw);

    const { user, token } = await createEvalUserAndToken({
      diet: normalizeDiet(body.diet),
      allergens: body.allergens,
      city: body.city,
      budget: body.budget,
      address: body.address,
      name: body.name,
    });

    return NextResponse.json(
      {
        token,
        user: {
          id: user.id,
          diet: user.diet,
          allergens: user.allergens,
          city: user.city,
          budget: user.defaultBudget,
          address: user.address,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
