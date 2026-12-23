// Serve a single verified APK to a phone on the same private IPv4 subnet.
import { createServer } from "node:http";
import { createHash, randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import { networkInterfaces } from "node:os";
import QRCode from "qrcode";

const apk = new URL("../artifacts/imdee-preview.apk", import.meta.url);
const data = await readFile(apk);
const expected = (await readFile(new URL(apk.href + ".sha256"), "utf8")).split(
  /\s+/,
)[0];
if (createHash("sha256").update(data).digest("hex") !== expected)
  throw Error("APK checksum mismatch");
const interfaces = Object.values(networkInterfaces())
  .flat()
  .filter(
    (item) =>
      !item.internal &&
      item.family === "IPv4" &&
      /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(item.address),
  );
const nic = process.argv[2]
  ? interfaces.find((n) => n.address === process.argv[2])
  : interfaces.length === 1
    ? interfaces[0]
    : null;
if (!nic)
  throw Error(
    "Specify a private adapter IP with node scripts/share-apk.mjs <IP>",
  );
const subnet = (ip) =>
  ip
    .split(".")
    .map((part, i) => Number(part) & Number(nic.netmask.split(".")[i]))
    .join(".");
const path = "/" + randomBytes(16).toString("hex") + "/imdee-preview.apk";
const server = createServer((req, res) => {
  if (
    subnet(req.socket.remoteAddress) !== subnet(nic.address) ||
    req.url !== path ||
    !["GET", "HEAD"].includes(req.method) ||
    req.headers.host !== nic.address + ":" + server.address().port
  ) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, {
    "Content-Type": "application/vnd.android.package-archive",
    "Content-Disposition": 'attachment; filename="imdee-preview.apk"',
    "Content-Length": data.length,
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    Connection: "close",
  });
  res.end(req.method === "GET" ? data : undefined);
});
server.listen(0, nic.address, async () => {
  const url = "http://" + nic.address + ":" + server.address().port + path;
  const end = Date.now() + 30 * 60 * 1000;
  setTimeout(() => server.close(), end - Date.now());
  try {
    const result = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!result.ok || !data.equals(Buffer.from(await result.arrayBuffer())))
      throw Error("Download mismatch");
    if ((await fetch(new URL("/", url))).status !== 404)
      throw Error("Unexpected root response");
    await QRCode.toFile("artifacts/imdee-phone.png", url, {
      margin: 4,
      scale: 9,
      errorCorrectionLevel: "M",
    });
    console.log("Verified", data.length, "bytes", url);
    console.log(
      "Expires",
      new Date(end).toLocaleString("en-GB", { timeZone: "Asia/Bangkok" }),
      "Bangkok",
    );
  } catch (err) {
    server.close();
    throw err;
  }
});
