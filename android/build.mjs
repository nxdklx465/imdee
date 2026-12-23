// Build a standalone, non-debuggable sample with the installed Android SDK.
import { join, resolve } from "node:path";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
  copyFileSync,
  unlinkSync,
  readdirSync,
} from "node:fs";
import { spawnSync } from "node:child_process";
import { randomBytes, createHash } from "node:crypto";

const sdk =
  process.env.ANDROID_HOME ||
  process.env.ANDROID_SDK_ROOT ||
  join(process.env.LOCALAPPDATA, "Android", "Sdk");
const javaHome =
  process.env.JAVA_HOME ||
  join(process.env.ProgramFiles, "Android", "Android Studio", "jbr");
const jdk = (name) => join(javaHome, "bin", name + ".exe");
const tool = (name) => join(sdk, "build-tools", "36.1.0", name);
const platform = join(sdk, "platforms", "android-36", "android.jar");
function run(file, args, options = {}) {
  const result = spawnSync(file, args, {
    windowsHide: true,
    stdio: "inherit",
    ...options,
  });
  if (result.error) throw result.error;
  if (result.status !== 0)
    throw Error(file + " failed with status " + result.status);
  return result.stdout;
}
mkdirSync(".demo", { recursive: true });
const out = mkdtempSync(resolve(".demo/apk-"));
const at = (name) => join(out, name);
const classes = at("classes");
mkdirSync(classes);
run(process.execPath, ["android/bundle.mjs", out]);
run(tool("aapt2.exe"), [
  "compile",
  "--dir",
  at("res"),
  "-o",
  at("resources.zip"),
]);
run(tool("aapt2.exe"), [
  "link",
  "-o",
  at("base.apk"),
  "--manifest",
  "android/AndroidManifest.xml",
  "-I",
  platform,
  "-A",
  at("assets"),
  at("resources.zip"),
]);
// javac can restore timestamps on a classpath jar when closing it. Keep the
// installed SDK read-only and give the compiler its own temporary copy.
copyFileSync(platform, at("android.jar"));
run(jdk("javac"), [
  "-encoding",
  "UTF-8",
  "--release",
  "11",
  "-classpath",
  at("android.jar"),
  "-d",
  classes,
  "android/MainActivity.java",
]);
unlinkSync(at("android.jar"));
const inputs = readdirSync(classes, { recursive: true })
  .filter((f) => f.endsWith(".class"))
  .map((f) => join(classes, f));
run(jdk("java"), [
  "-cp",
  tool("lib/d8.jar"),
  "com.android.tools.r8.D8",
  "--release",
  "--min-api",
  "26",
  "--lib",
  platform,
  "--output",
  out,
  ...inputs,
]);
run(tool("aapt.exe"), ["add", "base.apk", "classes.dex"], { cwd: out });
run(tool("zipalign.exe"), ["-f", "-p", "4", at("base.apk"), at("aligned.apk")]);

// Local preview identity only. Never use this key to sign a store release.
const key = resolve(".demo/imdee-preview.p12");
const secret = resolve(".demo/imdee-preview.pass");
if (!existsSync(key)) {
  if (!existsSync(secret))
    writeFileSync(secret, randomBytes(32).toString("hex"), {
      mode: 0o600,
      flag: "wx",
    });
  run(jdk("keytool"), [
    "-genkeypair",
    "-keystore",
    key,
    "-storetype",
    "PKCS12",
    "-storepass:file",
    secret,
    "-alias",
    "preview",
    "-keyalg",
    "RSA",
    "-keysize",
    "3072",
    "-validity",
    "3650",
    "-dname",
    "CN=Imdee Local Preview",
  ]);
}
const signer = (args) =>
  run(jdk("java"), ["-jar", tool("lib/apksigner.jar"), ...args]);
const signed = at("imdee-preview.apk");
signer([
  "sign",
  "--ks",
  key,
  "--ks-pass",
  "file:" + secret,
  "--ks-key-alias",
  "preview",
  "--v4-signing-enabled",
  "false",
  "--out",
  signed,
  at("aligned.apk"),
]);
signer(["verify", "--verbose", signed]);
run(tool("zipalign.exe"), ["-c", "4", signed]);
const permissions = run(tool("aapt.exe"), ["dump", "permissions", signed], {
  stdio: "pipe",
  encoding: "utf8",
});
if (permissions.includes("uses-permission"))
  throw Error("Unexpected Android permissions");
const final = resolve("artifacts/imdee-preview.apk");
mkdirSync("artifacts", { recursive: true });
copyFileSync(signed, final);
const hash = createHash("sha256").update(readFileSync(final)).digest("hex");
writeFileSync(final + ".sha256", hash + "  imdee-preview.apk\n");
console.log("Verified without Android permissions:", final);
