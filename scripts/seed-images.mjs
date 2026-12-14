// Local only: puts the stock photos and supplier logos in supabase/seed-images/ on the seed listings and stores.
// Run after `supabase db reset` (with the local Supabase running): `npm run seed:images`.
// Files go to local Storage through the API (service key from .env.local); rows are written with psql in the
// local database container, because the service role has no table grants here.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";

const root = process.cwd();
const env = Object.fromEntries(
  readFileSync(join(root, ".env.local"), "utf8")
    .split(/\r?\n/)
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1).replace(/^"|"$/g, "")]),
);
const url = env.NEXT_PUBLIC_SUPABASE_URL;
const key = env.SUPABASE_SECRET_KEY;
const host = new URL(url).hostname;
if (host !== "127.0.0.1" && host !== "localhost") throw new Error(`Refusing to run against ${host}: local database only`);
if (!key) throw new Error("SUPABASE_SECRET_KEY is missing from .env.local");

const DB = "supabase_db_TULAY";
const psql = (sql) => execFileSync("docker", ["exec", "-i", DB, "psql", "-U", "postgres", "-v", "ON_ERROR_STOP=1", "-tA"], { input: sql }).toString().trim();
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;

const storage = createClient(url, key, { auth: { persistSession: false } }).storage;
const manifest = JSON.parse(readFileSync(join(root, "supabase", "seed-images", "manifest.json"), "utf8"));

async function upload(bucket, path, file, type) {
  const { error } = await storage.from(bucket).upload(path, readFileSync(file), { contentType: type, upsert: true });
  if (error) throw new Error(`${bucket}/${path}: ${error.message}`);
}

// Products: one photo each, as the first image.
const products = new Map(
  psql("select title || '|' || id || '|' || supplier_id from public.products")
    .split("\n")
    .filter(Boolean)
    .map((l) => {
      const [title, id, supplierId] = l.split("|");
      return [title, { id, supplierId }];
    }),
);
let photos = 0;
for (const p of manifest.products) {
  const row = products.get(p.title);
  if (!row) {
    console.warn(`skip: no listing titled "${p.title}"`);
    continue;
  }
  const path = `${row.supplierId}/${row.id}/${p.file.replace(/^.*\//, "")}`;
  await upload("product-media", path, join(root, "supabase", "seed-images", "products", p.file), "image/jpeg");
  psql(`delete from public.product_media where product_id = ${q(row.id)} and storage_path <> ${q(path)} and sort_order = 0;
insert into public.product_media (product_id, storage_path, sort_order) values (${q(row.id)}, ${q(path)}, 0)
on conflict (storage_path) do nothing;`);
  photos++;
}

// Supplier logos.
const suppliers = new Map(
  psql("select business_name || '|' || id from public.suppliers")
    .split("\n")
    .filter(Boolean)
    .map((l) => l.split("|")),
);
let logos = 0;
for (const s of manifest.logos) {
  const id = suppliers.get(s.supplier);
  if (!id) {
    console.warn(`skip: no supplier named "${s.supplier}"`);
    continue;
  }
  const path = `${id}/logo.png`;
  await upload("supplier-logos", path, join(root, "supabase", "seed-images", "logos", s.file), "image/png");
  psql(`update public.suppliers set logo_path = ${q(path)} where id = ${q(id)};`);
  logos++;
}
console.log(`Added ${photos} product photos and ${logos} supplier logos. Restart the dev server (or wait for the catalog cache) to see them.`);
