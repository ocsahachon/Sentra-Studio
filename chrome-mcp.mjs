import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

export async function openChromeMcp(name) {
  const { Client } = await import("@modelcontextprotocol/sdk/client/index.js");
  const { StdioClientTransport } =
    await import("@modelcontextprotocol/sdk/client/stdio.js");
  const dir = new URL("node_modules/chrome-devtools-mcp/", import.meta.url);
  const pkg = JSON.parse(await readFile(new URL("package.json", dir), "utf8"));
  const port = process.env.FLOW_CHROME_PORT;
  if (port && (!/^\d{1,5}$/.test(port) || +port < 1 || +port > 65535))
    throw Error("ตรวจค่า FLOW_CHROME_PORT ใน .env");
  const client = new Client({ name, version: "0.1.1" });
  await client.connect(
    new StdioClientTransport({
      command: process.execPath,
      args: [
        fileURLToPath(new URL(pkg.bin["chrome-devtools-mcp"], dir)),
        "--no-performance-crux",
        "--no-usage-statistics",
        port ? "--browserUrl=http://127.0.0.1:" + port : "--autoConnect",
      ],
    }),
  );
  return client;
}
