import { spawn } from "node:child_process";
import { createReadStream } from "node:fs";
import { mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import * as storage from "./storage.mjs";

const fps = 30;
const jobs = new Set();

function ffmpeg(args, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.env.SENTRA_FFMPEG || "ffmpeg",
      ["-hide_banner", "-loglevel", "error", "-nostdin", "-y", ...args],
      { cwd, windowsHide: true, stdio: ["ignore", "ignore", "pipe"] });
    let message = "";
    child.stderr.on("data", (chunk) => { message = (message + chunk).slice(-1800); });
    child.on("error", (err) => reject(Error(err.code === "ENOENT"
      ? "ไม่พบ FFmpeg กำหนด SENTRA_FFMPEG ใน .env แล้วเปิด Sentra ใหม่" : err.message)));
    child.on("close", (code) => code === 0 ? resolve() :
      reject(Error("FFmpeg ส่งออกไม่สำเร็จ" + (message ? " · " + message.trim() : ""))));
  });
}

export async function exportVideo({ project: id, filename }) {
  if (filename != null && (typeof filename !== "string" || !/^[a-zA-Z0-9_-]{1,80}\.mp4$/.test(filename)))
    throw Error("ชื่อ MP4 ใช้ a–z, ตัวเลข, ขีดกลาง หรือขีดล่าง");
  const { data } = await storage.load();
  const project = data.projects.find((entry) => entry.id === id);
  if (!project) throw Error("ไม่พบโปรเจกต์");
  if (jobs.has(id)) throw Error("กำลังส่งออกโปรเจกต์นี้");
  if (jobs.size >= 2) throw Error("กำลังส่งออกสองโปรเจกต์ โปรดลองหลังงานเสร็จ");
  if (project.shots.some((shot) => !shot.asset))
    throw Error("ผูกภาพหรือวิดีโอให้ครบทุกฉากก่อนส่งออก");
  const clips = project.shots.map((shot) => {
    const kind = shot.asset.split("/")[1];
    if (!["video", "image"].includes(kind)) throw Error("สื่อต้องเป็นภาพหรือวิดีโอ");
    return { file: storage.mediaFile(shot.asset, kind), kind };
  });
  const narration = project.narration ? storage.mediaFile(project.narration, "audio") : null;
  jobs.add(id);
  let work;
  try {
    work = await mkdtemp(join(tmpdir(), "sentra-export-"));
    let millis = 0;
    let frames = 0;
    const list = [];
    for (const [index, shot] of project.shots.entries()) {
      millis += Math.round(shot.duration * 1000);
      const next = Math.round(millis * fps / 1000);
      const count = next - frames;
      frames = next;
      if (!count) throw Error("ฉาก " + (index + 1) + " สั้นกว่าหนึ่งเฟรมที่ 30 fps");
      const { file, kind } = clips[index];
      const input = kind === "image" ? ["-loop", "1", "-framerate", String(fps)] :
        (shot.mediaStart ? ["-ss", String(shot.mediaStart)] : []);
      const frame = "fps=30,scale=720:1280:force_original_aspect_ratio=decrease," +
        "pad=720:1280:(ow-iw)/2:(oh-ih)/2:color=0x102126,setsar=1";
      const hold = kind === "video" ? ",tpad=stop_mode=clone:stop=" + count : "";
      const name = "shot-" + index + ".mp4";
      await ffmpeg([...input, "-i", file, "-map", "0:v:0", "-vf", frame + hold,
        "-frames:v", String(count), "-an", "-c:v", "libx264", "-preset", "fast", "-crf", "19",
        "-pix_fmt", "yuv420p", name], work);
      list.push("file '" + name + "'");
    }
    await writeFile(join(work, "shots.txt"), list.join("\n") + "\n");
    const seconds = frames / fps;
    const sound = narration ? ["-i", narration, "-map", "1:a:0", "-af",
      "aresample=48000,apad,atrim=duration=" + Math.max(0.001, seconds - 0.022),
      "-c:a", "aac", "-b:a", "144k"] : ["-an"];
    // Inputs must precede output mapping options.
    const audioInput = narration ? sound.slice(0,2) : [];
    const audioOutput = narration ? sound.slice(2) : sound;
    await ffmpeg(["-f", "concat", "-safe", "1", "-i", "shots.txt", ...audioInput,
      "-map", "0:v:0", "-c:v", "copy", ...audioOutput, "-t", String(seconds),
      "-movflags", "+faststart", "result.mp4"], work);
    const output = join(work, "result.mp4");
    const source = createReadStream(output);
    source.headers = { "content-length": (await stat(output)).size };
    const asset = await storage.upload(source, project.id, filename || ("sentra-" + project.id.slice(0,8) + ".mp4"));
    return { asset, duration: seconds };
  } finally {
    jobs.delete(id);
    if (work) await rm(work, { recursive: true, force: true });
  }
}
