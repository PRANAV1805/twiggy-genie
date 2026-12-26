import fs from "node:fs";
import path from "node:path";
import { count } from "drizzle-orm";
import type { AppDatabase } from "./index";
import { dishes, restaurants, type VegType } from "./schema";

interface RawRestaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
}

interface RawDish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: VegType;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
}

export function loadDatasetFiles() {
  const datasetDir = path.join(process.cwd(), "Dataset");
  const rawRestaurants = JSON.parse(
    fs.readFileSync(path.join(datasetDir, "restaurants.json"), "utf8")
  ) as RawRestaurant[];
  const rawDishes = JSON.parse(
    fs.readFileSync(path.join(datasetDir, "dishes.json"), "utf8")
  ) as RawDish[];
  return { rawRestaurants, rawDishes };
}

export async function seedCatalog(
  db: AppDatabase
): Promise<{ restaurantsCount: number; dishesCount: number }> {
  const { rawRestaurants, rawDishes } = loadDatasetFiles();

  // Upsert restaurants preserving exact dataset IDs (R001-R120)
  for (let i = 0; i < rawRestaurants.length; i += 40) {
    const chunk = rawRestaurants.slice(i, i + 40).map((r) => ({
      id: r.id,
      name: r.name,
      city: r.city,
      cuisine: r.cuisine,
      description: r.description,
      lat: r.lat,
      lng: r.lng,
      rating: r.rating,
      openHours: r.open_hours,
      isOpen: r.is_open,
      priceBand: r.price_band,
    }));
    await db
      .insert(restaurants)
      .values(chunk)
      .onConflictDoNothing({ target: restaurants.id });
  }

  // Upsert dishes preserving exact dataset IDs (D0001-D3000)
  for (let i = 0; i < rawDishes.length; i += 200) {
    const chunk = rawDishes.slice(i, i + 200).map((d) => ({
      id: d.id,
      restaurantId: d.restaurant_id,
      name: d.name,
      vegType: d.veg_type,
      jainFriendly: d.jain_friendly,
      spiceLevel: d.spice_level,
      allergens: d.allergens.map((a) => a.toLowerCase().trim()),
      price: Math.round(d.price),
      prepMinutes: Math.round(d.prep_minutes),
      rating: d.rating,
    }));
    await db
      .insert(dishes)
      .values(chunk)
      .onConflictDoNothing({ target: dishes.id });
  }

  const [{ value: restaurantsCount }] = await db
    .select({ value: count() })
    .from(restaurants);
  const [{ value: dishesCount }] = await db.select({ value: count() }).from(dishes);

  return { restaurantsCount, dishesCount };
}

export async function seedCatalogIfEmpty(db: AppDatabase): Promise<void> {
  const [{ value: restaurantCount }] = await db
    .select({ value: count() })
    .from(restaurants);
  const [{ value: dishCount }] = await db.select({ value: count() }).from(dishes);

  if (restaurantCount >= 120 && dishCount >= 3000) {
    return;
  }
  await seedCatalog(db);
}
