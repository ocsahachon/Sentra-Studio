import {
  mkdir,
  readFile,
  writeFile,
  rename,
  copyFile,
  stat,
  rm,
} from "node:fs/promises";
import { createWriteStream, createReadStream } from "node:fs";
import { pipeline } from "node:stream/promises";
import { randomUUID, createHash } from "node:crypto";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import "./dist/story.js";
const story = globalThis.SentraStory;
export const root = resolve(
  process.env.DATA_DIR || fileURLToPath(new URL("./data", import.meta.url)),
);
const db = join(root, "studio.json");
const media = join(root, "media");
await mkdir(media, { recursive: true });
try {
  await copyFile(new URL("seed.json", import.meta.url), db, 1);
} catch (e) {
  if (e.code !== "EEXIST") throw e;
}
const hash = (s) => createHash("sha256").update(s).digest("hex");
function assert(condition, error, status = 400) {
  if (!condition) throw Object.assign(Error(error), { status });
}
const idOk = (id) => typeof id === "string" && /^[a-z0-9-]{1,64}$/.test(id);
const types = {
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  mp3: "audio/mpeg",
  wav: "audio/wav",
};
function validate(data) {
  assert(
    data?.schemaVersion === 1 &&
      Array.isArray(data.projects) &&
      Number.isInteger(data.index) &&
      data.projects[data.index],
    "Invalid workspace",
  );
  assert(
    [data.budget, data.spent].every((n) => Number.isFinite(n) && n >= 0),
    "Invalid credits",
  );
  const ids = new Set();
  for (const p of data.projects) {
    assert(
      idOk(p.id) &&
        !ids.has(p.id) &&
        typeof p.title === "string" &&
        Array.isArray(p.shots) &&
        p.shots.length,
      "Invalid project",
    );
    ids.add(p.id);
    if (p.targetDuration != null)
      assert(story.validTime(p.targetDuration, 0.001, 120000), "Invalid target duration");
    if (p.narration)
      assert(validPath(p.narration) && /\/audio\/[a-f0-9-]{36}\.(wav|mp3)$/.test(p.narration), "Invalid narration");
    if (p.editions != null) {
      assert(typeof p.editions === "object" && !Array.isArray(p.editions), "Invalid language editions");
      const editions = Object.entries(p.editions);
      assert(editions.every(([language, id]) => Object.hasOwn(story.outputLanguages, language) && idOk(id)) &&
        new Set(editions.map(([, id]) => id)).size === editions.length, "Invalid language editions");
    }
    for (const s of p.shots) {
      assert(
        s && [s.line, s.name, s.prompt].every((x) => typeof x === "string"),
        "Invalid shot",
      );
      const issue = story.timingIssue(s);
      assert(!issue, issue);
      if (s.asset) assert(validPath(s.asset), "Invalid asset");
    }
  }
  return data;
}
export async function load() {
  const raw = await readFile(db, "utf8");
  return { revision: hash(raw), data: validate(JSON.parse(raw)) };
}
let queue = Promise.resolve();
export function save({ revision, data }) {
  const work = queue.then(async () => {
    const current = await load();
    assert(
      revision === current.revision,
      "ไฟล์เปลี่ยนจากหน้าต่างอื่น ให้ส่งออก JSON แล้วโหลดหน้าใหม่",
      409,
    );
    const raw = JSON.stringify(validate(data), null, 2) + "\n";
    const tmp = db + "." + randomUUID() + ".tmp";
    await copyFile(db, db + ".bak");
    await writeFile(tmp, raw, { flag: "wx", flush: true });
    await rename(tmp, db);
    return { revision: hash(raw) };
  });
  queue = work.catch(() => {});
  return work;
}
function validPath(path) {
  return (
    typeof path === "string" &&
    /^[a-z0-9-]{1,64}\/(video|image|audio)\/[a-f0-9-]{36}\.[a-z0-9]+$/.test(
      path,
    ) &&
    Object.hasOwn(types, path.split(".").pop())
  );
}
export function mediaFile(path, kind) {
  assert(validPath(path) && path.split("/")[1] === kind, "ไฟล์สื่อไม่ถูกชนิด");
  return join(media, path);
}
export async function upload(req, project, filename, expectedHash) {
  assert(
    idOk(project) && (await load()).data.projects.some((x) => x.id === project),
    "Unknown project",
  );
  const ext = filename.split(".").pop().toLowerCase();
  assert(Object.hasOwn(types, ext), "ไฟล์ไม่รองรับ");
  const kind = types[ext].split("/")[0],
    dir = join(media, project, kind);
  await mkdir(dir, { recursive: true });
  const name = randomUUID() + "." + ext,
    path = join(dir, name),
    part = path + ".part";
  const size = Number(req.headers["content-length"]);
  assert(size > 0 && size <= 2147483648, "ขนาดไฟล์ต้องไม่เกิน 2 GiB");
  try {
    const digest = createHash("sha256");
    await pipeline(
      req,
      async function* (source) {
        for await (const chunk of source) {
          digest.update(chunk);
          yield chunk;
        }
      },
      createWriteStream(part, { flags: "wx" }),
    );
    assert((await stat(part)).size === size, "Incomplete file");
    const sha256 = digest.digest("hex");
    assert(!expectedHash || sha256 === expectedHash, "ไฟล์เปลี่ยนระหว่างคัดลอก");
    const asset = {
      sha256,
      source: expectedHash ? "Google Flow inbox" : "upload",
      path: [project, kind, name].join("/"),
      name: filename.slice(0, 240),
      size,
      created: new Date().toISOString(),
    };
    await rename(part, path);
    try {
      await writeFile(part + ".json", JSON.stringify(asset, null, 2), {
        flag: "wx",
      });
      await rename(part + ".json", path + ".json");
    } catch (e) {
      await rm(path, { force: true });
      throw e;
    }
    return asset;
  } finally {
    await rm(part + ".json", { force: true });
    await rm(part, { force: true });
  }
}
export async function list(project) {
  assert(idOk(project), "Invalid ID");
  const { readdir } = await import("node:fs/promises");
  const items = [];
  for (const kind of ["video", "audio", "image"]) {
    const dir = join(media, project, kind);
    let files;
    try {
      files = await readdir(dir);
    } catch (e) {
      if (e.code === "ENOENT") continue;
      throw e;
    }
    for (const f of files)
      if (f.endsWith(".json")) {
        const path = [project, kind, f.slice(0, -5)].join("/");
        if (validPath(path))
          items.push({
            ...JSON.parse(await readFile(join(dir, f), "utf8")),
            path,
          });
      }
  }
  return items.sort((a, b) => b.created.localeCompare(a.created));
}
export async function stream(req, res, key) {
  assert(validPath(key), "Unknown media", 404);
  const file = join(media, key),
    { size } = await stat(file);
  let start = 0,
    end = size - 1;
  const range = req.headers.range;
  if (range) {
    const m = /^bytes=(\d+)-(\d*)$/.exec(range);
    assert(m, "Invalid Range", 416);
    start = +m[1];
    if (m[2]) end = Math.min(end, +m[2]);
    assert(start <= end, "Invalid Range", 416);
    res.setHeader("Content-Range", "bytes " + start + "-" + end + "/" + size);
  }
  res.writeHead(range ? 206 : 200, {
    "Content-Type": types[key.split(".").pop()],
    "Content-Length": end - start + 1,
    "Accept-Ranges": "bytes",
  });
  await pipeline(createReadStream(file, { start, end }), res);
}

export async function profiles(provider) {
  try {
    return (
      JSON.parse(await readFile(join(root, "model-profiles.json"), "utf8"))[
        provider
      ] || {}
    );
  } catch (e) {
    if (e.code === "ENOENT") return {};
    throw Error("ตรวจรูปแบบ model-profiles.json");
  }
}
