import { NextResponse } from "next/server";
import { count } from "drizzle-orm";
import { getDb, getDbMode } from "@/db";
import { dishes, restaurants } from "@/db/schema";
import { llmRouter } from "@/lib/llm/router";

export async function GET() {
  const db = await getDb();
  const [{ value: restaurantCount }] = await db
    .select({ value: count() })
    .from(restaurants);
  const [{ value: dishCount }] = await db.select({ value: count() }).from(dishes);

  return NextResponse.json({
    ok: true,
    service: "twiggy-genie",
    dbMode: getDbMode(),
    catalog: {
      restaurants: restaurantCount,
      dishes: dishCount,
    },
    llm: llmRouter.getPoolStatus(),
  });
}
