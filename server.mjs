import { inbox } from "./inbox.mjs";
import { fileURLToPath } from "node:url";
import * as storage from "./storage.mjs";
import { gateway } from "./gateway.mjs";
import http from "node:http";
import { readFile } from "node:fs/promises";
const env = process.env,
  port = Number(env.PORT || 4781),
  host = "127.0.0.1:" + port;
let client,
  actions = [],
  fields = [],
  page,
  busy = false;
function check(ok, m) {
  if (!ok) throw Error(m);
}
async function tool(name, args = {}) {
  if (!client) {
    check(env.ENABLE_MCP === "1", "เปิด ENABLE_MCP และติดตั้ง dependencies ก่อน");
    const { Client } =
      await import("@modelcontextprotocol/sdk/client/index.js");
    const { StdioClientTransport } =
      await import("@modelcontextprotocol/sdk/client/stdio.js");
    const c = new Client({ name: "sentra", version: "0.1.0" });
    await c.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: [
          fileURLToPath(
            new URL(
              "node_modules/chrome-devtools-mcp/" +
                JSON.parse(
                  await readFile(
                    new URL(
                      "node_modules/chrome-devtools-mcp/package.json",
                      import.meta.url,
                    ),
                    "utf8",
                  ),
                ).bin["chrome-devtools-mcp"],
              import.meta.url,
            ),
          ),
          "--no-performance-crux",
          "--no-usage-statistics",
          "--browserUrl=http://127.0.0.1:9222",
        ],
      }),
    );
    client = c;
  }
  const result = await client.callTool({ name, arguments: args });
  check(!result.isError, "Chrome MCP ทำงานไม่สำเร็จ ตรวจ Chrome แล้วค้นหาใหม่");
  if (name === "list_pages" && Array.isArray(result.structuredContent?.pages))
    return result.structuredContent.pages
      .map((p) => p.id + ": " + p.url)
      .join("\n");
  return result.content.map((x) => x.text).join("\n");
}
async function flow(path, b) {
  check(!busy, "MCP กำลังทำงาน");
  busy = true;
  try {
    const pages = (await tool("list_pages"))
      .split("\n")
      .map((l) =>
        l.match(
          /^\s*(\d+):\s+(?:.*\()?(https:\/\/labs\.google\/fx\/(?:[\w-]+\/)?tools\/flow(?:[\/?#][^\s)]*)?)\)?(?:\s|$)/,
        ),
      )
      .filter(Boolean);
    check(
      pages.length === 1,
      "เปิดโปรเจกต์ Google Flow เพียงแท็บเดียวใน Chrome พอร์ต 9222",
    );
    let [, id, url] = pages[0];
    if (path === "/api/actions") {
      actions = [];
      page = id + url;
      await tool("select_page", { pageId: +id });
      const snap = await tool("take_snapshot", { pageId: +id });
      actions = snap
        .split("\n")
        .map((l) =>
          l.match(
            /^\s*uid=([\w-]+)\s+(button\s+"(?:generate|create|สร้าง|ดาวน์โหลด|download)[^"]*")/i,
          ),
        )
        .filter(Boolean)
        .map((m) => ({ uid: m[1], label: m[2].slice(0, 100) }));
      return { fields: actions };
    }
    if (path === "/api/click") {
      check(
        page === id + url &&
          actions.some((a) => a.uid === b.uid) &&
          b.confirm === true,
        "เลือกปุ่มใหม่",
      );
      actions = [];
      fields = [];
      await tool("select_page", { pageId: +id });
      await tool("click", { pageId: +id, uid: b.uid });
      return { ok: true };
    }
    if (path === "/api/inspect") {
      actions = [];
      fields = [];
      page = id + url;
      await tool("select_page", { pageId: +id });
      let snap = await tool("take_snapshot", { pageId: +id });
      fields = snap
        .split("\n")
        .map((l) => l.match(/^\s*uid=([\w-]+)\s+(textbox\b.*)/i))
        .filter(Boolean)
        .map((m) => ({ uid: m[1], label: m[2].slice(0, 90) }));
      return { fields };
    }
    check(
      page === id + url &&
        fields.some((f) => f.uid === b.uid) &&
        b.value?.trim(),
      "ค้นหาช่องข้อความใหม่ก่อนกรอก",
    );
    fields = [];
    await tool("select_page", { pageId: +id });
    await tool("fill", { pageId: +id, uid: b.uid, value: b.value });
    return { ok: true };
  } finally {
    busy = false;
  }
}
async function post(url, body, headers) {
  const r = await fetch(url, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(120000),
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  check(r.ok, "ปลายทางตอบ HTTP " + r.status);
  return r.json();
}
async function handle(path, b) {
  if (path === "/api/chat" || path === "/api/models") return gateway(path, b);
  if (path === "/api/inbox") return inbox(b);
  if (path === "/api/save") return storage.save(b);
  if (path === "/api/library") return { assets: await storage.list(b.project) };
  if (path === "/api/tts") {
    check(env.GOOGLE_TTS_KEY, "ยังไม่ได้ตั้ง GOOGLE_TTS_KEY");
    check(
      b.text?.trim() && Buffer.byteLength(b.text) <= 4800,
      "ใส่บทพากย์ 1–4800 ไบต์ต่อครั้ง",
    );
    return post(
      "https://texttospeech.googleapis.com/v1/text:synthesize",
      {
        input: { text: b.text },
        voice: {
          languageCode: "th-TH",
          name: env.TTS_VOICE || "th-TH-Standard-A",
        },
        audioConfig: { audioEncoding: "MP3" },
      },
      { "X-Goog-Api-Key": env.GOOGLE_TTS_KEY },
    );
  }
  if (
    ["/api/inspect", "/api/fill", "/api/actions", "/api/click"].includes(path)
  )
    return flow(path, b);
  throw Error("Unknown endpoint");
}
http
  .createServer(async (req, res) => {
    const send = (data, status = 200) => {
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(data));
    };
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    res.setHeader("Cache-Control", "no-store");
    try {
      check(req.headers.host === host, "เปิด http://" + host);
      if (req.method === "GET") {
        if (req.url === "/api/workspace") return send(await storage.load());
        if (req.url.startsWith("/media/"))
          return await storage.stream(req, res, req.url.slice(7));
        if (req.url === "/style.css") {
          res.setHeader("Content-Type", "text/css; charset=utf-8");
          return res.end(
            await readFile(new URL("dist/style.css", import.meta.url)),
          );
        }
        if (req.url === "/api/status")
          return send({
            sentra: true,
            router: env.ROUTER_URL || "http://127.0.0.1:20128/v1",
            openrouter: !!env.OPENROUTER_KEY,
            mcp: env.ENABLE_MCP === "1",
            tts: !!env.GOOGLE_TTS_KEY,
          });
        if (!["/", "/app.js"].includes(req.url)) return send({}, 404);
        res.setHeader(
          "Content-Type",
          req.url === "/"
            ? "text/html; charset=utf-8"
            : "text/javascript; charset=utf-8",
        );
        return res.end(
          await readFile(
            new URL(
              req.url === "/" ? "dist/index.html" : "dist/app.js",
              import.meta.url,
            ),
          ),
        );
      }
      check(
        req.method === "POST" &&
          req.headers.origin === "http://" + host &&
          req.headers["x-sentra"] === "1",
        "Invalid request",
      );
      if (req.url === "/api/upload")
        return send(
          await storage.upload(
            req,
            req.headers["x-project"],
            decodeURIComponent(req.headers["x-name"] || ""),
          ),
        );
      let body = "";
      req.setEncoding("utf8");
      for await (let part of req) {
        body += part;
        check(body.length < 20000000, "ข้อมูลใหญ่เกินไป");
      }
      send(await handle(req.url, JSON.parse(body)));
    } catch (e) {
      if (!res.headersSent) send({ error: e.message }, e.status || 400);
    }
  })
  .listen(port, "127.0.0.1", () => console.log("http://" + host));
