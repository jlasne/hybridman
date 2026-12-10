import CountdownTool from "./CountdownTool";
import PaceTool from "./PaceTool";
import WeightsTool from "./WeightsTool";

// Maps the `tool:` frontmatter id of a resource page to its interactive component.
export default function ToolEmbed({ id }: { id: string }) {
  const tool = id === "weights" ? <WeightsTool /> : id === "pace" ? <PaceTool /> : id === "countdown" ? <CountdownTool /> : null;
  // data-tool lets the analytics count 1 "tool used" event on the first input or click
  return tool ? <div data-tool={id}>{tool}</div> : null;
}
