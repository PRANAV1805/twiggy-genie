import crypto from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { sessions, users, type Diet } from "@/db/schema";
import { TwiggyError } from "./errors";
import { getDefaultCoordsForCity, normalizeCity } from "./geo";
import { normalizeAllergens, normalizeDiet } from "./guardrails";

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  address: string;
  city: string;
  lat: number;
  lng: number;
  diet: Diet;
  allergens: string[];
  defaultBudget: number;
  isEvalUser: boolean;
}

function toAuthUser(row: typeof users.$inferSelect): AuthUser {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    address: row.address,
    city: row.city,
    lat: row.lat,
    lng: row.lng,
    diet: normalizeDiet(row.diet),
    allergens: normalizeAllergens(row.allergens),
    defaultBudget: row.defaultBudget,
    isEvalUser: row.isEvalUser,
  };
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, keyHex] = stored.split(":");
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, "hex");
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

function generateToken(): string {
  return `tg_${crypto.randomBytes(24).toString("hex")}`;
}

export function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(10).toString("hex")}`;
}

export async function createSessionForUser(userId: string): Promise<string> {
  const db = await getDb();
  const token = generateToken();
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await db.insert(sessions).values({
    id: generateId("ses"),
    userId,
    tokenHash,
    expiresAt,
  });

  return token;
}

export async function signupUser(input: {
  email: string;
  password: string;
  name: string;
  city?: string;
  address?: string;
  diet?: Diet;
  allergens?: string[];
  defaultBudget?: number;
}): Promise<{ user: AuthUser; token: string }> {
  const db = await getDb();
  const email = input.email.trim().toLowerCase();

  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (existing) {
    throw new TwiggyError(
      "CONFLICT",
      "An account with this email already exists.",
      409
    );
  }

  const city = normalizeCity(input.city ?? "Bengaluru");
  const coords = getDefaultCoordsForCity(city);
  const id = generateId("usr");

  const [created] = await db
    .insert(users)
    .values({
      id,
      email,
      name: input.name.trim() || "Twiggy User",
      passwordHash: hashPassword(input.password),
      address: input.address?.trim() || coords.defaultAddress,
      city,
      lat: coords.lat,
      lng: coords.lng,
      diet: normalizeDiet(input.diet),
      allergens: normalizeAllergens(input.allergens),
      defaultBudget: Math.max(50, Math.round(input.defaultBudget ?? 500)),
      isEvalUser: false,
    })
    .returning();

  const token = await createSessionForUser(created.id);
  return { user: toAuthUser(created), token };
}

export async function loginUser(input: {
  email: string;
  password: string;
}): Promise<{ user: AuthUser; token: string }> {
  const db = await getDb();
  const email = input.email.trim().toLowerCase();

  const [userRow] = await db
    .select()
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (!userRow || !verifyPassword(input.password, userRow.passwordHash)) {
    throw new TwiggyError("UNAUTHORIZED", "Invalid email or password.", 401);
  }

  const token = await createSessionForUser(userRow.id);
  return { user: toAuthUser(userRow), token };
}

/**
 * Required automated eval contract:
 * POST /api/eval/token -> creates a fresh isolated user with the given profile
 * and returns a bearer token usable against /mcp and /api/*.
 */
export async function createEvalUserAndToken(input: {
  diet?: Diet;
  allergens?: string[];
  city?: string;
  budget?: number;
  address?: string;
  name?: string;
}): Promise<{ user: AuthUser; token: string }> {
  const db = await getDb();
  const id = generateId("eval");
  const city = normalizeCity(input.city ?? "Bengaluru");
  const coords = getDefaultCoordsForCity(city);

  const [created] = await db
    .insert(users)
    .values({
      id,
      email: `${id}@eval.twiggy.local`,
      name: input.name?.trim() || `Eval User (${city})`,
      passwordHash: hashPassword(crypto.randomBytes(24).toString("hex")),
      address: input.address?.trim() || coords.defaultAddress,
      city,
      lat: coords.lat,
      lng: coords.lng,
      diet: normalizeDiet(input.diet),
      allergens: normalizeAllergens(input.allergens),
      defaultBudget: Math.max(50, Math.round(input.budget ?? 500)),
      isEvalUser: true,
    })
    .returning();

  const token = await createSessionForUser(created.id);
  return { user: toAuthUser(created), token };
}

export function extractBearerToken(
  authHeader: string | null | undefined,
  cookieToken?: string | null
): string | null {
  if (authHeader) {
    const parts = authHeader.trim().split(/\s+/);
    if (parts.length === 2 && parts[0].toLowerCase() === "bearer" && parts[1]) {
      return parts[1].trim();
    }
  }
  if (cookieToken) {
    return cookieToken.trim();
  }
  return null;
}

export async function authenticateToken(token: string | null): Promise<AuthUser | null> {
  if (!token) return null;
  const db = await getDb();
  const tokenHash = hashToken(token);

  const rows = await db
    .select({
      session: sessions,
      user: users,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(eq(sessions.tokenHash, tokenHash))
    .limit(1);

  if (rows.length === 0) return null;
  const { session, user } = rows[0];

  if (session.expiresAt.getTime() < Date.now()) {
    return null;
  }

  return toAuthUser(user);
}

export async function requireAuth(
  req: Request,
  cookieToken?: string | null
): Promise<AuthUser> {
  const token = extractBearerToken(req.headers.get("authorization"), cookieToken);
  const user = await authenticateToken(token);
  if (!user) {
    throw new TwiggyError(
      "UNAUTHORIZED",
      "Authentication required. Provide a valid Bearer token.",
      401
    );
  }
  return user;
}

export async function revokeToken(token: string | null): Promise<void> {
  if (!token) return;
  const db = await getDb();
  await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
}

export async function updateUserProfile(
  userId: string,
  patch: {
    name?: string;
    address?: string;
    city?: string;
    diet?: Diet;
    allergens?: string[];
    defaultBudget?: number;
  }
): Promise<AuthUser> {
  const db = await getDb();
  const [current] = await db
    .select()
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  if (!current) {
    throw new TwiggyError("NOT_FOUND", "User not found.", 404);
  }

  const nextCity = patch.city ? normalizeCity(patch.city) : current.city;
  const coords =
    patch.city && nextCity !== current.city
      ? getDefaultCoordsForCity(nextCity)
      : { lat: current.lat, lng: current.lng, defaultAddress: current.address };

  const [updated] = await db
    .update(users)
    .set({
      name: patch.name !== undefined ? patch.name.trim() || current.name : current.name,
      city: nextCity,
      address:
        patch.address !== undefined
          ? patch.address.trim() || coords.defaultAddress
          : patch.city && nextCity !== current.city
            ? coords.defaultAddress
            : current.address,
      lat: coords.lat,
      lng: coords.lng,
      diet: patch.diet !== undefined ? normalizeDiet(patch.diet) : current.diet,
      allergens:
        patch.allergens !== undefined
          ? normalizeAllergens(patch.allergens)
          : current.allergens,
      defaultBudget:
        patch.defaultBudget !== undefined
          ? Math.max(50, Math.round(patch.defaultBudget))
          : current.defaultBudget,
    })
    .where(eq(users.id, userId))
    .returning();

  return toAuthUser(updated);
}
