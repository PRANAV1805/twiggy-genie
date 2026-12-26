import { getDb, getDbMode } from "./index";
import { seedCatalog } from "./seed-core";

async function main() {
  const db = await getDb();
  const result = await seedCatalog(db);
  console.log(
    `[seed] mode=${getDbMode()} restaurants=${result.restaurantsCount} dishes=${result.dishesCount}`
  );
  process.exit(0);
}

main().catch((err) => {
  console.error("[seed] failed:", err);
  process.exit(1);
});
