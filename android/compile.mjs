import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { existsSync } from "node:fs";
import { writeFile, copyFile } from "node:fs/promises";
import { build } from "esbuild";
import { createRequire } from "node:module";
import { renderToStaticMarkup } from "react-dom/server";
import { createElement } from "react";
import * as icons from "lucide-react";

// React is used at build time only to export static artwork for the Rust views.
export async function artwork(output) {
  const built = resolve(output, "art.cjs");
  await build({
    stdin: {
      contents:
        'export { MarketArt } from "./components/MarketArt"; export { Brand } from "./components/Brand";',
      resolveDir: process.cwd(),
    },
    bundle: true,
    platform: "node",
    format: "cjs",
    outfile: built,
    external: ["react", "react/*"],
  });
  const { MarketArt, Brand } = createRequire(import.meta.url)(built);
  const mascot = renderToStaticMarkup(createElement(MarketArt));
  await writeFile(resolve(output, "mascot.html"), mascot);
  const brand = renderToStaticMarkup(createElement(Brand)).match(
    /<svg[^>]*>([\s\S]+?)<\/svg>/,
  )[1];
  const names = {
    heart: "Heart",
    bag: "ShoppingBag",
    pin: "MapPin",
    clock: "Clock3",
    sort: "ArrowUpDown",
    user: "UserRound",
    leaf: "Leaf",
    back: "ArrowLeft",
    search: "Search",
    filter: "SlidersHorizontal",
    next: "ChevronRight",
    down: "ChevronDown",
    arrow: "ArrowRight",
    compass: "Compass",
    receipt: "ReceiptText",
    check: "CircleCheck",
    x: "X",
  };
  let symbols =
    '<symbol id="i-logo" viewBox="0 0 44 46" stroke="none">' +
    brand +
    "</symbol>";
  for (const [key, name] of Object.entries(names)) {
    const content = renderToStaticMarkup(createElement(icons[name])).match(
      /<svg[^>]*>([\s\S]+?)<\/svg>/,
    )[1];
    symbols +=
      '<symbol id="i-' + key + '" viewBox="0 0 24 24">' + content + "</symbol>";
  }
  return (
    '<svg aria-hidden="true" width="0" height="0" style="position:absolute">' +
    symbols +
    "</svg>"
  );
}

export async function compile(output, stores, bags) {
  const rows = bags.map((b) => {
    const s = stores.find((s) => s.id === b.store_id);
    if (
      !s?.is_active ||
      !/^\/images\/[1-4]\.jpg$/.test(s.image_url) ||
      !/^[a-f0-9-]{36}$/.test(b.id)
    )
      throw Error("Invalid sample store");
    const fields = {
      id: b.id,
      store: s.name,
      category: s.category,
      zone: s.zone,
      address: s.address,
      image: s.image_url,
      title: b.title,
      description: b.description,
      allergens: b.allergens,
      storage: b.storage_instructions,
      start: b.pickup_start_time.slice(0, 5),
      end: b.pickup_end_time.slice(0, 5),
      price: b.discount_price,
      original: b.original_price,
      stock: b.quantity_available,
    };
    const parts = Object.entries(fields).map(([k, v]) => {
      if (Number.isSafeInteger(v) && v >= 0 && v < 100000) return k + ":" + v;
      if (typeof v !== "string") throw Error("Invalid sample value");
      // Only these trusted, escaped strings enter HTML templates.
      const safe = v
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;");
      return k + ":" + JSON.stringify(safe);
    });
    return "Bag{" + parts.join(",") + "}";
  });
  const file = resolve(output, "catalog.rs");
  await writeFile(file, "pub static BAGS: &[Bag]=&[" + rows.join(",") + "];");
  const local = resolve(".demo/cargo/bin/cargo.exe");
  const env = {
    ...process.env,
    IMDEE_CATALOG: file,
    IMDEE_MASCOT: resolve(output, "mascot.html"),
    CARGO_TARGET_DIR: resolve(output, "target"),
  };
  if (existsSync(local)) {
    env.CARGO_HOME = resolve(".demo/cargo");
    env.RUSTUP_HOME = resolve(".demo/rustup");
    env.RUSTC = resolve(".demo/cargo/bin/rustc.exe");
  }
  const run = spawnSync(
    existsSync(local) ? local : "cargo",
    [
      "build",
      "--offline",
      "--manifest-path",
      "android/rust/Cargo.toml",
      "--release",
      "--target",
      "wasm32-unknown-unknown",
    ],
    { env, stdio: "inherit", windowsHide: true },
  );
  if (run.error) throw run.error;
  if (run.status !== 0) throw Error("Rust build failed");
  await copyFile(
    resolve(output, "target/wasm32-unknown-unknown/release/imdee.wasm"),
    resolve(output, "assets/imdee.wasm"),
  );
}
