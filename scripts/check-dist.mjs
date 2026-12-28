import { execFileSync } from "node:child_process";

const status = execFileSync("git", ["status", "--porcelain", "--", "extensions/*/client/dist"], { encoding: "utf8" }).trim();
if (status.length > 0) {
  console.error("Prebuilt dist/ artifacts are out of sync with src/:\n" + status);
  process.exit(1);
}
console.log("[check-dist] OK: committed dist/ artifacts match src/");
