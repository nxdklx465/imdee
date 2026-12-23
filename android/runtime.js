// WebView bindings only. Rust owns the screens, filters, stock and order state.
import { attachMascot, attachSheet } from "../lib/gestures";
import { flyToFavorites } from "../lib/motion";

const app = document.querySelector("#app");
const sheet = document.querySelector("dialog");
const launch = document.querySelector("#launch");
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const libraryKey = "imdee:v1:local-guest";
const ordersKey = "imdee:sample-orders:v2";
const encode = new TextEncoder(),
  decode = new TextDecoder();
let wasm, stopArt, stopSheet, timer;

function call(action, value = "") {
  const bytes = encode.encode(action + ":" + value);
  if (bytes.length > 4096) return "";
  const ptr = wasm.input();
  new Uint8Array(wasm.memory.buffer, ptr, bytes.length).set(bytes);
  const length = wasm.dispatch(bytes.length);
  const result = wasm.output();
  return decode.decode(new Uint8Array(wasm.memory.buffer, result, length));
}
function hint(text) {
  const toast = document.querySelector("#toast");
  toast.textContent = text;
  toast.classList.add("show");
  clearTimeout(timer);
  timer = setTimeout(() => toast.classList.remove("show"), 2100);
}
function persist() {
  try {
    localStorage.setItem(libraryKey, call("library"));
    localStorage.setItem(ordersKey, call("snapshot"));
  } catch {
    hint("บันทึกในเครื่องไม่ได้");
  }
}
function mount() {
  stopArt?.();
  app.innerHTML = call("page");
  const mascot = app.querySelector(".market-art");
  stopArt = mascot ? attachMascot(mascot) : null;
}
function route() {
  if (sheet.open) sheet.close();
  call("route", location.hash.slice(1) || "/");
  mount();
  window.scrollTo(0, 0);
  persist();
}
function openSheet(markup) {
  if (!markup) return;
  stopSheet?.();
  sheet.innerHTML = markup;
  sheet.scrollTop = 0;
  stopSheet = attachSheet(sheet.querySelector(".sheet-handle"));
  if (!sheet.open) sheet.showModal();
}
sheet.addEventListener("close", () => {
  if (sheet.open) return;
  stopSheet?.();
  stopSheet = null;
  call("close");
});
function update(action, value, el) {
  if (action === "home") {
    location.hash = "/";
    return;
  }
  if (action === "help" || action === "ask-reset") {
    openSheet(call("modal", action));
    return;
  }
  if (action === "ask-cancel") {
    openSheet(call(action, value));
    return;
  }
  if (action === "close") {
    sheet.close();
    return;
  }
  const result = call(action, value);
  if (result === "filters" || result === "review") {
    openSheet(call("modal", result));
    return;
  }
  if (result === "none") {
    if (el?.classList.contains("pill"))
      for (const b of el.parentElement.children)
        b.setAttribute("aria-pressed", String(b === el));
    return;
  }
  if (result === "quantity") {
    document.querySelector("#quantity").innerHTML = call("quantity");
    return;
  }
  if (result === "results") {
    if (action === "zone")
      for (const b of el.parentElement.children)
        b.setAttribute("aria-pressed", String(b === el));
    if (action === "query") app.querySelector(".hero").hidden = Boolean(value);
    document.querySelector("#results").innerHTML = call("results");
    return;
  }
  persist();
  if (result === "heart") {
    const saved = el.getAttribute("aria-pressed") !== "true";
    el.setAttribute("aria-pressed", String(saved));
    el.setAttribute(
      "aria-label",
      (saved ? "เลิกบันทึก " : "บันทึก ") +
        el.getAttribute("aria-label").replace(/^(เลิกบันทึก|บันทึกแล้ว|บันทึก) /, ""),
    );
    if (saved) flyToFavorites(el);
    hint(saved ? "เพิ่มในที่บันทึกแล้ว" : "นำออกจากที่บันทึกแล้ว");
    return;
  }
  if (sheet.open) sheet.close();
  if (result === "booked") {
    location.replace("#/orders");
    hint("จองทดลองสำเร็จ");
    return;
  }
  if (result === "reset") {
    location.replace("#/");
    hint("เริ่มทดลองใหม่แล้ว");
    return;
  }
  if (result === "collected") hint("รับถุงทดลองแล้ว ดูยอดประหยัดได้ในบัญชี");
  if (result === "cancelled") hint("ยกเลิกและคืนถุงแล้ว");
  mount();
}

async function boot() {
  const intro = launch.querySelector(".intro");
  const entrance = Promise.all(
    intro.getAnimations().map((a) => a.finished.catch(() => {})),
  );
  const response = await fetch("/imdee.wasm");
  if (!response.ok) throw Error("No local module");
  const { instance } = await WebAssembly.instantiate(
    await response.arrayBuffer(),
    {},
  );
  wasm = instance.exports;
  call(
    "date",
    new Intl.DateTimeFormat("th-TH", {
      timeZone: "Asia/Bangkok",
      dateStyle: "medium",
    }).format(new Date()),
  );
  try {
    const prior = JSON.parse(localStorage.getItem(libraryKey) || "{}");
    for (const key of ["saved", "recent"])
      if (Array.isArray(prior[key])) call(key, prior[key].join(","));
    call("restore", localStorage.getItem(ordersKey) || "");
  } catch {
    hint("เปิดข้อมูลทดลองเดิมไม่ได้");
  }
  route();
  window.addEventListener("hashchange", route);
  document.addEventListener("click", (event) => {
    const el = event.target.closest("[data-act]");
    if (el && !el.disabled) update(el.dataset.act, el.dataset.id || "", el);
  });
  app.addEventListener("input", (e) => {
    if (e.target.type === "search") update("query", e.target.value);
  });
  app.addEventListener("change", (e) => {
    if (e.target.tagName === "SELECT") update("sort", e.target.value);
  });
  await Promise.all([
    entrance,
    document.fonts.ready,
    ...Array.from(app.querySelectorAll(".photo img"))
      .slice(0, 2)
      .map((img) => img.decode().catch(() => {})),
  ]);
  if (!reduced.matches)
    await launch.animate(
      [{ opacity: 1 }, { opacity: 0, transform: "scale(1.045)" }],
      { duration: 245, easing: "ease-out", fill: "forwards" },
    ).finished;
  launch.remove();
  app.removeAttribute("inert");
}
document.querySelector("#retry").onclick = () => location.reload();
boot().catch(() => {
  document.querySelector(".loader").hidden = true;
  document.querySelector("#boot-text").textContent =
    "เปิดแอปไม่ได้ โปรดอัปเดต Android System WebView";
  document.querySelector("#retry").hidden = false;
});
