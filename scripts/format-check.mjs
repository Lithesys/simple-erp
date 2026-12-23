import { execFileSync, spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const supported = /\.(?:[cm]?[jt]sx?|css|json|md|ya?ml)$/i;

function git(args) {
  return execFileSync("git", args, {
    cwd: root,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  }).trim();
}

let changedFiles;
if (git(["status", "--porcelain", "--untracked-files=all"])) {
  const tracked = git(["diff", "--name-only", "HEAD"]).split(/\r?\n/);
  const untracked = git(["ls-files", "--others", "--exclude-standard"]).split(
    /\r?\n/,
  );
  changedFiles = [...tracked, ...untracked];
} else {
  changedFiles = git([
    "diff-tree",
    "--no-commit-id",
    "--name-only",
    "-r",
    "HEAD",
  ]).split(/\r?\n/);
}

const files = [...new Set(changedFiles)]
  .filter((file) => file && supported.test(file))
  .sort();
if (files.length === 0) {
  process.stdout.write("No changed files supported by Prettier.\n");
  process.exit(0);
}

const prettier = path.join(
  root,
  "node_modules",
  "prettier",
  "bin",
  "prettier.cjs",
);
const result = spawnSync(process.execPath, [prettier, "--check", ...files], {
  cwd: root,
  stdio: "inherit",
});
process.exit(result.status ?? 1);
