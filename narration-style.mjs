import "./dist/story.js";

const { voiceProfiles, validDelivery } = globalThis.SentraStory;
const profileDirections = {
  signature: "Sound like one person showing a friend something surprising. Open the question at once, with a curious lift. Build anticipation, then land the answer with a clear, firmer attack. Finish with a warm, actionable line. Vary pitch, stress and phrasing without shouting or putting on an announcer voice.",
  handsOn: "Speak like an engaged technician at a workbench. Lead with the action, put energy into verbs, and make the result sound distinct. Keep technical terms clear and sound genuinely interested, with restrained emphasis.",
};
const toneDirections = {
  question: "Ask it with genuine curiosity and a slight rise.",
  suspense: "Hold back the answer and let the listener anticipate it.",
  reveal: "Enter decisively and land the key fact cleanly.",
  demo: "Put energy into the action and let the observed result follow.",
  invite: "Sound as if you are inviting the listener to try it.",
  resolve: "Close with calm confidence and a clear downward ending.",
};

export function narrationStyle(input, language) {
  const { text } = input;
  const profile = input.profile ?? "signature";
  const pauses = input.pauses ?? [];
  const delivery = input.delivery ?? [];
  if (typeof profile !== "string" || !Object.hasOwn(voiceProfiles, profile))
    throw Error("รูปแบบน้ำเสียงไม่ถูกต้อง");
  const matches = (cue) => typeof cue === "string" && Boolean(cue.trim()) &&
    cue.length <= 240 && text.includes(cue);
  if (!Array.isArray(pauses) || pauses.length > 30 || !pauses.every((item) =>
    item && matches(item.cue) && Number.isFinite(item.duration) && item.duration > 0 && item.duration <= 600))
    throw Error("จังหวะเว้นในเสียงพากย์ไม่ถูกต้อง");
  if (!Array.isArray(delivery) || delivery.length > 30 || !delivery.every((item) =>
    item && matches(item.cue) && validDelivery(item, item.cue)))
    throw Error("คำกำกับน้ำเสียงหรือคำเน้นไม่ตรงกับบทพากย์");

  return [
    `Native ${language} narration. Read the supplied script once, word for word, at a natural conversational pace. Do not stretch speech to fill time or add filler, music or sound effects. All notes below are performance directions and must never be spoken.`,
    profileDirections[profile],
    ...pauses.map(({ cue, duration }) =>
      `Just before ${JSON.stringify(cue)}, pause for approximately ${duration} seconds. Resume on the quoted words without a filler or a big breath.`),
    ...delivery.map(({ cue, tone, emphasis }) =>
      `For the phrase ${JSON.stringify(cue)}:` +
      (tone ? " " + toneDirections[tone] : "") +
      (emphasis ? ` Give ${JSON.stringify(emphasis)} one clear spoken stress.` : "")),
  ].join("\n");
}
