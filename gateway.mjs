import { profiles } from "./storage.mjs";
const env = process.env;
const providers = {
  "9router": {
    base: env.ROUTER_URL || "http://127.0.0.1:20128/v1",
    key: env.ROUTER_KEY,
  },
  openrouter: { base: "https://openrouter.ai/api/v1", key: env.OPENROUTER_KEY },
};
export async function gateway(path, { provider, model, message }) {
  if (!Object.hasOwn(providers, provider)) throw Error("เลือก Provider");
  const { base, key } = providers[provider];
  if (provider === "openrouter" && !key)
    throw Error("กรุณาตั้ง OPENROUTER_KEY ก่อน");
  const discovery = path === "/api/models";
  if (!discovery && (!model || typeof message !== "string"))
    throw Error("เลือกโมเดลก่อนส่ง");
  const r = await fetch(
    base.replace(/\/+$/, "") + (discovery ? "/models" : "/chat/completions"),
    {
      method: discovery ? "GET" : "POST",
      redirect: "error",
      signal: AbortSignal.timeout(discovery ? 15000 : 120000),
      headers: {
        "Content-Type": "application/json",
        ...(key ? { Authorization: "Bearer " + key } : {}),
      },
      body: discovery
        ? undefined
        : JSON.stringify({
            model,
            stream: false,
            messages: [{ role: "user", content: message }],
          }),
    },
  );
  if (!r.ok)
    throw Error(
      provider +
        " HTTP " +
        r.status +
        (r.status === 429 ? " · พักการส่ง ไม่สลับไปโมเดลที่เสียเงินอัตโนมัติ" : ""),
    );
  const x = await r.json();
  if (discovery) {
    const notes = await profiles(provider);
    const rows = Array.isArray(x) ? x : x.data;
    if (!Array.isArray(rows)) throw Error("Provider ไม่ส่งรายการโมเดล");
    return {
      models: rows
        .filter(
          (a) =>
            typeof a.id === "string" &&
            (!a.architecture?.output_modalities ||
              a.architecture.output_modalities.includes("text")),
        )
        .map((a) => ({
          id: a.id,
          guide: notes[a.id] || {},
          context: a.context_length || null,
          params: a.supported_parameters || [],
          input: a.architecture?.input_modalities || [],
          price: a.pricing?.prompt ?? null,
        })),
    };
  }
  const text = x.choices?.[0]?.message?.content;
  if (typeof text !== "string") throw Error("ไม่พบข้อความในคำตอบ");
  return { text, usage: x.usage };
}
