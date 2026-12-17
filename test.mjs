import http from "node:http";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { flowControls, flowPages } from "./flow.mjs";
import { narrationStyle } from "./narration-style.mjs";

const reading = { text: "ทำไมติด? ไฟติดแล้ว", pauses: [{ cue: "ไฟติดแล้ว", duration: 0.32 }],
  delivery: [{ cue: "ไฟติดแล้ว", tone: "reveal", emphasis: "ติด" }] };
const direction = narrationStyle(reading, "Thai");
assert.match(direction, /natural conversational pace/);
assert.match(direction, /"ไฟติดแล้ว", pause for approximately 0\.32 seconds/);
assert.match(direction, /"ติด" one clear spoken stress/);
assert.match(narrationStyle({ ...reading, profile: "handsOn" }, "Thai"), /technician at a workbench/);
assert.throws(() => narrationStyle({ ...reading, delivery: [{ cue: "ไฟติดแล้ว", emphasis: "สว่าง" }] }, "Thai"), /ไม่ตรงกับบทพากย์/);

const flowUrl = "https://flow.google.com/u/3/project/abc/collection/def";
const legacyFlowUrl = "https://labs.google/fx/th/tools/flow/project/abc";
const pages = flowPages({
  content: [{
    text: [
      "## Pages",
      "1: Google Flow (https://flow.google.com/) [selected]",
      "2: CPU Fan (" + flowUrl + ")",
      "3: " + legacyFlowUrl,
      "4: Google Flow (https://flow.google.com.example.com/project/abc)",
    ].join("\n"),
  }],
});
assert.deepEqual(pages.map(({ id, url }) => [id, url]), [[2, flowUrl], [3, legacyFlowUrl]]);
assert.deepEqual(flowControls([
  'uid=1_1 textbox "ข้อความที่แก้ไขได้" value="CPU Fan"',
  'uid=1_2 textbox "คุณต้องการสร้างอะไร" value="disabled motor"',
  'uid=1_3 button "เริ่มสร้าง" disabled',
  'uid=1_4 button "สร้างคอลเล็กชัน"',
  'uid=1_5 button "เริ่มสร้าง"',
  'uid=1_6 button "ดาวน์โหลดสื่อ"',
].join("\n")), {
  fields: [{ uid: "1_2", label: "คุณต้องการสร้างอะไร" }],
  actions: [
    { uid: "1_5", label: "เริ่มสร้าง", download: false },
    { uid: "1_6", label: "ดาวน์โหลดสื่อ", download: true },
  ],
});
console.log("PASS Flow project URLs, prompt composer and enabled controls");

const dir = await mkdtemp(join(tmpdir(), "sentra-"));
const mock = http
  .createServer(async (req, res) => {
    assert.equal(req.headers.authorization, "Bearer test");
    if (req.url === "/v1/models")
      return res.end(
        JSON.stringify({
          data: [
            { id: "test/codex" },
            {
              id: "test/antigravity",
              context_length: 100000,
              supported_parameters: ["response_format"],
            },
          ],
        }),
      );
    assert.equal(req.url, "/v1/chat/completions");
    let data = "";
    for await (let c of req) data += c;
    const b = JSON.parse(data);
    res.end(
      JSON.stringify({
        choices: [
          { message: { content: b.model + " " + b.messages[0].content } },
        ],
      }),
    );
  })
  .listen(0, "127.0.0.1");
