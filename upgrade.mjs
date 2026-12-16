import { createHash } from "node:crypto";
import {
  readFileSync,
  writeFileSync,
  existsSync,
  copyFileSync,
  mkdirSync,
  lstatSync,
  realpathSync,
} from "node:fs";
import { join, dirname } from "node:path";
const original = {
  "server.mjs":
    "9e674822d01219ecab2b987cc2cb88a3d4d4549c5e22dbaaa058169d0b65dc30",
  "storage.mjs":
    "e93a1a4e448d27cb2edf5c17ed6c19f90637c4c1f55708be93054f67e252064c",
  "dist/index.html":
    "b40ce9843a5a5fcd1d3d414e9fc098812ceb1f05bd39b6f49a70ca8f6b8c2c3f",
  "dist/app.js":
    "bed1f1507125ad9c2eb8671c1b2660380f07e32c9d81e59394b3459eb1464261",
  "dist/style.css":
    "63d5d454a2c9cf4b441a3e5faee8476dad1a82c993d3bd303c957195afebae41",
  "package.json":
    "b1b91e03b9548bdbf8cfa4b09a6afc4ff29c88396638f247c1ba0326056d50e6",
  "package-lock.json":
    "61bc77a670e830144d8d7a12d772f5f12bc2c61a7a8413ecaf70cbfbf966796b",
  "inbox.mjs": null,
  "test.mjs":
    "de2901b3ee533f84ab9e07cce5c611a8b25f27a225560c72367bba17b9bc28d4",
  "README.md":
    "dbf8645b4338e7f0948cf9cce9f982cef732ab4ff6c442b71a07fabca4f1ba0b",
  "UPDATE.md": null,
};
if (!process.argv[2])
  throw Error("Usage: node upgrade.mjs <existing Sentra-Studio folder>");
const target = realpathSync(process.argv[2]);
const hash = (path) =>
  createHash("sha256").update(readFileSync(path)).digest("hex");
if (
  JSON.parse(readFileSync(join(target, "package.json"))).name !==
    "sentra-studio" ||
  lstatSync(join(target, "dist")).isSymbolicLink()
)
  throw Error("Check project directory");
const changed = [],
  added = [];
for (const [key, old] of Object.entries(original)) {
  const path = join(target, key),
    src = join(import.meta.dirname, key);
  if (!existsSync(path)) {
    if (old) throw Error("Missing original file: " + key);
    added.push(key);
  } else {
    if (!lstatSync(path).isFile()) throw Error("Expected regular file: " + key);
    const current = hash(path);
    if (current === hash(src)) continue;
    if (current !== old)
      throw Error(
        "Local changes detected. No files updated. Merge manually: " + key,
      );
    changed.push(key);
  }
}
if (!changed.length && !added.length) {
  console.log("Already updated");
  process.exit(0);
}
const backup = join(target, "sentra-backup-" + Date.now());
mkdirSync(backup);
for (const key of changed) {
  mkdirSync(dirname(join(backup, key)), { recursive: true });
  copyFileSync(join(target, key), join(backup, key));
}
writeFileSync(join(backup, "ADDED.json"), JSON.stringify(added, null, 2));
console.log("Backup:", backup);
for (const key of [...added, ...changed])
  copyFileSync(join(import.meta.dirname, key), join(target, key));
console.log("Updated Sentra Studio to 0.1.1");
