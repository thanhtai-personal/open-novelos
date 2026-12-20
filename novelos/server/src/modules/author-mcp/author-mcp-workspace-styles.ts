import { NOVELOS_MARK_DATA_URI } from '@server/root/modules/author-mcp/author-mcp-workspace-brand';

export const AUTHOR_WORKSPACE_STYLES = `
    :root {
      color-scheme: light dark;
      --workspace-bg: var(--color-background-primary, #0d110f);
      --workspace-surface: var(--color-background-secondary, #151a17);
      --workspace-raised: var(--color-background-tertiary, #1c231f);
      --workspace-text: var(--color-text-primary, #f2f5f3);
      --workspace-muted: var(--color-text-secondary, #9aa59e);
      --workspace-border: var(--color-border-default, #303933);
      --workspace-accent: var(--color-accent-primary, #19c88b);
      --workspace-brand-mark: url("${NOVELOS_MARK_DATA_URI}");
      --workspace-font-sans: var(--font-sans, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, "Noto Sans", sans-serif);
      font-family: var(--workspace-font-sans);
    }
    * { box-sizing: border-box; }
    html, body { width: 100%; min-width: 0; max-width: 100%; }
    body { margin: 0; overflow-x: hidden; background: transparent; color: var(--workspace-text); font-family: var(--workspace-font-sans); text-rendering: optimizeLegibility; }
    button, input, select, textarea { max-width: 100%; font: inherit; }
    button, select, input:not([type="checkbox"]):not([type="radio"]) { min-height: 44px; }
    button, [role="button"], a, summary { min-width: 0; overflow-wrap: anywhere; }
    button, [role="button"] { cursor: pointer; }
    button:disabled { cursor: not-allowed; opacity: .52; }
    :focus-visible { outline: 2px solid var(--workspace-accent); outline-offset: 2px; }
    [hidden] { display: none !important; }
    .workspace-layout-inline { width: 100%; min-width: 0; max-width: none; }
    .workspace-layout-fullscreen { width: 100%; min-height: 100vh; }
    .workspace-sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
    .workspace-brand-mark { display: block; flex: 0 0 auto; background: var(--workspace-brand-mark) center / contain no-repeat; }
    .workspace-boot { position: fixed; z-index: 100; inset: 0; display: grid; place-items: center; min-height: 180px; background: var(--workspace-bg); color: var(--workspace-muted); text-align: center; transition: opacity 160ms ease; }
    .workspace-boot[aria-hidden="true"] { opacity: 0; pointer-events: none; }
    .workspace-boot-content { display: grid; justify-items: center; gap: 12px; padding: 20px; }
    .workspace-boot-logo { width: 92px; height: 92px; animation: workspace-logo-float 2.8s ease-in-out infinite; }
    .workspace-boot-label { display: block; max-width: 30ch; font-size: 12px; line-height: 1.5; }
    .workspace-live-status { position: fixed; z-index: 110; left: 50%; bottom: 14px; max-width: min(520px, calc(100vw - 28px)); transform: translateX(-50%); border: 1px solid var(--workspace-border); border-radius: 10px; padding: 9px 12px; background: var(--workspace-surface); color: var(--workspace-text); box-shadow: 0 8px 28px rgba(0,0,0,.28); font-size: 12px; }
    .workspace-live-status[data-kind="error"] { border-color: #c35656; }
    .workspace-live-status[data-kind="error"]::before { content: "!"; display: inline-grid; place-items: center; width: 18px; height: 18px; margin-right: 6px; border: 1px solid currentColor; border-radius: 50%; font-weight: 800; }
    .workspace-system-state { min-width: 0; padding: 14px; }
    .workspace-system-state .workspace-state { max-width: 640px; margin: 0 auto; border-radius: 10px; background: var(--workspace-surface); }
    .workspace-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-width: 0; padding: 12px 14px; border-bottom: 1px solid var(--workspace-border); }
    .workspace-toolbar-copy { min-width: 0; }
    .workspace-eyebrow { display: block; color: var(--workspace-muted); font-size: 10px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
    .workspace-title { margin: 2px 0 0; color: var(--workspace-text); font-size: 16px; line-height: 1.3; }
    .workspace-toolbar-actions { display: flex; align-items: center; gap: 8px; }
    .workspace-toolbar-action, .workspace-state-action { min-height: 44px; border: 1px solid var(--workspace-border); border-radius: 8px; padding: 7px 10px; background: var(--workspace-surface); color: var(--workspace-text); }
    .workspace-project-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-width: 0; padding: 10px 14px; border-bottom: 1px solid var(--workspace-border); background: var(--workspace-surface); }
    .workspace-project-header > div { min-width: 0; }
    .workspace-project-name, .workspace-project-detail { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .workspace-project-detail, .workspace-project-status { color: var(--workspace-muted); font-size: 12px; }
    .workspace-activity-strip { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 10px; align-items: start; min-width: 0; margin: 10px 14px; border: 1px solid var(--workspace-border); border-radius: 10px; padding: 10px; background: var(--workspace-raised); }
    .workspace-activity-strip strong, .workspace-activity-strip span { display: block; }
    .workspace-activity-strip div > span { margin-top: 2px; color: var(--workspace-muted); font-size: 12px; }
    .workspace-activity-status { color: var(--workspace-accent); font-size: 11px; font-weight: 700; }
    .workspace-state { display: grid; gap: 6px; justify-items: start; min-width: 0; padding: 18px; color: var(--workspace-text); }
    .workspace-state p { margin: 0; color: var(--workspace-muted); line-height: 1.5; }
    .workspace-state-error, .workspace-state-unauthorized { border: 1px solid #c35656; border-radius: 10px; }
    .workspace-utility { position: relative; }
    .workspace-utility > summary { min-height: 44px; display: inline-flex; align-items: center; list-style: none; color: var(--workspace-muted); }
    .workspace-utility > summary::-webkit-details-marker { display: none; }
    .workspace-utility-menu { position: absolute; z-index: 20; right: 0; width: min(280px, calc(100vw - 28px)); display: grid; gap: 4px; border: 1px solid var(--workspace-border); border-radius: 10px; padding: 8px; background: var(--workspace-surface); box-shadow: 0 10px 32px rgba(0,0,0,.28); }
    .workspace-utility-menu > button, .workspace-utility-menu > a, .workspace-technical-details > summary { min-height: 44px; display: flex; align-items: center; border: 0; border-radius: 7px; padding: 8px 10px; background: transparent; color: var(--workspace-text); text-align: left; text-decoration: none; }
    .workspace-technical-details dl { display: grid; gap: 8px; margin: 4px 10px 10px; }
    .workspace-technical-details dl > div { min-width: 0; }
    .workspace-technical-details dt { color: var(--workspace-muted); font-size: 11px; }
    .workspace-technical-details dd { margin: 2px 0 0; overflow-wrap: anywhere; font: 11px/1.4 ui-monospace, monospace; }
    .workspace-dialog-backdrop { position: fixed; z-index: 120; inset: 0; display: grid; place-items: center; padding: 16px; background: rgba(0,0,0,.56); }
    .workspace-dialog { width: min(520px, 100%); max-height: min(80vh, 720px); overflow: auto; border: 1px solid var(--workspace-border); border-radius: 12px; background: var(--workspace-surface); box-shadow: 0 20px 56px rgba(0,0,0,.42); }
    .workspace-dialog > header { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px; border-bottom: 1px solid var(--workspace-border); }
    .workspace-dialog h2 { margin: 0; font-size: 16px; }
    .workspace-dialog-body { padding: 14px; }
    .workspace-grid { display: grid; grid-template-columns: minmax(220px, .75fr) minmax(0, 2fr) minmax(240px, .85fr); min-width: 0; }
    .workspace-pane { min-width: 0; }
    @keyframes workspace-logo-float { 50% { transform: translateY(-4px); } }
    @media (max-width: 900px) {
      .workspace-grid { grid-template-columns: minmax(220px, .72fr) minmax(0, 1.6fr); }
      .workspace-pane-right { grid-column: 1 / -1; }
    }
    @media (max-width: 680px) {
      .workspace-grid { grid-template-columns: minmax(0, 1fr); }
      .workspace-pane, .workspace-pane-right { grid-column: 1; }
      .workspace-toolbar, .workspace-project-header { align-items: flex-start; }
      .workspace-toolbar-actions { flex-wrap: wrap; justify-content: flex-end; }
      [data-compact-view] [data-compact-region] { display: none; }
      [data-compact-view="list"] [data-compact-region="list"],
      [data-compact-view="focus"] [data-compact-region="focus"] { display: block; }
    }
    @media (max-width: 360px) {
      .workspace-toolbar, .workspace-project-header { flex-wrap: wrap; gap: 8px; padding-right: 10px; padding-left: 10px; }
      .workspace-toolbar-copy, .workspace-toolbar-actions, .workspace-project-header > div { width: 100%; max-width: 100%; }
      .workspace-toolbar-actions { justify-content: flex-start; }
      .workspace-project-name, .workspace-project-detail { overflow: visible; white-space: normal; overflow-wrap: anywhere; }
      .workspace-dialog-backdrop { padding: 8px; }
      .workspace-dialog > header, .workspace-dialog-body { padding: 12px; }
      .workspace-live-status { bottom: 8px; max-width: calc(100vw - 16px); }
    }
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after { scroll-behavior: auto !important; animation: none !important; transition-duration: .01ms !important; }
    }
`;
