import { JSDOM } from "jsdom";
import assert from "node:assert/strict";
export async function run(url) {
  const html = await (await fetch(url)).text();
  const dom = new JSDOM(html, { url, runScripts: "outside-only" });
  const w = dom.window;
  w.structuredClone = structuredClone;
  w.fetch = (u, opts = {}) =>
    fetch(url + u, { ...opts, headers: { ...opts.headers, origin: url } });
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
  w.eval(await (await fetch(url + "/app.js")).text());
  await wait(() => $("dbstate").hidden);
  w.selectShot(1);
  assert.equal($("name").value, "Discover");
  w.assistant("วางแผน");
  await wait(() => $("model").value);
  assert.equal($("model").value, "test/antigravity");
  await $("ask").onclick({ target: $("ask") });
  assert.ok($("answer").value.includes("Channel DNA"));
  $("answer").value = JSON.stringify({
    shots: [{ name: "Test", duration: 3, prompt: "shot", line: "สวัสดี" }],
  });
  $("apply").click();
  assert.equal($("name").value, "Test");
  w.brief(true);
  $("topic").value = "โปรเจกต์ใหม่";
  $("ok").click();
  assert.equal($("title").textContent, "โปรเจกต์ใหม่");
  w.add();
  w.move(-1);
  w.scriptView();
  $("modal").close();
  w.flow();
  $("modal").close();
  w.voice();
  $("modal").close();
  await wait(() => $("saved").textContent.includes("✓"));
  assert.equal(
    (await (await fetch(url + "/api/workspace")).json()).data.projects.length,
    3,
  );
  console.log(
    "PASS DOM selection, model ranking, AI draft, project creation, shot controls and autosave",
  );
  w.close();
}
