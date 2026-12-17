import { randomUUID } from "node:crypto";
import { openChromeMcp } from "./chrome-mcp.mjs";

let client, pending, busy;

function instruction() {
  const port = process.env.FLOW_CHROME_PORT;
  return port
    ? "เปิด Chrome สำหรับ Flow ที่พอร์ต " + port + " แล้วลองอีกครั้ง"
    : "ตรวจ Remote Debugging ที่ chrome://inspect/#remote-debugging และกด Allow ใน Chrome เมื่อมีข้อความขอเชื่อมต่อ";
}

async function tool(name, args = {}) {
  const result = await client.callTool({ name, arguments: args }, undefined, {
    timeout: 45000,
  });
  if (result.isError)
    throw Error(
      name === "list_pages"
        ? instruction()
        : "Chrome MCP ทำงานไม่สำเร็จ ตรวจหน้า Flow แล้วลองใหม่",
    );
  return result;
}

export function projectPage(value) {
  const url = URL.parse(value);
  if (!url || url.protocol !== "https:" || url.port) return false;
  if (["flow.google", "flow.google.com"].includes(url.hostname))
    return /^\/(?:u\/\d+\/)?project\/[^/]+/.test(url.pathname);
  return (
    url.hostname === "labs.google" &&
    /^\/fx\/(?:[\w-]+\/)?tools\/flow\/(?:u\/\d+\/)?project\/[^/]+/.test(
      url.pathname,
    )
  );
}

function plainText(result) {
  return result.content.map((part) => part.text || "").join("\n");
}

export function flowPages(result) {
  const rows =
    result.structuredContent?.pages ??
    plainText(result)
      .split("\n")
      .flatMap((line) => {
        const named = line.match(
          /^\s*(\d+):\s+(.*?)\s+\((https:\/\/\S+)\)(?:\s+\[selected\])?$/,
        );
        if (named) {
          const [, id, title, url] = named;
          return [{ id: Number(id), title, url }];
        }
        const bare = line.match(/^\s*(\d+):\s+(https:\/\/\S+)/);
        return bare ? [{ id: Number(bare[1]), url: bare[2] }] : [];
      });
  return rows
    .filter((row) => projectPage(row.url))
    .map(({ id, title, url }) => ({ id, title: title || "Google Flow", url }));
}

export function flowControls(snapshot) {
  const fields = [],
    actions = [];
  for (const line of snapshot.split("\n")) {
    const node = line.match(
      /^\s*uid=([\w-]+)\s+(textbox|button)(?:\s+"([^"]*)")?(.*)$/i,
    );
    if (!node) continue;
    const [, uid, role, name = "", state] = node;
    // The state can include the entire current prompt in value="…".
    const attributes = state.split(/\s+value=/, 1)[0];
    if (/\b(?:disabled|readonly)\b/.test(attributes)) continue;
    if (
      role === "textbox" &&
      /what do you want to create|what(?:’|')?s your idea|describe your|(?:^|\s)prompt|คุณต้องการสร้างอะไร|พรอมต์/i.test(
        name,
      )
    ) {
      fields.push({ uid, label: name });
    }
    if (
      role === "button" &&
      /^(?:generate\b|create$|start (?:generating|creating)\b|เริ่มสร้าง|สร้าง$|ดาวน์โหลด|download\b)/i.test(
        name,
      )
    ) {
      actions.push({
        uid,
        label: name,
        download: /^(?:ดาวน์โหลด|download\b)/i.test(name),
      });
    }
  }
  return { fields, actions };
}

export async function flow(path, body) {
  if (process.env.ENABLE_MCP !== "1")
    throw Error("เปิด ENABLE_MCP และติดตั้ง dependencies ก่อน");
  if (busy) throw Error("MCP กำลังทำงาน");
  busy = true;
  try {
    if (!client) {
      const connection = await openChromeMcp("sentra-flow");
      connection.onclose = () => {
        if (client === connection) {
          client = undefined;
          pending = undefined;
        }
      };
      client = connection;
    }
    const projects = flowPages(await tool("list_pages"));
    if (path === "/api/inspect" || path === "/api/actions") {
      pending = undefined;
      if (!projects.length)
        throw Error("เปิดหน้าโปรเจกต์ Google Flow ใน Chrome ก่อน");
      const target = body.target
        ? projects.find(
            ({ id, url }) => id === body.target.id && url === body.target.url,
          )
        : projects.length === 1
          ? projects[0]
          : undefined;
      if (!target) return { projects };
      const { id: pageId, url } = target;
      await tool("select_page", { pageId });
      const snapshot = plainText(await tool("take_snapshot", { pageId }));
      const controls = flowControls(snapshot);
      const fields =
        path === "/api/inspect" ? controls.fields : controls.actions;
      const token = randomUUID();
      pending = { pageId, url, path, fields, token };
      const agent = fields.length === 0 && /textbox "(?:อธิบายเป้าหมาย|Describe your goal)"/i.test(snapshot);
      return { fields, token, target, agent };
    }
    const choice = pending;
    const fill = path === "/api/fill";
    if (
      !choice ||
      choice.token !== body.token ||
      !projects.some(
        ({ id, url }) => id === choice.pageId && url === choice.url,
      ) ||
      choice.path !== (fill ? "/api/inspect" : "/api/actions") ||
      !choice.fields.some((field) => field.uid === body.uid)
    )
      throw Error("ค้นหาเป้าหมายใหม่ในหน้า Flow");
    if (fill && (typeof body.value !== "string" || !body.value.trim()))
      throw Error("ใส่พรอมต์ของฉากก่อน");
    if (!fill && body.confirm !== true) throw Error("ยืนยันปุ่มใน Flow ก่อน");
    pending = undefined;
    const { pageId } = choice;
    await tool("select_page", { pageId });
    const current = flowControls(
      plainText(await tool("take_snapshot", { pageId })),
    );
    const previous = choice.fields.find((field) => field.uid === body.uid);
    // A snapshot can replace element UIDs. Only act when the same element survived.
    const matching = (fill ? current.fields : current.actions).find(
      (field) => field.uid === body.uid && field.label === previous.label,
    );
    if (!matching) throw Error("หน้า Flow เปลี่ยนแล้ว กรุณาค้นหาใหม่");
    await (fill
      ? tool("fill", { pageId, uid: matching.uid, value: body.value })
      : tool("click", { pageId, uid: matching.uid }));
    return { ok: true };
  } finally {
    busy = false;
  }
}
