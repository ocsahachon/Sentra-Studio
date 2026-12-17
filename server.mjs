import { inbox } from "./inbox.mjs";
import { flow } from "./flow.mjs";
import * as storage from "./storage.mjs";
import { gateway } from "./gateway.mjs";
import { narrationStyle } from "./narration-style.mjs";
import { exportVideo } from "./export.mjs";
import http from "node:http";
import { readFile } from "node:fs/promises";
const env = process.env,
  port = Number(env.PORT || 4781),
  host = "127.0.0.1:" + port;
const ttsProvider = env.TTS_PROVIDER === "gemini" ? "gemini" : "cloud";
const geminiTtsModel = env.GEMINI_TTS_MODEL?.trim() || "gemini-3.8-flash-lite-tts";
const narrationLanguages = {
  "th-TH": "Thai",
  "lo-LA": "Lao",
  "vi-VN": "Vietnamese",
  "en-US": "English",
};
function check(ok, m) {
  if (!ok) throw Error(m);
}
async function post(url, body, headers) {
  const r = await fetch(url, {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(120000),
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  if (r.status === 429)
    throw Error("บริการพากย์เสียงถึงโควตา (HTTP 429) · รอแล้วลองใหม่ หรือเลือกไฟล์ WAV/MP3 จากคลังสื่อและกดใช้เป็นเสียงไทม์ไลน์");
  check(r.ok, "ปลายทางตอบ HTTP " + r.status);
  return r.json();
}
async function handle(path, b) {
  if (path === "/api/chat" || path === "/api/models") return gateway(path, b);
  if (path === "/api/inbox") return inbox(b);
  if (path === "/api/save") return storage.save(b);
  if (path === "/api/library") return { assets: await storage.list(b.project) };
  if (path === "/api/export") return exportVideo(b);
  if (path === "/api/tts") {
    check(env.GOOGLE_TTS_KEY, "ยังไม่ได้ตั้ง GOOGLE_TTS_KEY");
    check(
      typeof b.text === "string" && b.text.trim() && Buffer.byteLength(b.text) <= 4800,
      "ใส่บทพากย์ 1–4800 ไบต์ต่อครั้ง",
    );
    const headers = { "X-Goog-Api-Key": env.GOOGLE_TTS_KEY.trim() };
    if (ttsProvider === "gemini") {
      const language = b.language ?? "th-TH";
      check(Object.hasOwn(narrationLanguages, language), "เลือกภาษาเสียงพากย์");
      const style = narrationStyle(b, narrationLanguages[language]);
      const result = await post(
        "https://generativelanguage.googleapis.com/v1beta/interactions",
        {
          model: geminiTtsModel,
          input: [
            {
              type: "user_input",
              content: [
                {
                  type: "text",
                  text: b.text,
                  annotations: [
                    { type: "speech_metadata", style },
                  ],
                },
              ],
            },
          ],
          response_format: { type: "audio" },
          generation_config: { speech_config: [{ voice: env.GEMINI_TTS_VOICE || "Kore" }] },
        },
        { ...headers, "Api-Revision": "2026-05-20" },
      );
      const audio = result.output_audio ?? result.steps
        ?.filter((step) => step.type === "model_output")
        .flatMap((step) => step.content || [])
        .findLast((part) => part.type === "audio");
      const header = typeof audio?.data === "string"
        ? Buffer.from(audio.data.slice(0, 16), "base64")
        : Buffer.alloc(0);
      check(
        header.toString("ascii", 0, 4) === "RIFF" && header.toString("ascii", 8, 12) === "WAVE",
        "Gemini TTS ไม่ได้ส่งไฟล์เสียง WAV",
      );
      return { audioContent: audio.data, mimeType: "audio/wav" };
    }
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
      headers,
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
            ttsProvider,
          });
        const staticFile = { "/": "index.html", "/app.js": "app.js", "/story.js": "story.js" }[req.url];
        if (!staticFile) return send({}, 404);
        res.setHeader(
          "Content-Type",
          req.url === "/"
            ? "text/html; charset=utf-8"
            : "text/javascript; charset=utf-8",
        );
        return res.end(
          await readFile(
            new URL("dist/" + staticFile, import.meta.url),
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
