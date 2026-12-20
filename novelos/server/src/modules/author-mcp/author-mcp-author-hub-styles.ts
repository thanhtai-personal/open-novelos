// Figma: Mobile Assistant Main Frame (Xm4kZGUjcmcGf4flsOuh9J, 4:3).
// The profile image deliberately uses the NovelOS mark already embedded by
// AUTHOR_WORKSPACE_STYLES, not the book/talisman logo shown in the reference.
export const AUTHOR_HUB_STYLES = `
    :root {
      color-scheme: dark;
      --home-bg: #030907;
      --home-surface: #051b14;
      --home-text: #f1f5f9;
      --home-muted: #94a3b8;
      --home-border: rgba(52, 211, 153, .15);
      --home-accent: #34d399;
      --home-accent-soft: rgba(6, 78, 59, .44);
      --home-gold: #fcd34d;
      /* MCP iframe does not load the Studio's webfonts. Use installed Unicode-capable UI fonts for Vietnamese. */
      --home-font-vietnamese: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
    }
    body { color: var(--home-text); font-family: var(--home-font-vietnamese); line-height: 1.55; }
    #author-home button, #author-home select, #author-home textarea, #author-home input { font-family: var(--home-font-vietnamese); }
    #author-home { width: 100%; min-width: 0; max-width: none; margin: 0; }
    .home-shell { position: relative; isolation: isolate; width: 100%; min-width: 0; overflow: hidden; border: 1px solid rgba(148,163,184,.22); border-radius: 0; background: linear-gradient(180deg, #05140e 0%, #03100d 52%, #03120d 100%); box-shadow: 0 22px 48px -22px rgba(0,0,0,.6); }
    .home-shell::before { content: ""; position: absolute; z-index: -2; inset: 0; pointer-events: none; opacity: .62; background-image: radial-gradient(circle at 75% 9%, rgba(52,211,153,.14) 0 1px, transparent 2px), radial-gradient(circle at 22% 27%, rgba(94,234,212,.11) 0 1px, transparent 2px), radial-gradient(circle at 84% 66%, rgba(253,230,138,.12) 0 1px, transparent 2px), radial-gradient(circle at 28% 91%, rgba(52,211,153,.11) 0 1px, transparent 2px); background-size: 185px 260px, 245px 370px, 210px 310px, 330px 380px; }
    .home-ambient { position: absolute; z-index: -1; pointer-events: none; filter: blur(38px); border-radius: 50%; }
    .home-ambient--top { width: 520px; height: 290px; left: -130px; top: -100px; background: radial-gradient(ellipse, rgba(16,185,129,.25), rgba(45,212,191,.09) 52%, transparent 75%); }
    .home-ambient--middle { width: 490px; height: 380px; right: -220px; top: 36%; background: radial-gradient(ellipse, rgba(20,184,166,.13), transparent 72%); }
    .home-ambient--bottom { width: 370px; height: 260px; left: -120px; bottom: -120px; background: radial-gradient(ellipse, rgba(5,150,105,.17), transparent 74%); }
    .home-status-bar { display: flex; justify-content: space-between; align-items: center; gap: 9px; min-height: 40px; padding: 9px 16px; border-bottom: 1px solid rgba(2,44,34,.75); background: rgba(2,44,34,.30); backdrop-filter: blur(6px); color: #a7f3d0; font-size: 11px; line-height: 1.3; }
    .home-qi-label, .home-status-right, .home-connected { display: inline-flex; gap: 5px; align-items: center; white-space: nowrap; }
    .home-qi-label strong { color: #d1fae5; font-weight: 650; }
    .home-qi-dot { display: block; width: 8px; height: 8px; background: var(--home-accent); border-radius: 50%; }
    .home-status-right { gap: 10px; }
    .home-canon-tag { padding: 3px 7px; color: var(--home-gold); font-family: Cinzel, Georgia, serif; font-size: 10px; letter-spacing: .04em; border: 1px solid rgba(245,158,11,.32); border-radius: 4px; background: rgba(245,158,11,.08); }
    .home-connected { color: #cbd5e1; }
    .home-connected-mark { color: var(--home-accent); }
    .home-scroll-content { position: relative; padding: 23px 16px 4px; }
    .home-header { display: grid; grid-template-columns: 56px minmax(0,1fr); gap: 14px; align-items: start; padding: 4px 0 24px; }
    .home-logo-frame { position: relative; display: grid; place-items: center; width: 56px; height: 56px; border-radius: 16px; border: 1px solid rgba(52,211,153,.44); background: linear-gradient(135deg, #063f30, #011a14); box-shadow: 0 0 26px rgba(16,185,129,.42), 0 8px 20px rgba(0,0,0,.34), inset 0 0 14px rgba(52,211,153,.15); }
    .home-logo-frame::before { content:""; position:absolute; inset: -6px; z-index: -1; pointer-events:none; border-radius: 22px; background: linear-gradient(135deg,rgba(52,211,153,.5),rgba(94,234,212,.16),rgba(252,211,77,.18)); filter: blur(12px); }
    .home-logo { width: 45px; height: 45px; filter: drop-shadow(0 0 5px rgba(52,211,153,.35)); }
    .home-logo-spark { position: absolute; top: 4px; right: 6px; width: 6px; height: 6px; border-radius: 50%; background: var(--home-gold); box-shadow: 0 0 7px var(--home-gold); }
    .home-header-copy { min-width: 0; }
    .home-brand-line { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; margin: 0 0 2px; }
    .home-eyebrow { font-family: Cinzel, Georgia, serif; color: #34d399; letter-spacing: .19em; font-weight: 700; font-size: 11px; white-space: nowrap; }
    .home-realm { color: #6ee7b7; border: 1px solid rgba(16,185,129,.3); background: rgba(16,185,129,.12); border-radius: 999px; padding: 1px 6px; font-size: 10px; line-height: 1.5; white-space: nowrap; }
    .home-header h1 { margin: 3px 0 0; color: #d1fae5; font-family: var(--home-font-vietnamese); font-weight: 700; font-size: clamp(21px, 5.3vw, 24px); line-height: 1.47; letter-spacing: -.2px; text-shadow: 0 0 20px rgba(16,185,129,.3), 0 0 10px rgba(52,211,153,.3); }
    .home-header p { color: #94a3b8; font-size: 12px; line-height: 1.55; margin: 5px 0 0; }
    .home-project-field { display: grid; gap: 6px; max-width: 680px; margin: 0 auto 22px; }
    .home-project-field label { color: #a7f3d0; font-size: 12px; font-weight: 650; }
    .home-project-field select { width: 100%; min-height: 44px; padding: 10px 36px 10px 12px; border: 1px solid rgba(52,211,153,.4); border-radius: 9px; background: #07261c; color: #f1f5f9; font-size: 14px; }
    .home-project-field select:focus-visible { outline: 2px solid #5eead4; outline-offset: 2px; }
    .home-project-field select:disabled { opacity: .7; }
    .home-project-field p { margin: 0; color: #94a3b8; font-size: 11px; }
    .home-action-groups { display: grid; gap: 18px; padding: 0 0 12px; }
    .home-action-group { min-width: 0; padding: 0; }
    .home-group-header { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 0; padding: 0 0 13px; }
    .home-group-leading { display: flex; align-items: center; gap: 6px; min-width: 0; }
    .home-group-stripe { width: 6px; height: 14px; flex: 0 0 auto; border-radius: 2px; background: linear-gradient(#34d399,#0d9488); }
    .home-group-title { margin: 0; color: #6ee7b7; text-transform: uppercase; font-size: 12px; letter-spacing: .04em; white-space: nowrap; font-weight: 750; line-height: 1.5; }
    .home-group-dao { color: #10b981; font-family: Cinzel, Georgia, serif; font-size: 9px; white-space: nowrap; letter-spacing: .025em; }
    .home-group-hint { color: #0d9488; letter-spacing: .045em; font-size: 9px; text-align: right; white-space: nowrap; }
    .home-action-group[data-author-group="continuity"] .home-group-stripe { background: linear-gradient(#2dd4bf,#0891b2); }
    .home-action-group[data-author-group="continuity"] .home-group-title { color: #5eead4; }
    .home-action-group[data-author-group="permissions"] .home-group-stripe { background: linear-gradient(#fbbf24,#b45309); }
    .home-action-group[data-author-group="permissions"] .home-group-title { color: var(--home-gold); }
    .home-action-group[data-author-group="permissions"] .home-group-dao, .home-action-group[data-author-group="permissions"] .home-group-hint { color: #d97706; }
    .home-actions { display: grid; gap: 10px; }
    .home-action-row { display: grid; grid-template-columns: minmax(0,1fr) 44px; gap: 0; align-items: center; position: relative; min-width: 0; border: 1px solid rgba(52,211,153,.17); border-radius: 12px; background: linear-gradient(135deg,rgba(6,44,34,.70),rgba(3,19,15,.88)); box-shadow: 0 4px 20px -2px rgba(0,0,0,.7), inset 0 1px 1px rgba(110,231,183,.12); transition: border-color .17s ease, background .17s ease, transform .17s ease; }
    .home-action-row:hover, .home-action-row:focus-within { border-color: rgba(52,211,153,.57); background: linear-gradient(135deg,rgba(6,78,59,.68),rgba(2,44,34,.90)); }
    .home-action-row:active { transform: translateY(1px); }
    .home-action-row--primary { border-color: rgba(52,211,153,.85); background: linear-gradient(135deg,rgba(6,78,59,.76),rgba(2,44,34,.92)); box-shadow: 0 0 22px rgba(16,185,129,.35), inset 0 0 12px rgba(52,211,153,.2); }
    .home-action { display: grid; align-content: center; justify-items: start; gap: 3px; width: 100%; min-width: 0; min-height: 67px; border: 0; padding: 15px 0 15px 14px; color: var(--home-text); background: transparent; text-align: left; }
    .home-action:focus-visible { outline: 2px solid var(--home-accent); outline-offset: -2px; border-radius: 10px; }
    .home-action:disabled { cursor: default; opacity: .65; }
    .home-action-heading { display: inline-flex; gap: 8px; flex-wrap: wrap; align-items: baseline; min-width: 0; }
    .home-action-label { color: #f1f5f9; font-size: 14px; line-height: 1.46; font-weight: 650; letter-spacing: .01em; overflow-wrap: anywhere; }
    .home-action--primary .home-action-label { color: #d1fae5; }
    .home-active-dot { width: 6px; height: 6px; flex: 0 0 auto; align-self: center; border-radius: 50%; background: #34d399; box-shadow: 0 0 8px #34d399; }
    
.home-action-feedback { display: inline-flex; align-items: center; gap: 7px; color: #a7f3d0; font-size: 11px; line-height: 1.5; text-align: left; }
.home-action-feedback[hidden] { display: none; }
.home-action-feedback[data-state="error"] { color: #fda4af; }
.home-action-feedback[data-state="sending"]::before { content: ""; display: inline-block; flex: none; width: 11px; height: 11px; border: 2px solid rgba(167,243,208,.25); border-top-color: #6ee7b7; border-radius: 50%; animation: home-action-spin .7s linear infinite; }
@keyframes home-action-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .home-action-feedback[data-state="sending"]::before { animation: none; border-style: dotted; } }
.home-action-description { color: #94a3b8; font-size: 12px; font-weight: 400; line-height: 1.55; overflow-wrap: anywhere; }
    .home-action--primary .home-action-description { color: rgba(167,243,208,.7); }
    .home-action--primary .home-action-description, .home-action--primary .home-action-heading { margin-left: 14px; }
    .home-action-badge { padding: 1px 6px; border: 1px solid currentColor; border-radius: 4px; font-size: 10px; line-height: 1.4; white-space: nowrap; }
    .home-action-badge--gold { color: #fbbf24; background: rgba(245,158,11,.12); }
    .home-action-badge--rose { color: #fb7185; background: rgba(244,63,94,.12); }
    .home-action-badge--jade { color: #5eead4; background: rgba(20,184,166,.12); }
    .home-copy { display: inline-grid; place-items: center; justify-self: center; width: 36px; min-width: 36px; height: 36px; min-height: 36px; padding: 0; border: 1px solid rgba(6,95,70,.55); border-radius: 8px; color: #94a3b8; background: rgba(4,29,22,.64); }
    .home-copy:hover { color: #d1fae5; border-color: rgba(52,211,153,.6); background: rgba(6,78,59,.65); }
    .home-copy:disabled { cursor: default; opacity: .65; }
    .home-action-row--primary .home-copy { color: #a7f3d0; border-color: rgba(52,211,153,.45); background: rgba(6,78,59,.65); }
    .home-copy:focus-visible, .home-copy-close:focus-visible { outline: 2px solid #5eead4; outline-offset: 3px; }
    .home-copy-icon { display: block; width: 16px; height: 16px; }
    .home-permission-row { grid-template-columns: minmax(0,1fr); }
    .home-permission-label { display: flex; align-items: flex-start; gap: 11px; min-width: 0; padding: 15px 14px; cursor: pointer; }
    .home-permission-label input { flex: 0 0 auto; width: 17px; height: 17px; margin: 2px 0 0; accent-color: #34d399; cursor: pointer; }
    .home-permission-label input:focus-visible { outline: 2px solid #5eead4; outline-offset: 3px; }
    .home-permission-label input:disabled { cursor: default; }
    .home-permission-copy { display: grid; gap: 3px; min-width: 0; }
    .home-permission-row:has(input:disabled) .home-permission-label { cursor: default; }
    .home-granted { grid-column: 1 / -1; padding: 0 14px 12px 42px; color: #a7f3d0; font-size: 12px; font-weight: 650; }
    .home-revoke { margin-left: 8px; min-height: 28px; padding: 2px 10px; border: 1px solid rgba(251,113,133,.55); border-radius: 6px; color: #fecdd3; background: transparent; font-size: 12px; font-weight: 650; cursor: pointer; }
    .home-revoke:disabled { opacity: .5; cursor: default; }
    .home-permission-actions { display: flex; align-items: center; gap: 8px; margin-top: 12px; }
    .home-permission-submit { min-height: 40px; padding: 8px 16px; border: 1px solid rgba(52,211,153,.65); border-radius: 8px; color: #d1fae5; background: #065f46; font-size: 13px; font-weight: 650; cursor: pointer; }
    .home-permission-actions .home-copy { justify-self: auto; width: 40px; height: 40px; }
    .home-permission-submit:hover:not(:disabled) { background: #047857; }
    .home-permission-submit:focus-visible { outline: 2px solid #5eead4; outline-offset: 3px; }
    .home-permission-submit:disabled { cursor: default; opacity: .5; }
    .home-copy-status { position: fixed; z-index: 10; inset: auto 16px 16px; max-width: 680px; margin: 0 auto; padding: 10px 12px; border: 1px solid rgba(52,211,153,.6); border-radius: 8px; background: #064e3b; color: #d1fae5; box-shadow: 0 8px 24px rgba(0,0,0,.55); font-size: 12px; }
    .home-copy-fallback { margin: 10px 0; padding: 12px; border: 1px solid rgba(52,211,153,.36); border-radius: 10px; background: rgba(2,44,34,.8); }
    .home-copy-fallback h2 { margin: 0 0 6px; font-size: 13px; }
    .home-copy-fallback p { margin: 0 0 8px; color: #cbd5e1; font-size: 12px; }
    .home-copy-fallback textarea { display: block; width: 100%; padding: 8px; border: 1px solid rgba(52,211,153,.4); border-radius: 6px; background: #03120e; color: #d1fae5; font: inherit; font-size: 12px; resize: vertical; }
    .home-copy-close { margin-top: 9px; padding: 7px 12px; border: 1px solid rgba(52,211,153,.4); border-radius: 7px; background: #064e3b; color: #d1fae5; cursor: pointer; }
    .home-footer { position: relative; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; padding: 13px 16px; min-height: 40px; border-top: 1px solid rgba(2,44,34,.8); background: rgba(1,19,14,.87); font-size: 11px; }
    .home-footer-brand { color: #34d399; }
    .home-footer-brand > span { padding-right: 5px; color: #10b981; }
    .home-footer-state { color: #64748b; letter-spacing: .05em; font-family: Cinzel, Georgia, serif; font-size: 10px; }
    .home-style-title { margin: 0; color: #a7f3d0; font-size: 12px; font-weight: 650; }
    .home-style-current { display: grid; gap: 2px; padding: 10px 12px; border: 1px solid rgba(252,211,77,.35); border-radius: 9px; background: rgba(245,158,11,.07); }
    .home-style-current-label { color: var(--home-gold); font-size: 10px; letter-spacing: .05em; text-transform: uppercase; }
    .home-style-current strong { color: #f1f5f9; font-size: 14px; }
    .home-style-current-summary { color: #94a3b8; font-size: 12px; }
    .home-style-current[data-state="empty"] strong { color: #fcd34d; }
    .home-style-search-label { margin-top: 4px; }
    .home-style-field input[type="search"] { width: 100%; min-height: 44px; padding: 10px 12px; border: 1px solid rgba(52,211,153,.4); border-radius: 9px; background: #07261c; color: #f1f5f9; font-size: 14px; }
    .home-style-field input[type="search"]:focus-visible { outline: 2px solid #5eead4; outline-offset: 2px; }
    .home-style-field input[type="search"]:disabled { opacity: .7; }
    .home-style-list { display: grid; gap: 6px; max-height: 264px; margin: 0; padding: 0; overflow-y: auto; list-style: none; }
    .home-style-option { display: grid; gap: 2px; width: 100%; min-height: 44px; padding: 9px 12px; border: 1px solid var(--home-border); border-radius: 9px; background: var(--home-accent-soft); color: var(--home-text); text-align: left; cursor: pointer; }
    .home-style-option:hover:not(:disabled) { border-color: rgba(52,211,153,.45); }
    .home-style-option:focus-visible { outline: 2px solid #5eead4; outline-offset: 2px; }
    .home-style-option:disabled { cursor: default; opacity: .7; }
    .home-style-option[aria-pressed="true"] { border-color: rgba(252,211,77,.55); background: rgba(245,158,11,.1); }
    .home-style-option-heading { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 14px; font-weight: 650; }
    .home-style-option-summary { color: #94a3b8; font-size: 12px; }
    .home-style-tag { padding: 1px 6px; border: 1px solid currentColor; border-radius: 4px; font-size: 10px; font-weight: 500; line-height: 1.4; }
    .home-style-tag--active { color: #fbbf24; background: rgba(245,158,11,.12); }
    .home-style-tag--preset { color: #5eead4; background: rgba(20,184,166,.12); }
    [hidden] { display: none !important; }
    @media (min-width: 600px) { .home-scroll-content { padding-inline: 22px; } .home-action-groups { max-width: 680px; margin: 0 auto; } .home-header { max-width: 680px; margin: 0 auto; } }
    @media (max-width: 420px) { .home-group-hint { display: none; } .home-group-dao { overflow: hidden; text-overflow: ellipsis; } }
    @media (max-width: 360px) { .home-status-bar { padding-inline: 10px; font-size: 10px; } .home-canon-tag { font-size: 9px; } .home-scroll-content { padding-inline: 12px; } .home-header { gap: 10px; grid-template-columns: 50px minmax(0,1fr); } .home-logo-frame { width: 50px; height: 50px; } .home-logo { width: 40px; height: 40px; } .home-eyebrow { font-size: 10px; letter-spacing: .12em; } .home-header h1 { font-size: 21px; } .home-action { padding-left: 11px; } .home-action-description { font-size: 11px; } }
    @media (prefers-reduced-motion: reduce) { .home-action-row { transition: none; } .home-action-row:active { transform: none; } }
`;
