import CountdownTool from "./CountdownTool";
import PaceTool from "./PaceTool";
import WeightsTool from "./WeightsTool";

// Maps the `tool:` frontmatter id of a resource page to its interactive component.
export default function ToolEmbed({ id }: { id: string }) {
  if (id === "weights") return <WeightsTool />;
  if (id === "pace") return <PaceTool />;
  if (id === "countdown") return <CountdownTool />;
  return null;
}
