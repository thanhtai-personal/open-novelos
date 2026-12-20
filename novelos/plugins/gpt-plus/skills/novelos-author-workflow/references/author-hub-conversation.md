# Author Hub conversation panel

## Author Hub conversation panel (explicit launch)

Author Hub offers eight standardized prompt buttons through its `thread` entrypoint. **Do not automatically call `show_author_hub` at the beginning of a conversation or as a prerequisite to chapter writing, outline work, project progress, or review.** If a NovelOS sidebar/workspace is already open, reuse it and do not render a duplicate Home card in chat. Call `show_author_hub` only if the author explicitly asks to open/reopen Home or see its prompt buttons. Continue the actual requested task directly.

The client host, not NovelOS, controls sidebar visibility, opening and placement. A tool call may also render UI in chat; do not attempt speculative reopening when sidebar state is unknown. The author can use the existing thread entrypoint manually. Never claim a panel is visible without host confirmation.

Resolve the author's actual project through live NovelOS MCP project discovery such as `list_author_projects`; Author Hub is not a project-authority source or prerequisite to creative operations. Buttons only send follow-up prompts. Approval and soft deletion still require independent project- and session-scoped permissions and authorization for each consequential action. The Chapter, Outline and Review visual workspaces are not exposed through the conversation plugin; answer those requests directly in chat with the available NovelOS data and operation tools. Only the eight-prompt Author Hub has a visual launcher.
