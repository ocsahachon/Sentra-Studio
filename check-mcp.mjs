import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
const pkg = JSON.parse(
  await readFile(
    new URL("./node_modules/chrome-devtools-mcp/package.json", import.meta.url),
    "utf8",
  ),
);
const file = fileURLToPath(
  new URL(
    "./node_modules/chrome-devtools-mcp/" + pkg.bin["chrome-devtools-mcp"],
    import.meta.url,
  ),
);
const c = new Client({ name: "sentra-check", version: "0.1.0" });
try {
  await c.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [
        file,
        "--no-performance-crux",
        "--no-usage-statistics",
        "--browserUrl=http://127.0.0.1:9222",
      ],
    }),
  );
  const { tools } = await c.listTools();
  for (const name of [
    "list_pages",
    "select_page",
    "take_snapshot",
    "fill",
    "click",
  ]) {
    const tool = tools.find((t) => t.name === name);
    if (!tool) throw Error("Missing " + name);
    console.log(name, tool.inputSchema.required);
  }
} finally {
  await c.close();
}
