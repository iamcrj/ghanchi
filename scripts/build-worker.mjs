import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

const files = readdirSync("dist", { recursive: true, withFileTypes: true })
  .filter(file => file.isFile() && file.name !== "sw.js")
  .map(file => "./" + file.parentPath.slice(5) + (file.parentPath === "dist" ? "" : "/") + file.name);
const worker = readFileSync("scripts/worker.js", "utf8");
const hash = createHash("sha256").update(worker);
for (const path of files) hash.update(readFileSync("dist/" + path));
writeFileSync("dist/sw.js", worker.replace('"BUILD_ID"', JSON.stringify(hash.digest("hex").slice(0,16)))
  .replace('["BUILD_FILES"]', JSON.stringify(files)));
