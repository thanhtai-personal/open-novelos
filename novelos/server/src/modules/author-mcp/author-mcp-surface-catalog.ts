import { AUTHOR_WORKSPACE_RESOURCE_URIS } from '@server/root/modules/author-mcp/author-mcp-workspace-contracts';

export const AUTHOR_MCP_SURFACES = [
  {
    id: 'home',
    toolName: 'show_author_hub',
    title: 'NovelOS Author Home',
    description:
      'Author Hub action launcher with a conversation-side thread entrypoint. Call once on the first NovelOS task in a conversation, or when the author asks to reopen it. The host (ChatGPT, Claude) controls placement and may render the UI inside chat.',
    bestFor: [
      'the first NovelOS task in a conversation',
      'explicit requests to reopen the Author Hub',
      'explicit requests to display standardized author prompts',
    ],
    displayMode: 'fullscreen',
    requiresProjectId: false,
    resourceUri: AUTHOR_WORKSPACE_RESOURCE_URIS.home,
  },
] as const;

export type AuthorMcpSurfaceId = (typeof AUTHOR_MCP_SURFACES)[number]['id'];

export function getAuthorMcpSurface(id: AuthorMcpSurfaceId) {
  const surface = AUTHOR_MCP_SURFACES.find((candidate) => candidate.id === id);
  if (!surface) {
    throw new Error(`Unknown Author MCP surface: ${id}`);
  }
  return surface;
}

export function buildAuthorSurfaceSelectionInstruction(): string {
  const catalog = AUTHOR_MCP_SURFACES.map(
    (surface) =>
      `${surface.title} (${surface.toolName}): ${surface.description}`,
  ).join(' ');

  return [
    'NovelOS Author Hub is a prompt launcher rendered as MCP Apps UI (ChatGPT thread side panel, Claude inline). The same actions are also MCP prompts for clients without UI, such as Claude Code slash commands.',
    'When the author uses NovelOS, call show_author_hub once on the first NovelOS task in that conversation, then continue the requested task using direct NovelOS tools. If the Author Hub has already been rendered in this conversation, reuse it; do not duplicate Home as a chat card.',
    'Do not reopen or rerender Home on each tool call, subsequent message, chapter, or review. Reopen it when the author explicitly asks. A clickable prompt only sends a follow-up request; it never grants approval or executes a destructive action by itself.',
    'The host controls actual panel opening and placement, and NovelOS cannot reliably detect whether a sidebar is currently open. Never claim the panel is visible without a host result.',
    'Author Hub is the only NovelOS visual surface and contains the standardized prompts. There are no separate chapter, outline, or review panels to open. Handle chapter, outline, review, and progress requests directly with NovelOS data/operation tools and return results in chat.',
    'list_author_surfaces lists only the Author Hub and is not a bootstrap step.',
    'Authoritative creative context, project access, proposal review, and approval gates always stay on the MCP server. UI is a convenience, not an authority or data prerequisite.',
    'Available surfaces:',
    catalog,
  ].join(' ');
}
