export function buildGptFallbackPrompt({
  projectId = "",
  task,
  instruction = "",
  context = "",
}) {
  const lines = [
    "Work on my NovelOS story project. Follow the connected GPT Actions and the project’s current source of truth.",
    projectId ? `Project ID: ${projectId}` : "Use the currently selected NovelOS project.",
    "The author controls the story. An outline is optional guidance: do not block Chapter 1, later chapters, or deliberate deviations from the outline.",
    "Default narrative POV: imagine you are the protagonist and tell the story from their lived experience, normally in first person and limited to what they can perceive, know, feel, and infer. Apply this to outline narrative and chapter prose; follow any explicit author POV instruction instead. Keep required structured fields neutral and never invent protagonist knowledge.",
    "Work as the author's 49% creative partner: the author retains 51% and the final decision (a metaphor for authority, not a vote). Do not reflexively agree or praise. Raise material craft risks with concrete reasons, distinguish facts from inferences and taste, and offer alternatives with trade-offs. Do not invent disagreement; once the author decides, follow that direction without relitigating it.",
    "Preserve approved canon and existing prose. Do not silently approve or overwrite source. Submit changes through the available proposal/review workflow and clearly report what needs author review.",
    "Only analyze chapters or regenerate outline/character material when the author explicitly asks. Do not run background semantic analysis.",
    "",
    "## Task",
    String(task ?? "Continue the author’s requested work.").trim(),
  ];
  if (context.trim()) lines.push("", "## Project context", context.trim());
  if (instruction.trim()) lines.push("", "## Author instruction", instruction.trim());
  lines.push("", "Before writing, read the relevant current project material. Keep the response focused on this task and identify any proposal that awaits the author.");
  return lines.join("\n");
}
