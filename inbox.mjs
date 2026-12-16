import { mkdir, readdir, lstat, open } from "node:fs/promises";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { Readable } from "node:stream";
import { load, list, upload, root } from "./storage.mjs";

const locks = new Set();
async function directory(path) {
  await mkdir(path, { recursive: true });
  const info = await lstat(path);
  if (!info.isDirectory() || info.isSymbolicLink())
    throw Error("ต้องใช้โฟลเดอร์จริงในเครื่อง");
}
export async function inbox({ project, importFiles = false }) {
  if (
    !/^[a-z0-9-]{1,64}$/.test(project) ||
    !(await load()).data.projects.some((p) => p.id === project)
  )
    throw Error("Unknown project");
  if (locks.has(project)) throw Error("กำลังอ่านโฟลเดอร์ โปรดลองอีกครั้ง");
  locks.add(project);
  try {
    const base = join(root, "flow-inbox"),
      folder = join(base, project);
    await directory(base);
    await directory(folder);
    const entries = (await readdir(folder, { withFileTypes: true })).filter(
      (e) => e.isFile() && /\.(mp4|webm|mov|jpe?g|png|webp)$/i.test(e.name),
    );
    if (importFiles !== true) return { folder, count: entries.length };
    const assets = await list(project),
      results = [];
    for (const { name } of entries) {
      let file;
      try {
        const path = join(folder, name),
          info = await lstat(path);
        if (
          !info.isFile() ||
          info.nlink !== 1 ||
          !info.size ||
          Date.now() - info.mtimeMs < 2000
        )
          throw Error("รอให้ดาวน์โหลดเสร็จแล้วลองอีกครั้ง");
        if (info.size > 2147483648) throw Error("เกิน 2 GiB");
        file = await open(path, "r");
        const stable = async () => {
          const now = await file.stat();
          if (
            now.ino !== info.ino ||
            now.dev !== info.dev ||
            now.size !== info.size ||
            now.mtimeMs !== info.mtimeMs
          )
            throw Error("ไฟล์เปลี่ยนระหว่างอ่าน");
        };
        await stable();
        const hash = createHash("sha256");
        for await (const part of file.createReadStream({ autoClose: false }))
          hash.update(part);
        await stable();
        const sha256 = hash.digest("hex");
        const match = assets.find((a) => a.sha256 === sha256);
        if (match) {
          results.push({ name, state: "duplicate", path: match.path });
          continue;
        }
        const stream = Readable.from(
          (async function* () {
            yield* file.createReadStream({ start: 0, autoClose: false });
            await stable();
          })(),
        );
        stream.headers = { "content-length": info.size };
        const asset = await upload(stream, project, name, sha256);
        assets.push(asset);
        results.push({ name, state: "imported", path: asset.path });
      } catch (e) {
        results.push({ name, state: "error", message: e.code || e.message });
      } finally {
        await file?.close();
      }
    }
    return { folder, results };
  } finally {
    locks.delete(project);
  }
}
