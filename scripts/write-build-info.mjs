import { execSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outPath = join(root, "src", "buildInfo.json");

function resolveShortCommitId() {
  if (process.env.BUILD_COMMIT?.trim()) {
    return process.env.BUILD_COMMIT.trim().slice(0, 12);
  }
  if (process.env.GITHUB_SHA?.trim()) {
    return process.env.GITHUB_SHA.trim().slice(0, 7);
  }
  try {
    return execSync("git rev-parse --short HEAD", {
      cwd: root,
      encoding: "utf8",
    }).trim();
  } catch {
    return "dev";
  }
}

const commit = resolveShortCommitId();
const commitSuffix = commit === "dev" ? "" : `@${commit}`;

const payload = { commit, commitSuffix };

writeFileSync(outPath, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
console.log(
  `[write-build-info] ${outPath} → logseq-bible-ref${commitSuffix || ""}`,
);