await once(mock, "listening");
const port = 14781;
const server = spawn(process.execPath, ["server.mjs"], {
  env: {
    ...process.env,
    PORT: port,
    DATA_DIR: dir,
    ROUTER_URL: "http://127.0.0.1:" + mock.address().port + "/v1",
    ROUTER_KEY: "test",
    OPENROUTER_KEY: "",
    ENABLE_MCP: "0",
    GOOGLE_TTS_KEY: "",
  },
});
try {
  await Promise.race([
    once(server.stdout, "data"),
    once(server, "exit").then(() => {
      throw Error("Cannot start test server");
    }),
  ]);
  const url = "http://127.0.0.1:" + port;
  const post = (path, b = {}, origin = url) =>
    fetch(url + "/api/" + path, {
      method: "POST",
      headers: { origin, "X-Sentra": "1" },
      body: JSON.stringify(b),
    });
  const workspace = () => fetch(url + "/api/workspace").then((r) => r.json());
  for (const f of ["/", "/style.css", "/story.js", "/app.js"])
    assert.ok((await fetch(url + f)).ok);
  const w = await workspace();
  w.data.projects[0].title = "ทดสอบ";
  assert.equal((await post("save", w)).status, 200);
  assert.equal((await post("save", w)).status, 409);
  assert.equal((await workspace()).data.projects[0].title, "ทดสอบ");
  assert.notEqual(
    JSON.parse(await readFile(join(dir, "studio.json.bak"))).projects[0].title,
    "ทดสอบ",
  );
  console.log("PASS JSON persist, backup, revision conflict");
  const invalidTiming = await workspace();
  const shot = invalidTiming.data.projects[0].shots[0];
  shot.beats = [{ phase: "Curiosity", at: shot.duration, cue: "", visual: "Reveal" }];
  assert.equal((await post("save", invalidTiming)).status, 400);
  shot.beats[0].at = 0.333;
  shot.beats[0].pauseBefore = { duration: 0.334, reason: "Reread" };
  assert.equal((await post("save", invalidTiming)).status, 400);
  const { models } = await (
    await post("models", { provider: "9router" })
  ).json();
  assert.equal(models.length, 2);
  for (const m of models)
    assert.equal(
      (
        await (
          await post("chat", {
            provider: "9router",
            model: m.id,
            message: "สวัสดี",
          })
        ).json()
      ).text,
      m.id + " สวัสดี",
    );
  assert.equal((await post("chat", {}, "https://example.com")).status, 400);
  for (const p of ["tts", "inspect", "fill", "actions", "click"])
    assert.equal((await post(p)).status, 400);
  assert.equal((await post("models", { provider: "openrouter" })).status, 400);
  console.log("PASS mock discovery/chat, invalid origin, missing credentials");
  const upload = (name, project = "demo-fan") =>
    fetch(url + "/api/upload", {
      method: "POST",
      headers: {
        origin: url,
        "X-Sentra": "1",
        "X-Name": encodeURIComponent(name),
        "X-Project": project,
      },
      body: "0123456789",
    });
  for (const name of ["ทดสอบ.mp4", "file.png", "file.mp3"]) {
    const a = await (await upload(name)).json();
    assert.equal(a.name, name);
    const r = await fetch(url + "/media/" + a.path, {
      headers: { Range: "bytes=2-5" },
    });
    assert.equal(r.status, 206);
    assert.equal(await r.text(), "2345");
  }
  assert.equal((await upload("bad.exe")).status, 400);
  assert.equal((await upload("bad.png", "..")).status, 400);
  assert.equal(
    (await (await post("library", { project: "demo-fan" })).json()).assets
      .length,
    3,
  );
  console.log("PASS media directory, listing, partial reads and invalid paths");
  const inboxDir = join(dir, "flow-inbox", "demo-fan");
  const scan = () =>
    post("inbox", { project: "demo-fan", importFiles: true }).then((r) =>
      r.json(),
    );
  assert.equal((await post("inbox", { project: "../" })).status, 400);
  assert.deepEqual((await scan()).results, []);
  const { writeFile, utimes } = await import("node:fs/promises");
  for (const name of ["a.mp4", "b.mp4", "test.crdownload", "c.jpg"]) {
    const target = join(inboxDir, name);
    await writeFile(target, name === "c.jpg" ? "image" : "video");
    await utimes(target, 1, 1);
  }
  const first = await scan();
  assert.equal(first.results.filter((x) => x.state === "imported").length, 2);
  assert.equal(first.results.length, 3);
  assert.ok((await scan()).results.every((x) => x.state === "duplicate"));
  assert.equal(await readFile(join(inboxDir, "a.mp4"), "utf8"), "video");
  console.log(
    "PASS inbox import, originals, repeated scans, invalid project and partial file exclusion",
  );
  if (process.argv.includes("--ui"))
    await (await import("./ui-test.mjs")).run(url);
} finally {
  server.kill();
  mock.close();
  await rm(dir, { recursive: true, force: true });
}
