globalThis.SentraStory = (() => {
  const phases = Object.freeze({
    Curiosity: "ตั้งคำถามให้ผู้ชมอยากรู้ — เอ๊ะ ทำไม?",
    Discover: "เผยสิ่งที่ซ่อนอยู่ — มีแบบนี้ด้วยเหรอ?",
    Understand: "อธิบายหลักการ — อ๋อ มันทำงานแบบนี้นี่เอง",
    Apply: "ทดลองให้เห็นผล — อย่างนี้ก็ทำได้สิ",
    Reinvent: "ดัดแปลงไปใช้แบบใหม่ — เอาไปทำแบบนี้ได้ด้วย!",
    Unlock: "ส่งมอบทักษะหรือมุมมอง — ฉันก็ทำได้!",
  });
  const names = Object.keys(phases);
  const tones = Object.freeze({
    question: "ชวนสงสัย",
    suspense: "ชวนรอคำตอบ",
    reveal: "เฉลยชัด",
    demo: "พาดูผลทดลอง",
    invite: "ชวนลอง",
    resolve: "ปิดอย่างมั่นใจ",
  });
  const phaseTones = Object.freeze({
    Curiosity: "question",
    Discover: "suspense",
    Understand: "reveal",
    Apply: "demo",
    Reinvent: "invite",
    Unlock: "resolve",
  });
  const voiceProfiles = Object.freeze({
    signature: "ชวนสงสัยแล้วเฉลย",
    handsOn: "กระชับแบบทดลอง",
  });
  const outputLanguages = Object.freeze({ th: "ไทย", lo: "ລາວ", vi: "Tiếng Việt", en: "English" });
  const ms = (seconds) => Math.round(seconds * 1000);
  const format = (seconds) => String(ms(seconds) / 1000);
  function validTime(seconds, min, max) {
    return typeof seconds === "number" && Number.isFinite(seconds) &&
      seconds >= min && seconds <= max && Math.abs(seconds * 1000 - ms(seconds)) < 1e-6;
  }
  function validDelivery(delivery, cue) {
    return typeof cue === "string" && Boolean(cue.trim()) && delivery &&
      (delivery.tone || delivery.emphasis) &&
      (delivery.tone == null || (typeof delivery.tone === "string" && Object.hasOwn(tones, delivery.tone))) &&
      (delivery.emphasis == null ||
        (typeof delivery.emphasis === "string" && Boolean(delivery.emphasis.trim()) &&
          delivery.emphasis.length <= 100 && cue.includes(delivery.emphasis)));
  }
  function timingIssue(shot) {
    if (!validTime(shot.duration, 0.001, 600))
      return "ความยาวฉากต้องอยู่ระหว่าง 0.001–600 วินาที";
    if (shot.mediaStart != null && !validTime(shot.mediaStart, 0, 36000))
      return "เวลาเริ่มไฟล์วิดีโอต้องอยู่ระหว่าง 0–36000 วินาที";
    if (shot.beats == null) return "";
    if (!Array.isArray(shot.beats) || shot.beats.length > 30)
      return "จังหวะเรื่องต้องเป็นรายการไม่เกิน 30 จุดต่อฉาก";
    let previous = -1;
    for (const beat of shot.beats) {
      if (!beat || typeof beat.phase !== "string" || !Object.hasOwn(phases, beat.phase) ||
        !validTime(beat.at, 0, shot.duration) || ms(beat.at) >= ms(shot.duration) ||
        ms(beat.at) <= previous)
        return "เลือก Phase และเรียงจังหวะตามเวลาภายในฉาก เวลาของแต่ละจุดต้องต่างกัน";
      if (typeof beat.cue !== "string" || beat.cue.length > 240 ||
        typeof beat.visual !== "string" || !beat.visual.trim() || beat.visual.length > 600)
        return "ทุกจังหวะต้องระบุสิ่งที่จะเห็น และใส่คำพากย์ที่ตรงจุดได้ไม่เกิน 240 ตัวอักษร";
      if (beat.delivery != null && !validDelivery(beat.delivery, beat.cue))
        return "จังหวะที่กำกับการพากย์ต้องมีคำพากย์ คำที่เน้นต้องอยู่ในวลีที่ระบุ";
      const pause = beat.pauseBefore;
      if (pause != null && (!validTime(pause.duration, 0.001, beat.at) ||
        ms(beat.at) - ms(pause.duration) < Math.max(0, previous) ||
        typeof pause.reason !== "string" || !pause.reason.trim() || pause.reason.length > 240 ||
        (pause.hold != null && (typeof pause.hold !== "string" || !pause.hold.trim() || pause.hold.length > 300))))
        return "ช่วงเว้นก่อนจังหวะต้องอยู่ในฉาก ไม่ทับจุดก่อนหน้า และระบุเหตุผล";
      previous = ms(beat.at);
    }
    return "";
  }
  function totalSeconds(shots) {
    return shots.reduce((sum, shot) => sum + ms(shot.duration), 0) / 1000;
  }
  function planIssue(shots) {
    const heard = [...new Set(shots.flatMap((shot) => (shot.beats || []).map((beat) => beat.phase)))];
    const missing = names.filter((name) => !heard.includes(name));
    if (missing.length) return "แผนยังขาดจังหวะ " + missing.join(", ");
    if (heard.some((name, index) => name !== names[index]))
      return "จัดการเปิดตัวแต่ละ Phase ตามลำดับ " + names.join(" → ");
    return "";
  }
  return Object.freeze({ phases, names: Object.freeze(names), tones, phaseTones, voiceProfiles, outputLanguages, ms, format, validTime, validDelivery, timingIssue, totalSeconds, planIssue });
})();
