import { artwork, compile } from "./compile.mjs";
import { build } from "esbuild";
import { PGlite } from "@electric-sql/pglite";
import { mkdir, readFile, writeFile, copyFile } from "node:fs/promises";
import { resolve } from "node:path";
import postcss from "postcss";
import tailwindcss from "tailwindcss";
import autoprefixer from "autoprefixer";
import sharp from "sharp";

const output = resolve(process.argv[2]);
const assets = resolve(output, "assets");
await mkdir(resolve(assets, "images"), { recursive: true });
const db = new PGlite();
await db.exec(
  "create role anon;create role authenticated;create role service_role bypassrls;",
);
for (const file of ["schema", "seed"])
  await db.exec(await readFile("supabase/" + file + ".sql", "utf8"));
const stores = (
  await db.query(
    "select id, name, category, zone, address, image_url, is_active from public.stores order by id",
  )
).rows;
const bags = (
  await db.query(
    "select id, store_id, title, description, original_price::float8, discount_price::float8, quantity_available, pickup_start_time, pickup_end_time, allergens, storage_instructions from public.surprise_bags order by id",
  )
).rows;
await db.close();
if (stores.length !== 4 || bags.length !== 4)
  throw Error("Unexpected sample data");

const symbols = await artwork(output);
await compile(output, stores, bags);
await build({
  entryPoints: ["android/runtime.js"],
  outfile: resolve(assets, "app.js"),
  platform: "browser",
  bundle: true,
  minify: true,
  target: "chrome96",
  legalComments: "eof",
});
let fonts = "";
for (const weight of [400, 600, 700]) {
  const name = "noto-sans-thai-thai-" + weight + "-normal.woff2";
  await copyFile(
    "node_modules/@fontsource/noto-sans-thai/files/" + name,
    resolve(assets, name),
  );
  fonts +=
    "@font-face{font-family:'Noto Sans Thai';font-weight:" +
    weight +
    ";src:url('/" +
    name +
    "') format('woff2')}\n";
}
const style = await postcss([
  tailwindcss({
    content: [
      "./android/rust/src/*.rs",
      "./android/index.html",
      "./components/MarketArt.tsx",
      "./android/runtime.js",
    ],
  }),
  autoprefixer(),
]).process(
  (await readFile("app/globals.css", "utf8")) +
    "\n" +
    (await readFile("android/ui.css", "utf8")),
  { from: "app/globals.css" },
);
await writeFile(resolve(assets, "app.css"), fonts + style.css);
const notices = [];
for (const [pkg, file] of [
  ["lucide-react", "LICENSE"],
  ["@fontsource/noto-sans-thai", "LICENSE"],
  ["tailwindcss", "LICENSE"],
]) {
  notices.push(
    pkg + "\n" + (await readFile("node_modules/" + pkg + "/" + file, "utf8")),
  );
}
await writeFile(resolve(assets, "notices.txt"), notices.join("\n\n"));
for (const name of [
  "bag.svg",
  "images/1.jpg",
  "images/2.jpg",
  "images/3.jpg",
  "images/4.jpg",
])
  await copyFile("public/" + name, resolve(assets, name));

await writeFile(
  resolve(assets, "index.html"),
  (await readFile("android/index.html", "utf8")).replace(
    "<!-- symbols -->",
    () => symbols,
  ),
);
await mkdir(resolve(output, "res/values"), { recursive: true });
await copyFile("android/styles.xml", resolve(output, "res/values/styles.xml"));
await mkdir(resolve(output, "res/drawable-nodpi"), { recursive: true });
await sharp("public/icons/maskable-512.png")
  .resize(192, 192)
  .png()
  .toFile(resolve(output, "res/drawable-nodpi/icon.png"));
console.log("Bundled customer preview with four sample stores");
