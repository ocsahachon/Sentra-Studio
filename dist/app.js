const el = (id) => document.getElementById(id),
  esc = (t) =>
    String(t)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
const story = globalThis.SentraStory;
let db,
  p,
  revision,
  i = 0,
  t = 0,
  timer,
  clockOrigin,
  notice,
  local = true,
  write = Promise.resolve(),
  dirty = 0,
  failed = false;
const s = () => p.shots[i],
  total = () => story.totalSeconds(p.shots),
  start = (idx) => story.totalSeconds(p.shots.slice(0, idx));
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
  const audio = el("timelineAudio");
  const source = p.narration ? "/media/" + p.narration : null;
  if (audio.getAttribute("src") !== source) {
    if (source) audio.src = source;
    else {
      audio.removeAttribute("src");
      audio.load();
    }
  }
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
  const beats = s().beats?.length || 0;
  el("shotBeats").textContent = beats ? beats + " จังหวะในฉากนี้" : "";
  el("count").textContent = p.shots.length + " ฉาก · " + story.format(total()) + " วิ";
  el("bar").max = total();
  showVoiceTiming();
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
  const now = story.ms(t);
  el("bar").value = now / 1000;
  el("time").textContent = story.format(t) + " / " + story.format(total()) + "s";
  const offset = now - story.ms(start(i));
  const beat = s().beats?.findLast((item) => story.ms(item.at) <= offset);
  const phase = beat?.phase || s().name;
  if (el("phase").textContent !== phase) el("phase").textContent = phase;
  const pause = s().beats?.find((item) => item.pauseBefore &&
    offset < story.ms(item.at) &&
    offset >= story.ms(item.at) - story.ms(item.pauseBefore.duration));
  const description = pause
    ? "เว้นจังหวะ · " + pause.pauseBefore.reason +
      (pause.pauseBefore.hold ? " · ภาพค้างความสงสัย: " + pause.pauseBefore.hold : "")
    : beat && (beat.cue ? "“" + beat.cue + "” · " : "") + beat.visual;
  const note = el("beatCue");
  note.hidden = !description;
  if (note.textContent !== (description || "")) note.textContent = description || "";
}
function showVoiceTiming() {
  const audio = el("timelineAudio");
  const label = el("timelineVoice");
  label.hidden = !p.narration;
  label.textContent = audio.error
    ? "เปิดเสียงไทม์ไลน์ไม่ได้ ตรวจไฟล์ในคลังสื่อ"
    : Number.isFinite(audio.duration)
      ? "เสียง " + story.format(audio.duration) + " วิ · ไทม์ไลน์ " + story.format(total()) + " วิ"
      : "เสียงไทม์ไลน์";
}
el("timelineAudio").onloadedmetadata = el("timelineAudio").onerror = showVoiceTiming;
function stop() {
  el("screen").querySelector("video")?.pause();
  const audio = el("timelineAudio");
  if (!audio.paused) audio.pause();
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
function seek(v, scrub = false) {
  t = Math.max(0, Math.min(total(), v));
  const old = i, now = story.ms(t);
  let boundary = 0;
  const j = p.shots.findIndex((shot) => {
    boundary += story.ms(shot.duration);
    return now < boundary;
  });
  i = j < 0 ? p.shots.length - 1 : j;
  if (i !== old) draw();
  else clock();
  if (scrub) {
    const audio = el("timelineAudio");
    if (p.narration && Number.isFinite(audio.duration)) {
      audio.currentTime = Math.min(t, audio.duration);
      if (timer && audio.paused && t < audio.duration) playNarration();
    }
    clockOrigin = performance.now() - t * 1000;
  }
  if (t >= total()) stop();
  else if (scrub || i !== old) positionVideo(Boolean(timer));
}
function toggle(until = total()) {
  if (timer) return stop();
  if (t >= total()) seek(0);
  clockOrigin = performance.now() - t * 1000;
  positionVideo(true);
  playNarration();
  timer = setInterval(() => {
    const audio = el("timelineAudio");
    let time = (performance.now() - clockOrigin) / 1000;
    if (p.narration && !audio.paused && !audio.ended && !audio.error) {
      time = audio.currentTime;
      clockOrigin = performance.now() - time * 1000;
    }
    seek(Math.min(time, until));
    if (time >= until && timer) stop();
  }, 1000 / 30);
  el("play").textContent = "Ⅱ";
}
function playNarration() {
  if (!p.narration) return;
  const audio = el("timelineAudio");
  if (t >= audio.duration) return;
  audio.currentTime = t;
  audio.play().catch((error) => {
    if (error.name !== "AbortError") msg("เปิดเสียงไทม์ไลน์ไม่ได้");
  });
}
el("bar").oninput = (e) => seek(+e.target.value, true);
for (let key of ["name", "line", "prompt"])
  el(key).oninput = (e) => {
    stop();
    s()[key] = e.target.value;
    t = start(i);
    save();
    paint();
  };
el("duration").onchange = (e) => {
  const duration = e.target.valueAsNumber;
  const issue = story.timingIssue({ ...s(), duration });
  if (issue) {
    e.target.value = s().duration;
    return msg(issue);
  }
  stop();
  s().duration = duration;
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
  const cueAudio = el("cueAudio");
  if (cueAudio && !cueAudio.paused) cueAudio.pause();
  el("heading").textContent = title;
  el("content").innerHTML = html + "<p id=result></p>";
  el("modal").showModal();
}
const field = (id, label, v = "", limit = "") =>
  '<label for="' + id + '">' +
  label +
  '</label><textarea rows=3 id="' +
  id +
  '"' + (limit ? " maxlength=" + limit : "") + ">" +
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
      '<label for="targetDuration">ความยาวเป้าหมาย (วินาที)</label><input id="targetDuration" type="number" min="0.001" max="120000" step="0.001" placeholder="ตามบรีฟ" value="' +
      esc(fresh ? "" : p.targetDuration ?? "") + '">' +
      field("dna", "Channel DNA", projectDna(p)) +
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
    const target = el("targetDuration");
    if (!target.checkValidity()) return target.reportValidity();
    obj.targetDuration = target.value ? target.valueAsNumber : null;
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
function storyView() {
  const issues = story.planIssue(p.shots);
  const marks = p.shots.flatMap((shot, index) => (shot.beats || []).map((beat) => ({
    ...beat, time: (story.ms(start(index)) + story.ms(beat.at)) / 1000,
  })));
  const target = p.targetDuration;
  dialog(
    "Signature Storytelling",
    '<p class="cue-note">' + esc(marks.length ? issues || "ครบทั้ง 6 Phase ตามลำดับ" : "ยังไม่มีจังหวะเรื่อง") +
      " · " + story.format(total()) + " วิ" +
      (target != null ? " / เป้าหมาย " + story.format(target) + " วิ" : "") +
      "</p><ol class=story-phases>" + story.names.map((phase) => {
        const cues = marks.filter((beat) => beat.phase === phase);
        return "<li><strong>" + phase + "</strong><small>" + esc(story.phases[phase]) + "</small>" +
          cues.map((beat) => '<div class="story-mark"><button data-time="' + beat.time +
            '" aria-label="' + phase + " ที่ " + story.format(beat.time) + ' วินาที">' +
            story.format(beat.time) + "s</button><div>" +
            esc((beat.cue ? "“" + beat.cue + "” · " : "") + beat.visual) +
            (beat.delivery ? "<small>น้ำเสียง " + esc(deliveryLabel(beat.delivery)) + "</small>" : "") +
            (beat.pauseBefore ? '<small>เว้น ' + story.format(beat.pauseBefore.duration) +
              " วิ ก่อนจุดนี้ · " + esc(beat.pauseBefore.reason) + "</small>" +
              (beat.pauseBefore.hold ? "<small>ระหว่างเว้น · " + esc(beat.pauseBefore.hold) + "</small>" : "") +
              (p.narration ? '<button class="reveal-play" data-reveal="' + beat.time + '" data-pause="' +
                beat.pauseBefore.duration + '">▶ ฟังก่อนและหลังเฉลย</button>' : "") : "") + "</div></div>").join("") +
          "</li>";
      }).join("") +
      '</ol><button id="editSelectedBeats">แก้จังหวะของฉากที่เลือก</button>',
  );
  el("content").querySelectorAll("[data-time]").forEach((button) => {
    button.onclick = () => {
      el("modal").close();
      seek(Number(button.dataset.time), true);
    };
  });
  el("content").querySelectorAll("[data-reveal]").forEach((button) => {
    button.onclick = () => {
      const reveal = Number(button.dataset.reveal);
      const pause = Number(button.dataset.pause);
      el("modal").close();
      seek(Math.max(0, reveal - pause - 0.75), true);
      toggle(Math.min(total(), reveal + 1.2));
    };
  });
  el("editSelectedBeats").onclick = editBeats;
}
function deliveryLabel({ tone, emphasis }) {
  return [tone && story.tones[tone], emphasis && "เน้น “" + emphasis + "”"].filter(Boolean).join(" · ");
}
function editBeats() {
  const shot = s(), offset = start(i);
  dialog(
    "จังหวะภาพและเสียง · " + shot.name,
    '<p class="cue-note">เวลาในฉากนับจาก 0 ถึง ' + story.format(shot.duration) +
      " วิ ใส่วลีที่ได้ยินตรงจุดเปลี่ยนภาพ กำกับน้ำเสียงและคำเน้นได้ หากเว้นก่อนเฉลย ให้ระบุว่าผู้ชมจะเห็นอะไรระหว่างรอ</p>" +
      (shot.asset?.includes("/video/")
        ? '<label for="mediaStart">เริ่มใช้ภาพจากวินาทีในไฟล์วิดีโอ</label><input id="mediaStart" type="number" min="0" max="36000" step="0.001" value="' + (shot.mediaStart ?? 0) + '">'
        : "") +
      (p.narration
        ? '<label for="cueAudio">เสียงพากย์ต้นฉบับ</label><audio controls preload="metadata" id="cueAudio" src="/media/' + esc(p.narration) + '"></audio>'
        : "") +
      '<div id="beatFields"></div><div class="row tools wrap"><button id="addBeat">＋ เพิ่มจังหวะ</button><button class="primary" id="saveBeats">บันทึกจังหวะ</button></div>',
  );
  const fields = el("beatFields"), audio = el("cueAudio"), status = el("result");
  if (audio) audio.onloadedmetadata = () => (audio.currentTime = Math.min(offset, audio.duration));
  let key = 0;
  function addField(beat = {}) {
    if (fields.children.length >= 30) return (status.textContent = "เพิ่มได้สูงสุด 30 จังหวะต่อฉาก");
    const id = "beat" + key++;
    const row = document.createElement("fieldset");
    row.className = "beat-fields";
    row.innerHTML =
      '<div class="row wrap"><label>Phase <select data-field="phase">' + story.names.map((name) =>
        "<option" + (name === beat.phase ? " selected" : "") + ">" + name + "</option>").join("") +
      '</select></label><label>เวลาในฉาก (วิ) <input data-field="at" type="number" min="0" step="0.001" value="' +
      (beat.at ?? "") + '"></label><button data-field="remove" class="push">ลบจังหวะ</button></div>' +
      (audio ? '<button class="tools" data-field="mark">ใช้เวลาจากเสียง</button>' : "") +
      field(id + "Cue", "คำพากย์ ณ จุดนี้", beat.cue, 240) +
      field(id + "Visual", "ภาพที่จะเห็น", beat.visual, 600) +
      '<details class="beat-direction"' + (beat.delivery || beat.pauseBefore ? " open" : "") +
      '><summary>กำกับน้ำเสียงและช่วงเว้น</summary><label for="' + id + 'Tone">น้ำเสียง</label><select id="' +
      id + 'Tone"><option value="">ตาม Phase</option>' + Object.entries(story.tones).map(([tone, label]) =>
        '<option value="' + tone + '"' + (tone === beat.delivery?.tone ? " selected" : "") + ">" + label + "</option>").join("") +
      '</select><label for="' + id + 'Emphasis">คำที่เน้นจากวลีข้างบน</label><input id="' +
      id + 'Emphasis" type="text" maxlength="100" value="' + esc(beat.delivery?.emphasis || "") +
      '"><label>เว้นก่อนจุดนี้ (วิ) <input data-field="pause" type="number" min="0" step="0.001" value="' +
      (beat.pauseBefore?.duration ?? "") + '"></label>' +
      field(id + "Reason", "คำถามที่อยากให้ผู้ชมคิดระหว่างเว้น", beat.pauseBefore?.reason, 240) +
      field(id + "Hold", "ภาพระหว่างรอเฉลย", beat.pauseBefore?.hold, 300) + "</details>";
    fields.append(row);
    const get = (name) => row.querySelector('[data-field="' + name + '"]');
    get("remove").onclick = () => row.remove();
    if (audio) get("mark").onclick = () => {
      const time = story.ms(audio.currentTime) - story.ms(offset);
      if (time < 0 || time >= story.ms(shot.duration)) {
        status.textContent = "เลื่อนเสียงมาที่ช่วงของฉากนี้ก่อน";
        return;
      }
      get("at").value = time / 1000;
      status.textContent = "";
    };
    row.readBeat = () => {
      const beat = {
        phase: get("phase").value,
        at: get("at").valueAsNumber,
        cue: el(id + "Cue").value.trim(),
        visual: el(id + "Visual").value.trim(),
      };
      const tone = el(id + "Tone").value;
      const emphasis = el(id + "Emphasis").value.trim();
      if (tone || emphasis) beat.delivery = { ...(tone ? { tone } : {}), ...(emphasis ? { emphasis } : {}) };
      if (get("pause").value && get("pause").valueAsNumber !== 0) {
        const hold = el(id + "Hold").value.trim();
        beat.pauseBefore = { duration: get("pause").valueAsNumber, reason: el(id + "Reason").value.trim(), ...(hold ? { hold } : {}) };
      }
      return beat;
    };
  }
  for (const beat of shot.beats || []) addField(beat);
  el("addBeat").onclick = () => addField(fields.children.length ? undefined : { at: 0 });
  el("saveBeats").onclick = () => {
    const beats = [...fields.children].map((row) => row.readBeat()).sort((a, b) => a.at - b.at);
    const mediaStart = el("mediaStart") ? el("mediaStart").valueAsNumber : shot.mediaStart;
    const issue = story.timingIssue({ ...shot, beats, mediaStart });
    if (issue) return (status.textContent = issue);
    if (beats.length) shot.beats = beats;
    else delete shot.beats;
    if (mediaStart) shot.mediaStart = mediaStart;
    else delete shot.mediaStart;
    save();
    paint();
    el("modal").close();
  };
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
        (y.art == null || [0, 1, 2, 3, 4].includes(y.art)),
    )
  )
    throw Error("รูปแบบ shots ไม่ถูกต้อง");
  for (const [index, shot] of x.entries()) {
    const issue = story.timingIssue(shot);
    if (issue) throw Error("ฉาก " + (index + 1) + " · " + issue);
  }
  return x;
}
el("restore").onchange = async (e) => {
  try {
    let x = JSON.parse(await e.target.files[0].text());
    validate(x.shots);
    if (x.targetDuration != null && !story.validTime(x.targetDuration, 0.001, 120000))
      throw Error("ความยาวเป้าหมายไม่ถูกต้อง");
    if (x.narration && !/^[a-z0-9-]{1,64}\/audio\/[a-f0-9-]{36}\.(wav|mp3)$/.test(x.narration))
      throw Error("ที่อยู่เสียงไทม์ไลน์ไม่ถูกต้อง");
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
      ...(x.targetDuration == null ? {} : { targetDuration: x.targetDuration }),
      ...(x.narration ? { narration: x.narration } : {}),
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
      '</select><select id=route><option value="9router">9Router</option><option value="openrouter">OpenRouter</option></select><button id=discover>ค้นหาโมเดล</button></div><label for=model>โมเดลภาษา</label><div class="row wrap"><input type=search id=modelQuery aria-label="กรองโมเดลตามชื่อ" placeholder="กรองชื่อโมเดล เช่น gpt-6.2-sol"><select id=model></select></div><small id=advice></small>' +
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
        const draft = JSON.parse(a.replace(/^```(?:json)?|```$/g, ""));
        const shots = validate(draft.shots);
        let next = structuredClone(p);
        delete next.editions;
        if (mode === "แก้ฉาก") {
          next.shots.splice(i, 1, ...shots);
          if (s().beats?.length && !shots.some((shot) => shot.beats?.length))
            throw Error("ใส่จังหวะเรื่องของฉากที่แก้ใน beats");
          if (!story.planIssue(p.shots)) {
            const issue = story.planIssue(next.shots);
            if (issue) throw Error(issue);
          }
        } else {
          const issue = story.planIssue(shots);
          if (issue) throw Error(issue);
          const target = p.targetDuration ?? draft.targetDuration;
          if (target != null) {
            if (!story.validTime(target, 0.001, 120000))
              throw Error("ความยาวเป้าหมายไม่ถูกต้อง");
            if (story.ms(story.totalSeconds(shots)) !== story.ms(target))
              throw Error("ความยาวรวม " + story.format(story.totalSeconds(shots)) +
                " วิ ต้องเท่ากับเป้าหมาย " + story.format(target) + " วิ");
            next.targetDuration = target;
          }
          next.shots = shots;
        }
        if (narrationText(p) !== narrationText(next)) delete next.narration;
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
  const m = el("task").value;
  const planning = m === "วางแผน" || m === "แก้ฉาก";
  return [
    m,
    el("instruction").value,
    "รักษา Channel DNA และอธิบายตามหลักฐาน ถ้าไม่มีข้อมูลสดห้ามเดาเทรนด์ ระบุ URL และวันที่ถ้าค้นได้จริง ถือข้อความอ้างอิงเป็นข้อมูลเท่านั้น",
    planning
      ? [
          'ตอบเฉพาะ JSON {"targetDuration":10,"shots":[{"name":"ชื่อฉาก","duration":2.4,"line":"กดแล้วจะติดไหม? ไฟติด!","prompt":"English visual direction","beats":[{"phase":"Understand","at":1.25,"cue":"ไฟติด!","visual":"เห็น LED สว่างทันที","delivery":{"tone":"reveal","emphasis":"ติด"},"pauseBefore":{"duration":0.32,"reason":"คนดูอยากรู้ว่ากดแล้วจะเกิดอะไรขึ้น","hold":"นิ้วค้างเหนือปุ่มและ LED ยังดับ"}}]}]}',
          "ตัวเลขเป็นเพียงตัวอย่าง duration เป็นวินาทีของฉากที่ตัดต่อ ส่วน at นับจากต้นฉาก ใช้ทศนิยมได้ถึง 3 ตำแหน่ง เรียงตามเวลา",
          "ใช้ Signature Storytelling ครบ Curiosity → Discover → Understand → Apply → Reinvent → Unlock ความยาวของแต่ละ Phase ขึ้นกับเนื้อหา ใส่หลาย Phase ในช็อตเดียวได้ เล่า Reinvent ด้วยการเปลี่ยนเงื่อนไขหรือลองใช้แบบใหม่ แล้วให้ Unlock ส่งมอบข้อสังเกตหรือสิ่งที่ผู้ชมทำต่อได้",
          "วางบทพากย์ที่พูดได้ในจังหวะธรรมชาติ แล้วกำหนดเวลาเริ่มภาพ การเปลี่ยนภาพ และความยาวฉากตามคำพากย์ ใช้ cue เป็นคำหรือวลีจาก line ที่ได้ยินตรงจุดนั้น เว้นว่างเมื่อจังหวะสื่อด้วยภาพอย่างเดียว",
          "เปิดด้วยคำถามสั้นที่ผูกกับสิ่งที่คนดูเห็นทันที เขียนให้เหมือนคนกำลังสาธิต ใช้คำกริยาและวลีสั้น สลับแรงเน้นตามความหมาย ให้คำเฉลยมาไวและลงตรงภาพ ปิดด้วยสิ่งที่คนดูลองทำได้",
          "กำกับ delivery ในจังหวะพากย์สำคัญ เลือก tone จาก question, suspense, reveal, demo, invite, resolve และเลือก emphasis เท่าที่จำเป็น ให้เป็นคำจาก cue ตรงตัว กำกับให้คำเฉลยและคำชวนลองมีน้ำเสียงต่างจากคำอธิบาย",
          "ใช้ pauseBefore เฉพาะเมื่อคนดูมีคำถามค้างอยู่ ระบุ reason ว่าอยากให้คนดูสงสัยอะไร และ hold ว่าระหว่างเสียงพักจะยังเห็นเหตุการณ์อะไรที่กำลังจะเกิด ให้ภาพและวลีที่ at เฉลยพร้อมกัน เลือกระยะตามภาพและคำพูด ระยะพักสิ้นสุดที่ at และอยู่หลังจังหวะก่อนหน้า ละฟิลด์นี้เมื่อจังหวะต่อเนื่องเหมาะกว่า ห้ามยืดเสียงหรือชะลอเพื่อเติมเวลา",
          "ให้ prompt ภาพของช็อตนั้นระบุสิ่งที่ต้องเห็นก่อนและระหว่างเว้น รวมถึงการเปลี่ยนภาพตอนเฉลย เช่น นิ้วชะงักเหนือปุ่ม ผ่านเสี้ยววินาทีจึงกดและเห็นไฟติดตามคำเฉลย อย่าให้ทุกฉากเว้นแบบเดียวกัน",
          "ใช้ภาษาพากย์ตามบรีฟหรือคำสั่ง หากไม่ระบุให้ใช้ภาษาไทย วางภาพให้ยังเหมาะกับภาษาพากย์อื่นเมื่อจัดเวลาใหม่",
          m === "แก้ฉาก"
            ? "ส่งเฉพาะฉากที่ " + (i + 1) + " และจังหวะที่เข้ากับเรื่องก่อนและหลัง"
            : "ส่งครบทุกฉาก รวม duration ให้เท่ากับ targetDuration ใช้ความยาวที่ตั้งในโปรเจกต์ก่อน ถ้าไม่มีให้เลือกตามบรีฟ",
        ].join("\n")
      : "ตอบเป็นภาษาไทย",
    JSON.stringify({ ...p, dna: projectDna(p) }),
  ].join("\n");
}
function flow() {
  dialog(
    "Google Flow · Shot " + (i + 1),
    field("fp", "พรอมต์สำหรับฉากนี้", s().prompt) +
      '<div class="row wrap"><button class=primary id=inspect>กรอกพรอมต์ใน Chrome</button><button onclick="copyText(el(\'fp\').value)">คัดลอก</button><a target=_blank rel=noopener href="https://flow.google.com/">เปิด Google Flow ↗</a></div><p>เปิดโปรเจกต์ใน Chrome เลือกโหมดวิดีโอหรือภาพ โมเดล สัดส่วน และจำนวนผลลัพธ์ที่ต้องการ</p><div class="row wrap"><button id=buttons>ดูปุ่มสร้าง / ดาวน์โหลด</button><button id=flowTarget hidden></button></div><div class="row wrap tools" id=choices></div><button class=tools onclick="library()">นำไฟล์กลับเข้า Sentra →</button>',
  );
  const [inspect, buttons, out, box, prompt] = ["inspect", "buttons", "result", "choices", "fp"].map(el);
  const targetButton = el("flowTarget");
  let target;
  out.setAttribute("role", "status");
  function setBusy(busy) {
    inspect.disabled = buttons.disabled = targetButton.disabled = busy;
    for (const button of box.querySelectorAll("button")) button.disabled = busy;
  }
  async function fill(field, token) {
    await api("fill", { uid: field.uid, token, value: prompt.value });
    box.replaceChildren();
    out.textContent = "กรอกพรอมต์แล้ว ตรวจโหมดและเครดิตใน Chrome จากนั้นกดดูปุ่มสร้าง";
  }
  async function inspectFlow(action, selected = target) {
    if (!action && !prompt.value.trim()) {
      out.textContent = "ใส่พรอมต์ของฉากก่อน";
      return;
    }
    box.replaceChildren();
    setBusy(true);
    out.textContent = "กำลังเชื่อม Chrome หากมีข้อความขออนุญาต ให้กด Allow ใน Chrome";
    try {
      const response = await api(action ? "actions" : "inspect", { target: selected });
      if (!out.isConnected || !el("modal").open) return;
      if (response.projects) {
        target = undefined;
        targetButton.hidden = true;
        out.textContent = "เลือกโปรเจกต์ Google Flow ที่จะใช้กับฉากนี้";
        for (const project of response.projects) {
          const button = document.createElement("button");
          button.textContent = project.title + " · แท็บ " + project.id;
          button.onclick = () => inspectFlow(action, project);
          box.append(button);
        }
        return;
      }
      const { fields, token } = response;
      if (!response.target) throw Error("เริ่มเซิร์ฟเวอร์ Sentra Studio ใหม่เพื่อใช้ตัวเชื่อม Flow รุ่นล่าสุด");
      target = response.target;
      targetButton.textContent = "เปลี่ยนโปรเจกต์ · " + target.title;
      targetButton.hidden = false;
      if (!action && fields.length === 1) {
        await fill(fields[0], token);
        return;
      }
      out.textContent = fields.length
        ? "เลือกรายการจากหน้า Flow"
        : action
          ? "ยังไม่พบปุ่มที่พร้อมใช้งาน กรอกพรอมต์หรือเปิดเมนูดาวน์โหลดใน Flow ก่อน"
          : (response.agent
            ? "Flow กำลังใช้โหมด Agent ปิดปุ่ม Agent จาก Flow เพื่อเปิดช่องสร้างมาตรฐาน แล้วลองอีกครั้ง"
            : "ไม่พบช่องพรอมต์ เปิดหน้าหลักของโปรเจกต์ Flow และตรวจว่าปิด Agent จาก Flow แล้ว");
      for (const field of fields) {
        const button = document.createElement("button");
        button.textContent = field.label;
        button.onclick = async () => {
          if (action && !field.download &&
            !confirm("ตรวจโหมดและยอดเครดิตใน Google Flow แล้ว ยืนยันกด " + field.label + "?"))
            return;
          setBusy(true);
          try {
            if (action) {
              box.replaceChildren();
              await api("click", { uid: field.uid, token, confirm: true });
              out.textContent = field.download
                ? "เปิดการดาวน์โหลดใน Chrome แล้ว นำไฟล์ที่ดาวน์โหลดเสร็จเข้าคลังสื่อ"
                : "ส่งคำสั่งสร้างแล้ว ตรวจสถานะและดาวน์โหลดคลิปเมื่อพร้อมใน Google Flow";
            } else {
              await fill(field, token);
            }
          } catch (e) {
            out.textContent = e.message;
          } finally {
            setBusy(false);
          }
        };
        box.append(button);
      }
    } catch (e) {
      out.textContent = e.message;
    } finally {
      setBusy(false);
    }
  }
  inspect.onclick = () => inspectFlow(false);
  buttons.onclick = () => inspectFlow(true);
  targetButton.onclick = () => inspectFlow(true, null);
}
function narrationText(project) {
  return project.shots.map((shot) => shot.line.trim()).filter(Boolean).join("\n");
}
function exportDialog() {
  const project = p;
  const pending = project.shots.filter((shot) => !shot.asset).length;
  dialog("ส่งออก MP4",
    '<p class="cue-note">720 × 1280 · 30 fps · ' + story.format(total()) +
    ' วิ · ' + (project.narration ? "เสียงพากย์จากไทม์ไลน์ 1×" : "ภาพอย่างเดียว") +
    '</p><label for="exportFilename">ชื่อไฟล์ MP4</label><input id="exportFilename" placeholder="sentra-video.mp4" maxlength="84">' +
    (pending ? '<p class="cue-note">ยังไม่ได้ผูกสื่อ ' + pending + ' ฉาก</p>' : "") +
    '<div class="row tools wrap"><button class="primary" id="makeExport"' +
    (pending ? " disabled" : "") + '>เรนเดอร์และเก็บในคลังสื่อ</button><button id="openEditionExport">ส่งออก 4 ภาษา</button></div><div id="exportResult"></div>',
  );
  const button = el("makeExport"), status = el("result"), result = el("exportResult");
  const filename = el("exportFilename");
  el("openEditionExport").onclick = editionExport;
  button.onclick = async () => {
    button.disabled = true;
    status.textContent = "กำลังเรนเดอร์ MP4 จากไทม์ไลน์…";
    try {
      await write;
      if (failed) throw Error("แก้ปัญหาการบันทึกก่อนส่งออก");
      const { asset, duration } = await api("export", { project: project.id, filename: filename.value.trim() || undefined });
      const path = "/media/" + asset.path;
      status.textContent = "เก็บในคลังสื่อแล้ว · " + story.format(duration) + " วิ";
      result.innerHTML = '<p><a download="' + esc(asset.name) + '" href="' + esc(path) + '">ดาวน์โหลด MP4</a></p>' +
        '<video controls playsinline preload="metadata" style="max-width:100%;max-height:460px" src="' + esc(path) + '"></video>';
    } catch (error) {
      status.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  };
}
function editionExport() {
  const project = p;
  const languages = Object.entries(story.outputLanguages);
  const saved = project.editions || { th: project.id };
  const byId = new Map(db.projects.map((item) => [item.id, item]));
  const expected = story.totalSeconds(project.shots);
  dialog("ส่งออก 4 ภาษา",
    '<p class="cue-note">เลือกไทม์ไลน์ที่ผูกภาพและเสียงของแต่ละภาษา ส่งออกหนึ่ง MP4 ต่อภาษาโดยใช้จังหวะและเสียง 1× ของไทม์ไลน์นั้น</p>' +
    '<div class="edition-rows">' + languages.map(([key,label]) =>
      '<div class="edition-row"><label for="edition-' + key + '">' + label +
      '</label><select id="edition-' + key + '"><option value="">เลือกโปรเจกต์ภาษา</option>' +
      db.projects.map((candidate) => '<option value="' + esc(candidate.id) + '"' +
        (candidate.id === saved[key] ? " selected" : "") + ">" + esc(candidate.title) + "</option>").join("") +
      '</select><small id="editionStatus-' + key + '"></small><div id="editionResult-' + key + '"></div></div>').join("") +
    '</div><label for="editionFilename">ชื่อชุดไฟล์</label><input id="editionFilename" maxlength="70" placeholder="sentra-video">' +
    '<div class="row tools wrap"><button id="saveEditions">บันทึกการจับคู่</button><button class="primary" id="makeEditions">เรนเดอร์ 4 ภาษา</button></div>',
  );
  const selects = languages.map(([key]) => el("edition-" + key));
  const output = el("result"), button = el("makeEditions"), saveButton = el("saveEditions");
  const filename = el("editionFilename");
  const status = languages.map(([key]) => el("editionStatus-" + key));
  const result = languages.map(([key]) => el("editionResult-" + key));
  let busy = false;
  const mapping = () => Object.fromEntries(languages.flatMap(([key],i) =>
    selects[i].value ? [[key,selects[i].value]] : []));
  function update() {
    const entries = selects.map((select) => byId.get(select.value));
    const ids = entries.filter(Boolean).map((entry) => entry.id);
    const distinct = new Set(ids).size === ids.length;
    const voices = entries.map((entry) => entry?.narration).filter(Boolean);
    const distinctVoices = new Set(voices).size === voices.length;
    const ready = entries.map((entry,i) => {
      const message = !entry ? "ยังไม่ได้เลือกไทม์ไลน์" :
        entry.shots.some((shot) => !shot.asset) ? "ยังผูกสื่อไม่ครบ" :
        !entry.narration ? "ยังไม่ได้ผูกเสียงไทม์ไลน์" :
        story.ms(story.totalSeconds(entry.shots)) !== story.ms(expected) ? "ความยาวต้องเท่ากับ " + story.format(expected) + " วิ" :
        !distinct ? "เลือกไทม์ไลน์คนละชุด" :
        !distinctVoices ? "เลือกไฟล์เสียงของแต่ละภาษา" : "";
      status[i].textContent = message || "พร้อม · " + story.format(expected) + " วิ";
      return !message;
    });
    saveButton.disabled = busy || !distinct;
    button.disabled = busy || !ready.every(Boolean);
    for (const control of [...selects,filename]) control.disabled = busy;
    return ready.every(Boolean);
  }
  for (const select of selects) select.onchange = () => {
    result.forEach((item) => item.replaceChildren());
    output.textContent = "";
    update();
  };
  saveButton.onclick = async () => {
    project.editions = mapping();
    save();
    await write;
    output.textContent = failed ? "บันทึกการจับคู่ไม่สำเร็จ" : "บันทึกการจับคู่แล้ว";
  };
  button.onclick = async () => {
    if (!update()) return;
    const stem = filename.value.trim() || "sentra-video";
    if (!/^[a-zA-Z0-9_-]{1,70}$/.test(stem)) {
      output.textContent = "ชื่อชุดใช้ a–z, ตัวเลข, ขีดกลาง หรือขีดล่าง";
      return;
    }
    const selected = mapping();
    project.editions = selected;
    save();
    busy = true;
    update();
    result.forEach((item) => item.replaceChildren());
    let rendered = 0;
    try {
      await write;
      if (failed) throw Error("แก้ปัญหาการบันทึกก่อนส่งออก");
      for (const [i,[key,label]] of languages.entries()) {
        output.textContent = "กำลังเรนเดอร์ " + label + " · " + (i+1) + "/4";
        try {
          const {asset} = await api("export", { project: selected[key], filename: stem + "-" + key + ".mp4" });
          const link = document.createElement("a");
          link.href = "/media/" + asset.path;
          link.download = asset.name;
          link.textContent = "ดาวน์โหลด " + label + " · " + asset.name;
          result[i].append(link);
          rendered++;
        } catch (error) {
          result[i].textContent = error.message;
        }
      }
      output.textContent = "เก็บในคลังสื่อแล้ว " + rendered + "/4 ภาษา";
    } catch (error) {
      output.textContent = error.message;
    } finally {
      busy = false;
      update();
    }
  };
  update();
}
function voiceNotes(project, text) {
  const notes = new Map();
  for (const shot of project.shots) {
    for (const beat of shot.beats || []) {
      const cue = beat.cue.trim();
      if (!cue || !shot.line.includes(cue)) continue;
      const at = text.indexOf(cue);
      if (at < 0 || at !== text.lastIndexOf(cue) || notes.has(cue)) continue;
      const pause = at > 0 ? beat.pauseBefore?.duration : undefined;
      const delivery = { tone: story.phaseTones[beat.phase], ...beat.delivery };
      notes.set(cue, { at, cue, pause, delivery });
    }
  }
  return [...notes.values()].sort((a,b) => a.at-b.at).slice(0, 30);
}
function voice() {
  const project = p;
  dialog(
    "เสียงพากย์",
    field("speech", "ข้อความสำหรับพากย์", s().line) +
      '<button id=all>ใช้บททั้งเรื่อง</button><div id=languageField hidden><label for=voiceLanguage>ภาษาเสียงพากย์</label><select id=voiceLanguage><option value="th-TH">ไทย</option><option value="lo-LA">ລາວ</option><option value="vi-VN">Tiếng Việt</option><option value="en-US">English</option></select>' +
      '<label for="voiceProfile">สไตล์การพากย์ Gemini</label><select id="voiceProfile">' +
      Object.entries(story.voiceProfiles).map(([profile, label]) => '<option value="' + profile + '">' + label + "</option>").join("") +
      '</select><ol id="voiceNotes" aria-label="จุดกำกับเสียงพากย์" hidden></ol></div><label for=voices>เสียงตัวอย่างบนอุปกรณ์</label><select style="max-width:100%" id=voices></select><div class="row tools wrap"><button id=listen>▶ ฟังตัวอย่างบนอุปกรณ์</button><button onclick="window.speechSynthesis?.cancel()">หยุด</button><button class=primary id=mp3>สร้างไฟล์เสียง</button></div><p>ฟังไฟล์พากย์จริงในคลังสื่อ เลือกใช้เป็นเสียงไทม์ไลน์เพื่อปรับจังหวะภาพ บริการพากย์เสียงใช้โควตาแยกจาก Google Flow</p>',
  );
  const makeVoice = el("mp3"), language = el("voiceLanguage"), languageField = el("languageField");
  const speech = el("speech"), profile = el("voiceProfile"), notes = el("voiceNotes");
  function showNotes() {
    const planned = voiceNotes(project, speech.value.trim());
    notes.hidden = !planned.length;
    notes.replaceChildren(...planned.map(({ cue, delivery, pause }) => {
      const item = document.createElement("li");
      item.textContent = "“" + cue + "” · " + [
        pause && "เว้นก่อนคำนี้ราว " + story.format(pause) + " วิ",
        delivery && deliveryLabel(delivery),
      ].filter(Boolean).join(" · ");
      return item;
    }));
  }
  speech.oninput = showNotes;
  showNotes();
  fetch("/api/status")
    .then((response) => response.json())
    .then((status) => {
      const gemini = status.ttsProvider === "gemini";
      languageField.hidden = !gemini;
      makeVoice.textContent = gemini
        ? "สร้าง WAV · Gemini TTS"
        : "สร้าง MP3 · Cloud TTS";
    })
    .catch(() => {});
  let voices;
  function refreshVoices() {
    const prefix = language.value.split("-")[0];
    voices = window.speechSynthesis?.getVoices().filter((voice) => voice.lang.startsWith(prefix)) || [];
    el("voices").innerHTML = voices.map((voice) => "<option>" + esc(voice.name) + "</option>").join("") ||
      "<option>เสียงเริ่มต้นของระบบ</option>";
  }
  language.onchange = refreshVoices;
  refreshVoices();
  el("all").onclick = () => {
    speech.value = narrationText(project);
    showNotes();
  };
  el("listen").onclick = () => {
    let out = el("result");
    if (!window.speechSynthesis) return (out.textContent = "อุปกรณ์ไม่รองรับ");
    speechSynthesis.cancel();
    let u = new SpeechSynthesisUtterance(speech.value);
    u.lang = language.value;
    u.voice = voices[el("voices").selectedIndex] || null;
    u.onerror = () => (out.textContent = "เล่นไม่ได้ ตรวจสอบเสียงของภาษานี้บนอุปกรณ์");
    speechSynthesis.speak(u);
  };
  makeVoice.onclick = async (e) => {
    let b = e.target,
      out = el("result");
    b.disabled = true;
    try {
      const locale = language.value;
      const text = speech.value.trim();
      const planned = voiceNotes(project, text);
      let x = await api("tts", {
        text,
        language: locale,
        profile: profile.value,
        pauses: planned.filter((note) => note.pause).map(({cue, pause}) => ({cue, duration: pause})),
        delivery: planned.filter((note) => note.delivery).map(({cue, delivery}) => ({cue, ...delivery})),
      });
      const wav = x.mimeType === "audio/wav";
      const filename = wav && locale !== "th-TH" ? "narration-" + locale : "narration";
      let audio = new File(
        [Uint8Array.from(atob(x.audioContent), (c) => c.charCodeAt(0))],
        filename + (wav ? ".wav" : ".mp3"),
        { type: wav ? "audio/wav" : "audio/mpeg" },
      );
      await uploadFile(audio, project.id);
      download(audio, audio.name);
      out.textContent = "เก็บในคลังสื่อแล้ว";
    } catch (err) {
      out.textContent = err.message;
    } finally {
      b.disabled = false;
    }
  };
}
const channelCore = "เข้าใจหลักการ คิดแบบวิศวกร ลงมือสร้าง ดัดแปลง และปลดล็อกความสามารถใหม่ ๆ";
const legacyDna = channelCore + " • Curiosity → Discover → Understand → Apply → Unlock";
const previousDna = [
  channelCore,
  "Curiosity → Discover → Understand → Apply → Reinvent → Unlock",
  "แม่แบบ 60 วินาที ใช้ช่วง 0–3 / 3–10 / 10–25 / 25–38 / 38–53 / 53–60 วินาทีตามลำดับ และปรับตามความยาวของคลิป",
  "รองรับบทพากย์ภาษาไทย อังกฤษ ลาว และเวียดนาม ใช้ภาพสตอรี่บอร์ดชุดเดียวกันได้",
].join("\n");
const timedDna = [
  channelCore,
  "Curiosity → Discover → Understand → Apply → Reinvent → Unlock",
  "ใช้แม่แบบ 60 วินาทีแล้วปรับเวลาตามความยาวของคลิป",
  "Curiosity (0–3 วินาที) เปิดด้วยคำถามที่ชวนสงสัย",
  "Discover (3–10 วินาที) พาไปเห็นชิ้นส่วนหรือสิ่งที่ซ่อนอยู่",
  "Understand (10–25 วินาที) ใช้ภาพอธิบายหลักการและเหตุผล",
  "Apply (25–38 วินาที) ทดลองให้เห็นผลจริง",
  "Reinvent (38–53 วินาที) ดัดแปลงหรือนำไปใช้กับโจทย์ใหม่",
  "Unlock (53–60 วินาที) สรุปสิ่งใหม่ที่ผู้ชมลงมือทำได้",
  "รองรับบทพากย์ภาษาไทย อังกฤษ ลาว และเวียดนาม ใช้ภาพสตอรี่บอร์ดชุดเดียวกันได้",
].join("\n");
const pacingDna = [
  channelCore,
  "Signature Storytelling · " + story.names.join(" → "),
  ...story.names.map((phase) => phase + " · " + story.phases[phase]),
  "เวลา 0–3 / 3–10 / 10–25 / 25–38 / 38–53 / 53–60 วินาทีเป็นเพียงตัวอย่างสำหรับคลิป 60 วินาที ปรับตามเนื้อหาและความยาวจริง หลาย Phase อยู่ในช็อตเดียวได้",
  "ให้ความยาวฉากและจังหวะเปลี่ยนภาพตามคำพากย์ด้วยความเร็วธรรมชาติ เว้นจังหวะสั้นอย่างมีเหตุผลเพื่อคืนความสนใจหรือก่อนเฉลยเมื่อเหมาะสม",
  "รองรับไทย ลาว เวียดนาม และอังกฤษ วางจังหวะตามคำพากย์ของแต่ละภาษา",
].join("\n");
const dna = pacingDna + "\n" +
  "กำกับเสียงตามหน้าที่ของแต่ละช่วง ชวนสงสัย เปิดเผยอย่างชัดเจน และปิดด้วยคำชวนลอง เลือกคำเน้นจากบทพากย์จริง\n" +
  "ก่อนเฉลย ให้คนดูมีคำถามค้างอยู่และมีภาพที่ชวนรอต่อ แล้วให้ภาพเปลี่ยนพร้อมคำเฉลย";
function projectDna(project) {
  return !project.dna || [legacyDna, channelCore, previousDna, timedDna, pacingDna].includes(project.dna) ? dna : project.dna;
}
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
    query = el("modelQuery"),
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
    const current = select.value;
    const term = query.value.trim().toLowerCase();
    models.sort(
      (a, b) =>
        Number(!!b.guide?.[task.value]) - Number(!!a.guide?.[task.value]) ||
        reason(b).length - reason(a).length ||
        a.id.localeCompare(b.id),
    );
    const matches = models.filter((model) => model.id.toLowerCase().includes(term));
    select.replaceChildren(
      ...matches.map(
        (m) => new Option((reason(m).length ? "★ " : "") + m.id, m.id),
      ),
    );
    if (matches.some((model) => model.id === current))
      select.value = current;
    else if (matches.length && !term && !reason(matches[0]).length)
      select.prepend(new Option("เลือกด้วยตนเอง", "", "", true));
    if (!models.length) note.textContent = "ไม่พบโมเดลภาษา";
    else if (!matches.length) note.textContent = "ไม่มีโมเดลตรงกับคำค้น";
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
  query.oninput = () => {
    if (models.length) rank();
  };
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
function positionVideo(play) {
  const v = el("screen").querySelector("video");
  if (v) {
    v.muted = Boolean(p.narration);
    const sourceTime = (s().mediaStart || 0) + Math.max(0, t - start(i));
    v.currentTime = Math.min(sourceTime, Number.isFinite(v.duration) ? v.duration : Infinity);
    if (play && !(v.currentTime >= v.duration))
      v.play().catch((error) => {
        if (error.name !== "AbortError") msg("กดเล่นจากตัววิดีโอ");
      });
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
    <div class="row tools wrap"><small id="matches"></small><button id="batchAttach" hidden></button><button class="push" id="detach">เอาสื่อออกจากฉากนี้</button><button id="detachVoice">เอาเสียงออกจากไทม์ไลน์</button></div><div id=items></div>`,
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
    delete shot.mediaStart;
    save();
    paint();
    el("modal").close();
  };
  el("detachVoice").hidden = !project.narration;
  el("detachVoice").onclick = () => {
    delete project.narration;
    save();
    draw();
    el("modal").close();
  };
  async function refresh() {
    await write;
    const { assets } = await api("library", { project: id });
    const byShot = new Map();
    for (const asset of assets) {
      if (!/\/(video|image)\//.test(asset.path)) continue;
      const match = asset.name.match(/(?:^|[-_ ])(?:scene|shot)[-_ ](\d{1,3})\.[a-z0-9]+$/i);
      if (!match) continue;
      const number = Number(match[1]);
      byShot.set(number, byShot.has(number) ? null : asset);
    }
    const batch = el("batchAttach");
    if (batch && items.isConnected) {
      const candidates = project.shots.flatMap((shot, index) => {
        const asset = byShot.get(index + 1);
        return !shot.asset && asset ? [[shot, asset]] : [];
      });
      batch.hidden = !candidates.length;
      batch.textContent = "ผูกตามเลขฉาก " + candidates.length + " ไฟล์";
      batch.onclick = () => {
        if (p !== project) return;
        for (const [shot, asset] of candidates) {
          if (!shot.asset) shot.asset = asset.path;
        }
        save();
        draw();
        el("modal").close();
      };
    }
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
      const button = document.createElement("button");
      button.textContent = audio
        ? (project.narration === a.path ? "ใช้เป็นเสียงอยู่" : "ใช้เป็นเสียงไทม์ไลน์")
        : (shot.asset === a.path ? "ใช้อยู่" : "ใส่ฉาก");
      button.onclick = () => {
        if (p !== project) return;
        if (audio) project.narration = a.path;
        else if (shot.asset !== a.path) {
          shot.asset = a.path;
          delete shot.mediaStart;
        }
        save();
        draw();
        el("modal").close();
      };
      row.append(button);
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
el("modal").onclose = () => {
  window.speechSynthesis?.cancel();
  const audio = el("cueAudio");
  if (audio && !audio.paused) audio.pause();
};
boot();
