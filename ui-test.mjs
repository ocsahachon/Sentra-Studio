import { JSDOM } from "jsdom";
import assert from "node:assert/strict";
export async function run(url) {
  const html = await (await fetch(url)).text();
  const dom = new JSDOM(html, { url, runScripts: "outside-only" });
  const w = dom.window;
  w.structuredClone = structuredClone;
  w.HTMLMediaElement.prototype.load = () => {};
  const targets = [1, 2].map((id) => ({
    id,
    title: "Flow " + id,
    url: "https://flow.google.com/project/" + id,
  }));
  const flowCalls = [], ttsCalls = [];
  w.fetch = (u, opts = {}) => {
    if (u === "/api/tts") {
      ttsCalls.push(JSON.parse(opts.body));
      return Promise.resolve(Response.json({ error: "mock TTS" }, { status: 400 }));
    }
    if (["/api/inspect", "/api/fill", "/api/actions", "/api/click"].includes(u)) {
      const body = JSON.parse(opts.body);
      flowCalls.push({ u, ...body });
      const response = {
        "/api/inspect": body.target
          ? { target: body.target, fields: [{ uid: "1_1", label: "Prompt" }], token: "prompt-token" }
          : { projects: targets },
        "/api/actions": { target: body.target, fields: [{ uid: "2_1", label: "เริ่มสร้าง" }], token: "action-token" },
        "/api/fill": { ok: true },
        "/api/click": { ok: true },
      };
      return Promise.resolve(Response.json(response[u]));
    }
    return fetch(url + u, { ...opts, headers: { ...opts.headers, origin: url } });
  };
  const $ = (id) => w.document.getElementById(id);
  $("modal").showModal = () => {
    $("modal").open = true;
  };
  $("modal").close = () => {
    $("modal").open = false;
  };
  const wait = async (fn) => {
    for (let n = 0; n < 80; n++) {
      if (fn()) return;
      await new Promise((r) => setTimeout(r, 15));
    }
    throw Error("timeout " + fn + " " + $("dbstate").textContent);
  };
  w.eval(await (await fetch(url + "/story.js")).text());
  w.eval(await (await fetch(url + "/app.js")).text());
  await wait(() => $("dbstate").hidden);
  w.selectShot(1);
  assert.equal($("name").value, "Discover");
  w.assistant("วางแผน");
  await wait(() => $("model").value);
  assert.equal($("model").value, "test/antigravity");
  $("modelQuery").value = "codex";
  $("modelQuery").oninput();
  assert.deepEqual(Array.from($("model").options, (option) => option.value), ["test/codex"]);
  $("modelQuery").value = "antigravity";
  $("modelQuery").oninput();
  assert.equal($("model").value, "test/antigravity");
  await $("ask").onclick({ target: $("ask") });
  assert.ok($("answer").value.includes("Channel DNA"));
  assert.ok($("answer").value.includes("Apply → Reinvent → Unlock"));
  assert.ok($("answer").value.includes("หลาย Phase ในช็อตเดียวได้"));
  assert.ok($("answer").value.includes("ห้ามยืดเสียงหรือชะลอเพื่อเติมเวลา"));
  assert.ok($("answer").value.includes("นิ้วชะงักเหนือปุ่ม"));
  $("answer").value = JSON.stringify({
    shots: [{ name: "Test", duration: 3, prompt: "shot", line: "สวัสดี" }],
  });
  $("apply").click();
  assert.match($("result").textContent, /แผนยังขาดจังหวะ/);
  const phases = w.SentraStory.names;
  const hints = phases.map((phase, index) => ({
    phase, at: [0, 1.1, 2.9][index % 3],
    cue: index === 2 ? "คือ 220 โอห์ม" : "",
    visual: "ภาพ " + phase,
    ...(index === 2 ? {
      pauseBefore: { duration: 0.25, reason: "รอก่อนเฉลย", hold: "เลื่อนผ่านแถบสีไปหยุดที่แถบทอง" },
      delivery: { tone: "reveal", emphasis: "220" },
    } : {}),
  }));
  const draft = { targetDuration: 10, shots: [
    { name: "Hook", duration: 4.4, prompt: "shot", line: "แถบสี คือ 220 โอห์ม", beats: hints.slice(0, 3) },
    { name: "Demo", duration: 5.6, prompt: "shot", line: "ทดสอบ LED", beats: hints.slice(3) },
  ]};
  $("answer").value = JSON.stringify({ ...draft, targetDuration: 9 });
  $("apply").click();
  assert.match($("result").textContent, /ต้องเท่ากับเป้าหมาย 9/);
  $("answer").value = JSON.stringify(draft);
  $("apply").click();
  assert.equal($("name").value, "Hook");
  assert.equal($("duration").value, "4.4");
  assert.match($("count").textContent, /10 วิ/);
  w.seek(2.7, true);
  assert.match($("beatCue").textContent, /เว้นจังหวะ · รอก่อนเฉลย/);
  assert.match($("beatCue").textContent, /แถบทอง/);
  w.storyView();
  assert.match($("content").textContent, /ครบทั้ง 6 Phase/);
  $("content").querySelector('[data-time="7.3"]').click();
  assert.equal($("phase").textContent, "Unlock");
  w.selectShot(0);
  w.editBeats();
  $("beat2Visual").value = "แสดงตัวเลข 220 Ω";
  $("saveBeats").click();
  w.seek(2.9, true);
  assert.match($("beatCue").textContent, /220 Ω/);
  await wait(() => $("saved").textContent.includes("✓"));
  const project = (await (await fetch(url + "/api/workspace")).json()).data.projects.at(-1);
  const voice = await (await fetch(url + "/api/upload", {
    method: "POST",
    headers: { origin: url, "X-Sentra": "1", "X-Name": "narration.wav", "X-Project": project.id },
    body: "fixture",
  })).json();
  w.library();
  await wait(() => $("items").querySelector("button"));
  $("items").querySelector("button").click();
  assert.equal($("timelineAudio").getAttribute("src"), "/media/" + voice.path);
  w.editBeats();
  $("cueAudio").currentTime = 2.85;
  $("beatFields").lastElementChild.querySelector('[data-field="mark"]').click();
  $("saveBeats").click();
  w.seek(2.85, true);
  assert.equal($("phase").textContent, "Understand");
  await wait(() => $("saved").textContent.includes("✓"));
  const saved = (await (await fetch(url + "/api/workspace")).json()).data.projects.at(-1);
  assert.equal(saved.narration, voice.path);
  assert.equal(saved.shots[0].beats[2].at, 2.85);
  assert.equal(saved.shots[0].beats[2].pauseBefore.duration, 0.25);
  assert.equal(saved.shots[0].beats[2].pauseBefore.hold, "เลื่อนผ่านแถบสีไปหยุดที่แถบทอง");
  assert.equal(saved.shots[0].beats[2].delivery.emphasis, "220");
  const audio = $("timelineAudio");
  let playing = false;
  Object.defineProperties(audio, {
    paused: { get: () => !playing },
    duration: { value: 9.9 },
  });
  audio.play = async () => { playing = true; };
  audio.pause = () => { playing = false; };
  w.seek(0, true);
  w.toggle();
  audio.currentTime = 4.401;
  await wait(() => $("name").value === "Demo");
  assert.equal(audio.playbackRate, 1);
  w.stop();
  w.storyView();
  $("content").querySelector("[data-reveal]").click();
  assert.equal(audio.currentTime, 1.85);
  audio.currentTime = 4.1;
  await wait(() => audio.paused);
  assert.equal($("bar").value, "4.05");
  w.voice();
  $("all").click();
  assert.match($("voiceNotes").textContent, /เว้นก่อนคำนี้ราว 0.25 วิ/);
  assert.match($("voiceNotes").textContent, /เน้น “220”/);
  $("voiceProfile").value = "handsOn";
  await $("mp3").onclick({ target: $("mp3") });
  assert.equal(ttsCalls.at(-1).profile, "handsOn");
  assert.deepEqual(ttsCalls.at(-1).pauses, [{ cue: "คือ 220 โอห์ม", duration: 0.25 }]);
  assert.deepEqual(ttsCalls.at(-1).delivery, [{ cue: "คือ 220 โอห์ม", tone: "reveal", emphasis: "220" }]);
  $("speech").value = "คือ 220 โอห์ม หรือ คือ 220 โอห์ม";
  $("speech").dispatchEvent(new w.Event("input"));
  assert.equal($("voiceNotes").hidden, true);
  $("modal").close();
  w.brief(true);
  $("topic").value = "โปรเจกต์ใหม่";
  $("ok").click();
  assert.equal($("title").textContent, "โปรเจกต์ใหม่");
  w.add();
  w.move(-1);
  w.scriptView();
  $("modal").close();
  w.flow();
  $("fp").value = "A test video prompt";
  await $("inspect").onclick();
  await $("choices").lastChild.onclick();
  assert.equal(flowCalls.at(-2).target.id, 2);
  assert.deepEqual(flowCalls.at(-1), { u: "/api/fill", uid: "1_1", token: "prompt-token", value: "A test video prompt" });
  await $("buttons").onclick();
  assert.equal(flowCalls.at(-1).target.id, 2);
  w.confirm = () => false;
  await $("choices").firstChild.onclick();
  assert.equal(flowCalls.at(-1).u, "/api/actions");
  w.confirm = () => true;
  await $("choices").firstChild.onclick();
  assert.deepEqual(flowCalls.at(-1), { u: "/api/click", uid: "2_1", token: "action-token", confirm: true });
  $("modal").close();
  w.voice();
  $("modal").close();
  await wait(() => $("saved").textContent.includes("✓"));
  assert.equal(
    (await (await fetch(url + "/api/workspace")).json()).data.projects.length,
    3,
  );
  console.log(
    "PASS DOM model ranking, six-phase plans, decimal cues, narrated preview controls and autosave",
  );
  w.close();
}
