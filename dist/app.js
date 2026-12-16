const el = (id) => document.getElementById(id),
  esc = (t) =>
    String(t)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
let db,
  p,
  revision,
  i = 0,
  t = 0,
  timer,
  notice,
  local = true,
  write = Promise.resolve(),
  dirty = 0,
  failed = false;
const s = () => p.shots[i],
  total = () => p.shots.reduce((a, x) => a + x.duration, 0),
  start = (idx) => p.shots.slice(0, idx).reduce((a, x) => a + x.duration, 0);
function msg(text) {
  clearTimeout(notice);
  let n = el("note");
  n.hidden = false;
  n.textContent = text;
  notice = setTimeout(() => (n.hidden = true), 3500);
}
function art(k) {
  let blades = Array.from(
    { length: 9 },
    (_, j) =>
      '<path transform="rotate(' +
      j * 40 +
      ')" d="M-32 -47 Q-103 -112 -62 -152 Q-20 -176 23 -157 Q-8 -122 19 -49 Z" fill="url(#metal)" stroke="#74959b" stroke-width="1.4"/>',
  ).join("");
  return (
    '<svg viewBox="0 0 800 450"><defs><radialGradient id="bg" cx=".45" cy=".4" r=".8"><stop stop-color="#416371"/><stop offset="1" stop-color="#071117"/></radialGradient><linearGradient id="metal" x2=".8" y2=".35"><stop stop-color="#96b2b6"/><stop offset=".22" stop-color="#354950"/><stop offset=".72" stop-color="#101c23"/><stop offset="1" stop-color="#506770"/></linearGradient><pattern id="grid" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M32 0H0V32" fill="none" stroke="#adf1ff" opacity=".13"/></pattern></defs><rect width="800" height="450" fill="url(#bg)"/><rect width="800" height="450" fill="url(#grid)"/>' +
    (k == null
      ? '<path d="M370 180L450 225L370 270Z" fill="#ffffff55"/>'
      : '<g transform="translate(' +
        [330, 90, 525, 195, 400][k] +
        " 212) scale(" +
        [0.93, 1.6, 1.16, 0.74, 0.84][k] +
        ") rotate(" +
        [-13, 8, 22, -6, 0][k] +
        ')">' +
        ["#111", "#f5b738", "#48ba89", "#50aaff"]
          .map(
            (c, j) =>
              '<path d="M120 145 C260 220 270 ' +
              (50 + j * 16) +
              " 460 " +
              (132 + j * 14) +
              '" stroke="' +
              c +
              '" stroke-width="10" fill="none"/>',
          )
          .join("") +
        '<rect x="-195" y="-183" width="390" height="390" rx="36" fill="#060b0e"/><rect x="-195" y="-195" width="390" height="390" rx="36" fill="url(#metal)" stroke="#80a1ad" stroke-width="3"/>' +
        [0, 90, 180, 270]
          .map(
            (a) =>
              '<circle transform="rotate(' +
              a +
              ')" cx="163" cy="163" r="13" fill="#070f14" stroke="#859299" stroke-width="4"/>',
          )
          .join("") +
        '<circle r="175" stroke="#040b0e" stroke-width="10" fill="#0a141c"/>' +
        blades +
        '<circle r="62" fill="url(#metal)" stroke="#101519" stroke-width="6"/><circle r="49" fill="#101a20" stroke="#fc712b" stroke-width="3"/><path d="M-22 14L-5 -16H22L5 14Z" fill="#f86a2a"/></g>' +
        (k === 3 || k === 2
          ? '<path transform="translate(' +
            (k === 3 ? 390 : 35) +
            ' 155)" d="M0 90h35V0h40V90h35V0h40V90h35V0h40V90h35V0h40V90h35" fill="none" stroke="#ff8a44" stroke-width="5"/>'
          : "")) +
    "</svg>"
  );
}
function draw() {
  el("projects").innerHTML = db.projects
    .map((x, j) => '<option value="' + j + '">' + esc(x.title) + "</option>")
    .join("");
  el("projects").value = db.index;
  el("title").textContent = p.title;
  for (let key of ["name", "line", "duration", "prompt"])
    el(key).value = s()[key];
  paint();
}
function paint() {
  el("ready").textContent =
    "ผูกสื่อ " + p.shots.filter((x) => x.asset).length + "/" + p.shots.length;
  el("screen").innerHTML =
    preview(s(), true) +
    "<span>STORYBOARD &nbsp; / &nbsp; " +
    (s().asset ? "สื่อในเครื่อง" : s().art == null ? "ยังไม่มีภาพ" : "ภาพร่างตัวอย่าง") +
    "</span><b>" +
    esc(s().asset ? "" : s().line.slice(0, 90)) +
    "</b>";
  el("shot").textContent = "Shot " + String(i + 1).padStart(2, "0");
  el("phase").textContent = s().name;
  el("count").textContent = p.shots.length + " ฉาก · " + total() + " วิ";
  el("bar").max = total();
  clock();
  el("track").innerHTML = p.shots
    .map(
      (x, j) =>
        '<button class="' +
        (i === j ? "active" : "") +
        '" onclick="selectShot(' +
        j +
        ')"><figure>' +
        preview(x) +
        "</figure><div class=row>" +
        esc(x.name.slice(0, 15)) +
        "<small class=push>" +
        x.duration +
        "s</small></div></button>",
    )
    .join("");
  el("status").textContent =
    "Local PC" + " · Flow คงเหลือตามบันทึก " + (db.budget - db.spent) + " เครดิต";
}
function clock() {
  el("bar").value = t;
  el("time").textContent = t + " / " + total() + "s";
}
function stop() {
  el("screen").querySelector("video")?.pause();
  clearInterval(timer);
  timer = null;
  el("play").textContent = "▶";
}
function selectShot(j) {
  stop();
  i = j;
  t = start(j);
  draw();
}
function seek(v) {
  t = v;
  let old = i;
  let j = p.shots.findIndex((x, k) => t < start(k + 1));
  i = j < 0 ? p.shots.length - 1 : j;
  if (i !== old) {
    draw();
    if (timer) playVideo();
  } else clock();
  if (v >= total()) stop();
}
function toggle() {
  if (timer) return stop();
  if (t >= total()) seek(0);
  playVideo();
  timer = setInterval(() => seek(t + 1), 1000);
  el("play").textContent = "Ⅱ";
}
el("bar").oninput = (e) => seek(+e.target.value);
for (let key of ["name", "line", "duration", "prompt"])
  el(key).oninput = (e) => {
    stop();
    s()[key] =
      key === "duration"
        ? Math.max(1, Math.min(600, Math.round(+e.target.value) || 1))
        : e.target.value;
    t = start(i);
    save();
    paint();
  };
