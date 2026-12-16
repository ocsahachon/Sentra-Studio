import http from "node:http";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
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
  for (const f of ["/", "/style.css", "/app.js"])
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
