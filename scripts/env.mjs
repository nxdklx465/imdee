import nextEnv from "@next/env";
import { productionIssues } from "../lib/environment.mjs";
nextEnv.loadEnvConfig(process.cwd(), false, { info() {}, error() {} });
const errors = productionIssues();
if (errors.length) {
  console.error("ตั้งค่าก่อนเปิดระบบจริง: " + errors.join(", "));
  process.exitCode = 1;
} else console.log("Production configuration format OK");
