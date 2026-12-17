import { openChromeMcp } from "./chrome-mcp.mjs";
import { flowControls, flowPages } from "./flow.mjs";

const c = await openChromeMcp("sentra-check");
try {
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
  if (process.argv.includes("--flow")) {
    const call = async (name, args = {}) => {
      const result = await c.callTool({ name, arguments: args }, undefined, {
        timeout: 45000,
      });
      if (result.isError)
        throw Error(result.content.map((part) => part.text).join("\n"));
      return result;
    };
    const projects = flowPages(await call("list_pages"));
    if (!projects.length) throw Error("Open a Google Flow project in Chrome");
    let found = false;
    for (const project of projects) {
      await call("select_page", { pageId: project.id });
      const snapshot = await call("take_snapshot", { pageId: project.id });
      const { fields, actions } = flowControls(
        snapshot.content.map((part) => part.text).join("\n"),
      );
      console.log(
        "Flow project",
        project.id,
        "· Prompt fields:",
        fields.length,
        "· Enabled actions:",
        actions.length,
      );
      if (fields.length) found = true;
    }
    if (!found)
      throw Error("Open the project grid or a collection to show the prompt");
  }
} finally {
  await c.close();
}