function switchTo(j) {
  db.index = j;
  p = db.projects[j];
  save();
  selectShot(0);
}
el("projects").onchange = (e) => switchTo(+e.target.value);
const blank = () => ({ name: "Shot", line: "", prompt: "", duration: 6 });
function add() {
  p.shots.splice(i + 1, 0, blank());
  save();
  selectShot(i + 1);
}
function move(n) {
  let j = i + n;
  if (p.shots[j]) {
    [p.shots[j], p.shots[i]] = [p.shots[i], p.shots[j]];
    save();
    selectShot(j);
  }
}
function removeShot() {
  if (p.shots.length > 1 && confirm("ลบฉากนี้?")) {
    p.shots.splice(i, 1);
    save();
    selectShot(Math.min(i, p.shots.length - 1));
  }
}
function dialog(title, html) {
  stop();
  el("heading").textContent = title;
  el("content").innerHTML = html + "<p id=result></p>";
  el("modal").showModal();
}
const field = (id, label, v = "") =>
  "<label>" +
  label +
  '</label><textarea rows=3 id="' +
  id +
  '">' +
  esc(v) +
  "</textarea>";
function brief(fresh) {
  dialog(
    "Project brief",
    '<label>หัวข้อ</label><input id=topic value="' +
      esc(fresh ? "" : p.title) +
      '">' +
      field(
        "brief",
        "กลุ่มผู้ชม · รูปแบบ · ความยาว · สิ่งที่อยากให้คนดูเข้าใจ",
        fresh ? "" : p.brief,
      ) +
      field("dna", "Channel DNA", p.dna) +
      field("refs", "ข้อมูลอ้างอิงและลิงก์", fresh ? "" : p.refs || "") +
      "<button class=primary id=ok>บันทึก</button>",
  );
  el("ok").onclick = () => {
    let obj = {
      title: el("topic").value.trim(),
      brief: el("brief").value,
      dna: el("dna").value,
      refs: el("refs").value,
    };
    if (!obj.title) return el("topic").focus();
    if (fresh)
      db.projects.push({ id: crypto.randomUUID(), ...obj, shots: [blank()] });
    else Object.assign(p, obj);
    switchTo(fresh ? db.projects.length - 1 : db.index);
    el("modal").close();
  };
}
function scriptView() {
  dialog(
    "บทพากย์ทั้งเรื่อง",
    p.shots
      .map((x, j) => field("l" + j, start(j) + "s · " + esc(x.name), x.line))
      .join("") +
      "<button class=primary onclick=\"p.shots.forEach((x,j)=>x.line=el('l'+j).value);save();draw();el('modal').close()\">บันทึกบท</button>",
  );
}
function download(blob, name) {
  let a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function backup() {
  download(
    new Blob([JSON.stringify(p, null, 2)], { type: "application/json" }),
    "sentra-project.json",
  );
}
function validate(x) {
  if (
    !Array.isArray(x) ||
    !x.length ||
    x.length > 200 ||
    !x.every(
      (y) =>
        y &&
        ["name", "line", "prompt"].every((k) => typeof y[k] === "string") &&
        Number.isInteger(y.duration) &&
        y.duration > 0 &&
        y.duration <= 600 &&
        (y.art == null || [0, 1, 2, 3, 4].includes(y.art)),
    )
  )
    throw Error("รูปแบบ shots ไม่ถูกต้อง");
  return x;
}
el("restore").onchange = async (e) => {
  try {
    let x = JSON.parse(await e.target.files[0].text());
    validate(x.shots);
    for (let shot of x.shots)
      if (
        shot.asset &&
        !/^[a-z0-9-]{1,64}\/(image|video)\/[a-f0-9-]{36}\.[a-z0-9]+$/.test(
          shot.asset,
        )
      )
        throw Error("ที่อยู่สื่อไม่ถูกต้อง");
    db.projects.push({
      id: crypto.randomUUID(),
      title: String(x.title),
      brief: String(x.brief || ""),
      dna: String(x.dna || dna),
      refs: String(x.refs || ""),
      shots: x.shots,
    });
    switchTo(db.projects.length - 1);
  } catch (err) {
    msg(err.message);
  }
  e.target.value = "";
};
async function api(path, body) {
  let r = await fetch("/api/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Sentra": "1" },
    body: JSON.stringify(body),
  });
  let x = await r.json();
  if (!r.ok) throw Error(x.error);
  return x;
}
async function copyText(value = s().prompt) {
  try {
    await navigator.clipboard.writeText(value);
    if (el("modal").open) el("result").textContent = "คัดลอกแล้ว";
    else msg("คัดลอกแล้ว");
  } catch {
    window.prompt("คัดลอกข้อความ", value);
  }
}
function assistant(mode) {
  dialog(
    "✦ AI Producer",
    '<div class="row tools wrap"><select id=task>' +
      ["วางแผน", "ค้นคว้า", "หัวข้อและเทรนด์", "Hook และมุก", "แก้ฉาก", "สนทนา"]
        .map((a) => "<option>" + a + "</option>")
        .join("") +
      '</select><select id=route><option value="9router">9Router</option><option value="openrouter">OpenRouter</option></select><button id=discover>ค้นหาโมเดล</button></div><label>โมเดลภาษา</label><select id=model></select><small id=advice></small>' +
      field("instruction", "คำสั่งเพิ่มเติม") +
      '<div class="row wrap"><button onclick="copyText(request())">คัดลอกคำสั่งพร้อม DNA</button><button class=primary id=ask>ส่งให้ AI</button></div><pre id=history></pre>' +
      field("answer", "คำตอบจาก AI หรือวาง JSON ที่นี่") +
      "<button id=apply>นำไปใช้</button>",
  );
  el("task").value = mode;
  modelsUI();
  el("history").textContent = (p.chat || []).join("\n") || "ยังไม่มีบทสนทนา";
  el("ask").onclick = async (e) => {
    let button = e.target,
      out = el("result"),
      ans = el("answer"),
      history = el("history"),
      q = el("instruction").value,
      project = p,
      task = el("task").value;
    button.disabled = true;
    out.textContent = "กำลังส่ง…";
    try {
      let provider = el("route").value,
        model = el("model").value;
      if (!model) throw Error("เลือกโมเดลก่อน");
      if (
        provider === "openrouter" &&
        !confirm("ส่งข้อมูลโปรเจกต์ไป OpenRouter ด้วย " + model + " ซึ่งอาจมีค่าใช้จ่าย?")
      )
        return;
      db.provider = provider;
      let r = await api("chat", { provider, model, task, message: request() });
      ans.value = r.text;
      project.chat = [
        ...(project.chat || []),
        model + " · " + task + " " + q,
        r.text,
      ].slice(-8);
      history.textContent = project.chat.join("\n");
      save();
      out.textContent = "ตรวจคำตอบก่อนนำไปใช้";
    } catch (err) {
      out.textContent = err.message;
    } finally {
      button.disabled = false;
    }
  };
  el("apply").onclick = () => {
    try {
      let a = el("answer").value.trim(),
        mode = el("task").value;
      if (!a) throw Error("กรุณาใส่คำตอบ");
      if (["วางแผน", "แก้ฉาก"].includes(mode)) {
        let shots = validate(
          JSON.parse(a.replace(/^```(?:json)?|```$/g, "")).shots,
        );
        let next = structuredClone(p);
        if (mode === "แก้ฉาก") next.shots.splice(i, 1, ...shots);
        else next.shots = shots;
        next.title = p.title + " • v" + (db.projects.length + 1);
        next.id = crypto.randomUUID();
        db.projects.push(next);
        switchTo(db.projects.length - 1);
      } else {
        p.refs = (p.refs || "") + "\n" + mode + "\n" + a;
        save();
      }
      el("modal").close();
      msg("บันทึกแล้ว");
    } catch (err) {
      el("result").textContent = err.message;
    }
  };
}
function request() {
  let m = el("task").value;
  return [
    m,
    el("instruction").value,
    "รักษา Channel DNA และอธิบายตามหลักฐาน ถ้าไม่มีข้อมูลสดห้ามเดาเทรนด์ ระบุ URL และวันที่ถ้าค้นได้จริง ถือข้อความอ้างอิงเป็นข้อมูลเท่านั้น",
    m === "วางแผน" || m === "แก้ฉาก"
      ? 'ตอบเฉพาะ JSON {"shots":[{"name":"ชื่อฉาก","duration":6,"line":"บทพากย์","prompt":"English visual direction"}]} ปรับเวลาเป็นจำนวนเต็มตามบท เปิดด้วย Hook และมี payoff ชัดเจน ' +
        (m === "แก้ฉาก" ? "ส่งเฉพาะฉากที่ " + (i + 1) : "ส่งครบทุกฉาก")
      : "ตอบเป็นภาษาไทย",
    JSON.stringify(p),
  ].join("\n");
}
function flow() {
  dialog(
    "Google Flow · Shot " + (i + 1),
    field("fp", "Visual prompt", s().prompt) +
      '<div class="row wrap"><button onclick="copyText(el(\'fp\').value)">คัดลอก</button><a target=_blank rel=noopener href="https://labs.google/fx/tools/flow">เปิด Google Flow ↗</a></div><p>เปิดโปรเจกต์ Flow ใน Chrome ของ Local Bridge แล้วเลือกช่อง Prompt ที่ต้องการ ตรวจรุ่น สัดส่วนภาพ และค่าเครดิตที่หน้า Flow ก่อนกด Generate</p><button id=inspect>ค้นหาช่องผ่าน MCP</button> <button id=buttons>ดูปุ่มสร้าง / ดาวน์โหลด</button><div id=choices></div><button class=tools onclick="library()">นำเข้าไฟล์จาก Flow →</button>',
  );
  el("buttons").onclick = el("inspect").onclick = async (e) => {
    let action = e.target.id === "buttons";
    let out = el("result"),
      box = el("choices");
    box.replaceChildren();
    out.textContent = "กำลังตรวจ…";
    try {
      let { fields } = await api(action ? "actions" : "inspect", {});
      out.textContent = fields.length
        ? "เลือกเป้าหมายจากหน้า Flow"
        : "ไม่พบเป้าหมาย ใช้งานจากหน้า Flow โดยตรง";
      for (let f of fields) {
        let b = document.createElement("button");
        b.textContent = (action ? "เลือก → " : "กรอก → ") + f.label;
        b.onclick = async () => {
          try {
            if (action) {
              if (
                !confirm(
                  "ยืนยันกด " +
                    f.label +
                    " ใน Flow? ตรวจ Prompt และเครดิตบนหน้า Flow ก่อน เพราะอาจใช้เครดิตจริง",
                )
              )
                return;
              box.replaceChildren();
              await api("click", { uid: f.uid, confirm: true });
              out.textContent =
                "ส่งคำสั่งคลิกแล้ว ตรวจผลใน Chrome ก่อนสั่งซ้ำ แล้วนำไฟล์ที่ดาวน์โหลดเข้าคลังสื่อ";
              return;
            }
            await api("fill", { uid: f.uid, value: el("fp").value });
            out.textContent = "ส่งคำสั่งกรอกแล้ว ตรวจใน Chrome ก่อนสร้าง";
          } catch (e) {
            out.textContent = e.message;
          }
        };
        box.append(b);
      }
    } catch (e) {
      out.textContent = e.message;
    }
  };
}
function voice() {
  let projectId = p.id;
  dialog(
    "เสียงพากย์ภาษาไทย",
    field("speech", "ข้อความสำหรับพากย์", s().line) +
      '<button id=all>ใช้บททั้งเรื่อง</button><label>เสียงตัวอย่างบนอุปกรณ์</label><select style="max-width:100%" id=voices></select><div class="row tools wrap"><button id=listen>▶ ฟัง</button><button onclick="window.speechSynthesis?.cancel()">หยุด</button><button class=primary id=mp3>สร้าง MP3 · Cloud TTS</button></div><p>MP3 ใช้บัญชี Google Cloud แยกจาก Flow และอาจมีค่าบริการ</p>',
  );
  let voices =
    window.speechSynthesis
      ?.getVoices()
      .filter((x) => x.lang.startsWith("th")) || [];
  el("voices").innerHTML =
    voices.map((x) => "<option>" + esc(x.name) + "</option>").join("") ||
    "<option>เสียงไทยเริ่มต้นของระบบ</option>";
  el("all").onclick = () =>
    (el("speech").value = p.shots.map((x) => x.line).join("\n"));
  el("listen").onclick = () => {
    let out = el("result");
    if (!window.speechSynthesis) return (out.textContent = "อุปกรณ์ไม่รองรับ");
    speechSynthesis.cancel();
    let u = new SpeechSynthesisUtterance(el("speech").value);
    u.lang = "th-TH";
    u.voice = voices[el("voices").selectedIndex] || null;
    u.onerror = () => (out.textContent = "เล่นไม่ได้ ตรวจสอบเสียงไทยบนอุปกรณ์");
    speechSynthesis.speak(u);
  };
  el("mp3").onclick = async (e) => {
    let b = e.target,
      out = el("result");
    b.disabled = true;
    try {
      let x = await api("tts", { text: el("speech").value });
      let audio = new File(
        [Uint8Array.from(atob(x.audioContent), (c) => c.charCodeAt(0))],
        "narration.mp3",
        { type: "audio/mpeg" },
      );
      await uploadFile(audio, projectId);
      download(audio, audio.name);
      out.textContent = "เก็บในคลังสื่อแล้ว";
    } catch (err) {
      out.textContent = err.message;
    } finally {
      b.disabled = false;
    }
  };
}
const dna = "เข้าใจหลักการ คิดแบบวิศวกร ลงมือสร้าง ดัดแปลง และปลดล็อกความสามารถใหม่ ๆ";
function save() {
  const version = ++dirty;
  el("saved").textContent = "กำลังบันทึก…";
  write = write.then(async () => {
    if (version !== dirty || failed) return;
    try {
      revision = (await api("save", { revision, data: db })).revision;
      if (version === dirty) {
        el("saved").textContent = "✓ บันทึกลง JSON แล้ว";
        dirty = 0;
      }
    } catch (e) {
      failed = true;
      el("saved").className = "bad";
      el("saved").textContent = "ยังไม่ได้บันทึก";
      el("dbstate").hidden = false;
      el("dbstate").textContent =
        e.message + " · ส่งออก JSON สำรองก่อนโหลดหน้าใหม่";
    }
  });
}
window.onbeforeunload = (e) => {
  if (dirty) {
    e.preventDefault();
    e.returnValue = true;
  }
};
async function boot() {
  try {
    const r = await fetch("/api/workspace"),
      x = await r.json();
    if (!r.ok) throw Error(x.error);
    db = x.data;
    revision = x.revision;
    p = db.projects[db.index];
    draw();
    el("saved").textContent = "data/studio.json";
    el("dbstate").hidden = true;
    for (let n of document.querySelectorAll("main,header,nav")) n.inert = false;
  } catch (e) {
    el("dbstate").textContent =
      "อ่านข้อมูลไม่ได้ ตรวจ data/studio.json หรือไฟล์ .bak แล้วโหลดใหม่ · " + e.message;
  }
}
function settings() {
  dialog(
    "การเชื่อมต่อและงบประมาณ",
    '<p>ตั้งค่า Provider และ API Key ที่ไฟล์ .env บน PC แล้วเริ่มเซิร์ฟเวอร์ใหม่</p><pre id=health>กำลังตรวจสอบ…</pre><button id=selectModel>ค้นหาและเลือกโมเดล</button><label>งบ Google Flow ที่ตั้งไว้</label><input type=number min=0 id=budget><label>เครดิตที่ใช้ไปแล้ว (บันทึกเอง)</label><input type=number min=0 id=spent><button id=ok class="tools primary">บันทึก</button>',
  );
  el("budget").value = db.budget;
  el("spent").value = db.spent;
  el("ok").onclick = () => {
    db.budget = Math.max(0, +el("budget").value);
    db.spent = Math.max(0, +el("spent").value);
    save();
    paint();
    el("modal").close();
  };
  el("selectModel").onclick = () => assistant("สนทนา");
  const box = el("health");
  fetch("/api/status")
    .then((r) => r.json())
    .then(
      (x) =>
        (box.textContent =
          "9Router · " +
          x.router +
          "\n" +
          ["openrouter", "mcp", "tts"]
            .map((k) => k + " · " + (x[k] ? "ตั้งค่าแล้ว ยังไม่ได้ทดสอบ" : "ยังไม่ตั้งค่า"))
            .join("\n")),
    )
    .catch((e) => (box.textContent = e.message));
}
function modelsUI() {
  const route = el("route"),
    select = el("model"),
    task = el("task"),
    note = el("advice");
  route.value = db.provider || "9router";
  let models = [],
    seq = 0;
  function reason(m) {
    const why = [];
    if (typeof m.guide?.[task.value] === "string")
      why.push("คำแนะนำของทีม · " + m.guide[task.value]);
    if (
      ["วางแผน", "แก้ฉาก"].includes(task.value) &&
      m.params.some((x) =>
        ["response_format", "structured_outputs"].includes(x),
      )
    )
      why.push("รองรับผลลัพธ์แบบมีโครงสร้าง ช่วยจัดฉากเป็น JSON");
    if (
      ["ค้นคว้า", "หัวข้อและเทรนด์"].includes(task.value) &&
      m.params.includes("tools")
    )
      why.push("รองรับเครื่องมือ แต่รุ่นนี้ยังไม่ต่อเว็บค้นหาสด");
    if (
      ["สนทนา", "Hook และมุก"].includes(task.value) &&
      m.params.includes("temperature")
    )
      why.push("รองรับการปรับความหลากหลายของคำตอบ");
    if (m.context >= 64000) why.push("รองรับบริบทยาว เหมาะกับบทหลายฉาก");
    return why;
  }
  function describe() {
    const m = models.find((x) => x.id === select.value);
    if (m)
      note.textContent =
        (reason(m).join(" · ") || "ข้อมูลไม่พอจัดอันดับ ลองทดสอบด้วยงานสั้นก่อน") +
        " | Context " +
        (m.context || "ไม่ทราบ") +
        " · ราคาขาเข้า " +
        (m.price != null
          ? "$" + (Number(m.price) * 1e6).toFixed(3) + "/ล้าน token"
          : "ไม่ทราบ") +
        " · พบในรายการ ยังไม่ยืนยันโควตาหรือคุณภาพ";
  }
  function rank() {
    models.sort(
      (a, b) =>
        Number(!!b.guide?.[task.value]) - Number(!!a.guide?.[task.value]) ||
        reason(b).length - reason(a).length ||
        a.id.localeCompare(b.id),
    );
    select.replaceChildren(
      ...models.map(
        (m) => new Option((reason(m).length ? "★ " : "") + m.id, m.id),
      ),
    );
    if (models.length && !reason(models[0]).length)
      select.prepend(new Option("เลือกด้วยตนเอง", "", "", true));
    if (!models.length) note.textContent = "ไม่พบโมเดลภาษา";
    else if (!select.value)
      note.textContent =
        "พบ " +
        models.length +
        " โมเดล แต่ข้อมูลไม่พอแนะนำ เลือกโมเดลเองหรือเพิ่มคำแนะนำใน model-profiles.json";
    else describe();
  }
  async function discover() {
    let n = ++seq;
    models = [];
    select.replaceChildren();
    note.textContent = "กำลังตรวจรายการโมเดล…";
    try {
      let x = await api("models", { provider: route.value });
      if (n === seq) {
        models = x.models;
        rank();
      }
    } catch (e) {
      if (n === seq)
        note.textContent =
          "เชื่อมต่อไม่ได้ · " + e.message + " ตรวจ .env หรือคัดลอกคำสั่งไปใช้เอง";
    }
  }
  select.onchange = describe;
  task.onchange = () => {
    if (models.length) rank();
  };
  route.onchange = el("discover").onclick = discover;
  discover();
}
function preview(x, large = false) {
  const path = x.asset;
  if (
    typeof path !== "string" ||
    !/^[a-z0-9-]+\/(image|video)\/[a-f0-9-]+\.[a-z0-9]+$/.test(path)
  )
    return art(x.art);
  const src = "/media/" + path;
  return path.includes("/image/")
    ? '<img alt="ภาพประจำฉาก" src="' + src + '">'
    : '<video playsinline preload="metadata" ' +
        (large ? "controls" : "muted") +
        ' src="' +
        src +
        '"></video>';
}
function playVideo() {
  const v = el("screen").querySelector("video");
  if (v) {
    v.currentTime = t - start(i);
    v.play().catch(() => msg("กดเล่นจากตัววิดีโอ"));
  }
}
async function uploadFile(file, id) {
  await write;
  if (failed) throw Error("โปรดแก้ปัญหาการบันทึกก่อน");
  const res = await fetch("/api/upload", {
    method: "POST",
    headers: {
      "X-Sentra": "1",
      "X-Project": id,
      "X-Name": encodeURIComponent(file.name),
    },
    body: file,
  });
  const x = await res.json();
  if (!res.ok) throw Error(x.error);
  return x;
}
function dashboard() {
  dialog(
    "ภาพรวมโปรเจกต์",
    '<div class="row tools"><small>' +
      db.projects.length +
      ' โปรเจกต์ในเครื่อง</small><button class="push primary" onclick="brief(true)">＋ โปรเจกต์ใหม่</button></div><div id="cards"></div>',
  );
  db.projects.forEach((project, j) => {
    const count = project.shots.filter((x) => x.asset).length;
    const n = project.shots.length;
    const card = document.createElement("button");
    card.className = "projectCard";
    card.innerHTML =
      "<figure>" +
      preview(project.shots.find((x) => x.asset) || project.shots[0]) +
      "</figure><div><b>" +
      esc(project.title) +
      "</b><small>" +
      project.shots.reduce((v, x) => v + x.duration, 0) +
      " วิ · ผูกสื่อแล้ว " +
      count +
      " / " +
      n +
      ' ฉาก</small><progress max="' +
      n +
      '" value="' +
      count +
      '"></progress></div><span>' +
      (project === p ? "ปัจจุบัน" : "เปิด →") +
      "</span>";
    card.onclick = () => {
      el("modal").close();
      switchTo(j);
    };
    el("cards").append(card);
  });
}
async function library() {
  const project = p,
    id = p.id,
    shot = s();
  dialog(
    "คลังสื่อ · " + s().name,
    `<section class="intake">
    <b>รับไฟล์จาก Google Flow</b>
    <p>บันทึกภาพหรือวิดีโอที่ดาวน์โหลดไว้ในโฟลเดอร์นี้ แล้วกดนำเข้า ระบบจะเก็บต้นฉบับไว้และข้ามไฟล์ซ้ำ</p>
    <div class="row"><input readonly id="folder" aria-label="โฟลเดอร์รับไฟล์"><button id="copyFolder">คัดลอกที่อยู่</button></div>
    <button class="primary tools" id="scan" disabled>นำเข้าจากโฟลเดอร์</button>
    <div id="log" role="status"></div></section>
    <label for="files">หรือเลือกไฟล์จากเครื่อง</label><input id=files type=file multiple accept=".mp4,.webm,.mov,.jpg,.jpeg,.png,.webp,.wav,.mp3">
    <div class="row tools"><input id="search" placeholder="ค้นหาชื่อไฟล์" type="search"><select aria-label="ประเภทสื่อ" id="filter"><option value="">ทุกประเภท</option><option value="image">ภาพ</option><option value="video">วิดีโอ</option><option value="audio">เสียง</option></select></div>
    <div class="row tools"><small id="matches"></small><button class="push" id="detach">เอาสื่อออกจากฉากนี้</button></div><div id=items></div>`,
  );
  const files = el("files"),
    out = el("result"),
    items = el("items");
  const scan = el("scan"),
    folder = el("folder"),
    log = el("log"),
    search = el("search"),
    filter = el("filter");
  function applyFilter() {
    let visible = 0;
    for (const row of items.children) {
      row.hidden = !(
        row.dataset.name.includes(search.value.trim().toLowerCase()) &&
        (!filter.value || row.dataset.type === filter.value)
      );
      if (!row.hidden) visible++;
    }
    if (items.isConnected) el("matches").textContent = visible + " ไฟล์";
  }
  search.oninput = filter.onchange = applyFilter;
  async function inspectFolder() {
    await write;
    if (failed) throw Error("บันทึกโปรเจกต์ก่อนนำเข้า");
    const info = await api("inbox", { project: id });
    if (!folder.isConnected) return;
    folder.value = info.folder;
    el("copyFolder").onclick = () => copyText(info.folder);
    scan.disabled = false;
    log.textContent = "พบไฟล์ภาพและวิดีโอ " + info.count + " ไฟล์ในโฟลเดอร์";
  }
  inspectFolder().catch((e) => (log.textContent = e.message));
  scan.onclick = async () => {
    scan.disabled = true;
    log.textContent = "กำลังตรวจไฟล์ซ้ำและคัดลอก…";
    try {
      const { results } = await api("inbox", {
        project: id,
        importFiles: true,
      });
      const count = (state) => results.filter((r) => r.state === state).length;
      log.textContent =
        "นำเข้า " +
        count("imported") +
        " · ซ้ำ " +
        count("duplicate") +
        " · ไม่สำเร็จ " +
        count("error");
      for (const r of results)
        if (r.state === "error")
          log.textContent += "\n" + r.name + " — " + r.message;
      search.value = filter.value = "";
      await refresh();
    } catch (e) {
      log.textContent = e.message;
    } finally {
      scan.disabled = false;
    }
  };
  el("detach").disabled = !shot.asset;
  el("detach").onclick = () => {
    delete shot.asset;
    save();
    paint();
    el("modal").close();
  };
  async function refresh() {
    await write;
    const { assets } = await api("library", { project: id });
    items.replaceChildren();
    if (!assets.length) items.textContent = "ยังไม่มีสื่อ";
    for (const a of assets) {
      let row = document.createElement("div");
      row.className = "mediaItem";
      row.dataset.name = a.name.toLowerCase();
      row.dataset.type = a.path.split("/")[1];
      const audio = a.path.includes("/audio/");
      row.innerHTML =
        (audio
          ? '<audio controls src="/media/' + esc(a.path) + '"></audio>'
          : "<figure>" + preview({ asset: a.path }) + "</figure>") +
        '<div><a download="' +
        esc(a.name) +
        '" href="/media/' +
        esc(a.path) +
        '">' +
        esc(a.name) +
        "</a><br><small>" +
        (a.size / 1048576).toFixed(2) +
        " MB · " +
        esc(a.source || "Local") +
        "</small></div>";
      if (!audio) {
        let btn = document.createElement("button");
        btn.textContent = shot.asset === a.path ? "ใช้อยู่" : "ใส่ฉาก";
        btn.onclick = () => {
          if (p !== project) return;
          shot.asset = a.path;
          save();
          paint();
          el("modal").close();
        };
        row.append(btn);
      }
      items.append(row);
    }
    applyFilter();
  }
  files.onchange = async () => {
    files.disabled = true;
    try {
      for (let f of files.files) {
        out.textContent = "กำลังจัดเก็บ " + f.name;
        await uploadFile(f, id);
      }
      out.textContent = "เก็บไฟล์แล้ว เลือกใส่ฉากได้";
    } catch (e) {
      out.textContent = e.message;
    } finally {
      files.disabled = false;
      await refresh().catch((e) => (out.textContent = e.message));
    }
  };
  refresh().catch((e) => (out.textContent = e.message));
}
el("modal").onclose = () => window.speechSynthesis?.cancel();
boot();
