import { INK, PAPER, PLANE, PLANE_DARK } from './color.ts';

export function buildWidgetCss(fonts: 'bundled' | 'inherit'): string {
  return BASE_CSS + DARK_MODE_CSS + PRODUCT_LIST_CSS + (fonts === 'inherit' ? INHERIT_FONTS_CSS : '');
}

const INHERIT_FONTS_CSS = String.raw`
:host { font-family: inherit; }
.root, .root * { font-family: inherit; }
`;

const DARK_VARS = String.raw`
    --munin-paper: ${INK};
    --munin-paper-deep: ${PLANE_DARK};
    --munin-paper-deeper: #282828;
    --munin-ink: ${PAPER};
    --munin-ink-soft: #E5E5E5;
    --munin-ink-mute: #909090;
    --munin-theme-edge: var(--munin-theme-edge-dark, var(--munin-theme));
    --munin-fill-ring: var(--munin-fill-ring-dark, transparent);
    --munin-verdigris: #62C39C;
    --munin-verdigris-tint: #112B22;
    --munin-success: #4FE2DF;
    --munin-success-tint: #0B2928;
    --munin-nudge-mix: 24%;
    --munin-agent-tint: #1E252C;
    --munin-field-border: rgba(229, 229, 229, 0.45);
    --munin-rule: rgba(229, 229, 229, 0.11);
    --munin-overlay: rgba(255, 255, 255, 0.08);
    --munin-edge: rgba(229, 229, 229, 0.11);
    --munin-head-rule: rgba(229, 229, 229, 0.11);
    --munin-shot: #E5E5E5;
    --munin-shot-blend: normal;
    --munin-shot-filter: brightness(0.9);
    --munin-warn-bg: #292610;
    --munin-warn-fg: #E2D256;
    --munin-danger: #FF5570;
    --munin-shadow-md: 0 2px 6px rgba(0, 0, 0, 0.3), 0 8px 18px rgba(0, 0, 0, 0.3);
    --munin-shadow-lg: 0 6px 14px rgba(0, 0, 0, 0.35), 0 20px 48px rgba(0, 0, 0, 0.45);
    --munin-shadow-xl: 0 12px 28px rgba(0, 0, 0, 0.4), 0 40px 90px rgba(0, 0, 0, 0.55);
`;

const DARK_MODE_CSS = String.raw`
:host([data-scheme='dark']) {
${DARK_VARS}
}
:host([data-scheme='dark']) .root { color-scheme: dark; }
@media (prefers-color-scheme: dark) {
  :host([data-scheme='auto']) {
${DARK_VARS}
  }
  :host([data-scheme='auto']) .root { color-scheme: dark; }
}
`;

const BASE_CSS = String.raw`
:host {
  --munin-theme: #0059DE;
  --munin-theme-fg: ${PAPER};
  --munin-theme-edge: var(--munin-theme-edge-light, var(--munin-theme));
  --munin-fill-ring: var(--munin-fill-ring-light, transparent);

  --munin-chrome: ${INK};
  --munin-chrome-fg: ${PAPER};
  --munin-chrome-success: #4FE2DF;
  --munin-chrome-warn: #E2D256;
  --munin-chrome-danger: #FF5570;
  --munin-chrome-end: #D1002A;
  --munin-chrome-end-hover: #A00020;
  --munin-header: var(--munin-chrome);
  --munin-header-fg: var(--munin-chrome-fg);
  --munin-launcher: var(--munin-chrome);
  --munin-launcher-fg: var(--munin-chrome-fg);

  --munin-paper: ${PAPER};
  --munin-paper-deep: ${PLANE};
  --munin-paper-deeper: #F0F0F0;
  --munin-ink: ${INK};
  --munin-ink-soft: #3D3D3D;
  --munin-ink-mute: #6B6B6B;
  --munin-verdigris: #1B7153;
  --munin-verdigris-tint: #E3F5EC;
  --munin-success: #056A68;
  --munin-success-tint: #E6FCFB;
  --munin-agent-tint: #E2E7ED;
  --munin-field-border: #8A8A8A;

  --munin-r-panel: 0;
  --munin-r-surface: 0;
  --munin-r-field: 0;
  --munin-r-control: 0;
  --munin-r-bubble: 0;
  --munin-r-bubble-tail: 0;
  --munin-r-tag: 0;
  --munin-r-pill: 0;
  --munin-rule: rgba(13, 13, 13, 0.08);
  --munin-overlay: rgba(13, 13, 13, 0.06);
  --munin-edge: rgba(13, 13, 13, 0.08);
  --munin-head-rule: transparent;
  --munin-shot: #FFFFFF;
  --munin-shot-blend: multiply;
  --munin-shot-filter: none;
  --munin-warn-bg: #FBF9E6;
  --munin-warn-fg: #6E6208;
  --munin-danger: #A00020;

  --munin-shadow-md: 0 2px 6px rgba(13, 13, 13, 0.05), 0 8px 18px rgba(13, 13, 13, 0.05);
  --munin-shadow-lg: 0 6px 14px rgba(13, 13, 13, 0.06), 0 20px 48px rgba(13, 13, 13, 0.1);
  --munin-shadow-xl: 0 12px 28px rgba(13, 13, 13, 0.08), 0 40px 90px rgba(13, 13, 13, 0.14);
  --munin-ease: cubic-bezier(0.2, 0.7, 0.25, 1);
  --munin-dur-fast: 160ms;
  --munin-dur-base: 240ms;

  --munin-sans: 'Munin Sans', 'Helvetica Neue', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
  --munin-mono: 'Munin Mono', ui-monospace, 'SF Mono', 'JetBrains Mono', Menlo, Consolas, monospace;

  font-family: var(--munin-sans);
  color: var(--munin-ink);
}

.root {
  position: fixed;
  bottom: 24px;
  z-index: 2147483647;
  font-family: var(--munin-sans);
  font-size: 14.5px;
  line-height: 1.45;
  color: var(--munin-ink);
  color-scheme: light;
  -webkit-font-smoothing: antialiased;
}
.root[data-corners='rounded'] {
  --munin-r-panel: 22px;
  --munin-r-surface: 16px;
  --munin-r-field: 12px;
  --munin-r-control: 999px;
  --munin-r-bubble: 18px;
  --munin-r-bubble-tail: 4px;
  --munin-r-tag: 999px;
  --munin-r-pill: 999px;
}
.root[data-position='bottom-right'] { right: 24px; }
.root[data-position='bottom-left']  { left:  24px; }

button {
  font: inherit;
  cursor: pointer;
  background: none;
  border: 0;
  color: inherit;
  padding: 0;
}

[hidden] { display: none !important; }
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}

:where(button, a, input, textarea):focus-visible {
  outline: 2px solid var(--munin-theme-edge);
  outline-offset: 2px;
}

/* ─── Launcher ───────────────────────────────────────── */
.launcher {
  position: relative;
  width: 60px;
  height: 60px;
  border-radius: var(--munin-r-pill);
  background: var(--munin-launcher);
  color: var(--munin-launcher-fg);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-shadow: var(--munin-shadow-lg);
  transition:
    transform var(--munin-dur-fast) var(--munin-ease),
    box-shadow var(--munin-dur-fast) var(--munin-ease);
}
.launcher:hover { transform: translateY(-2px) scale(1.03); }
.launcher:active { transform: translateY(0) scale(.98); }
.launcher:focus-visible {
  outline: 2px solid var(--munin-launcher);
  outline-offset: 4px;
  box-shadow: 0 0 0 2px var(--munin-launcher-fg), var(--munin-shadow-lg);
}
.launcher svg { width: 26px; height: 26px; fill: none; stroke: currentColor; stroke-width: 2; }

.launcher-badge {
  position: absolute;
  top: -2px;
  right: -2px;
  min-width: 22px;
  height: 22px;
  padding: 0 6px;
  box-sizing: border-box;
  border-radius: 999px;
  background: var(--munin-badge, var(--munin-theme-fill, var(--munin-theme)));
  color: var(--munin-badge-fg, var(--munin-theme-fg));
  font-family: var(--munin-mono);
  font-size: 12px;
  font-weight: 600;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}
.root[data-corners='square'] .launcher-badge { top: -9px; right: -9px; }

.nudge {
  position: absolute;
  bottom: 72px;
  width: 300px;
  max-width: calc(100vw - 48px);
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 8px;
  opacity: 0;
  transform: translateY(8px);
  transition:
    transform var(--munin-dur-base) var(--munin-ease),
    opacity var(--munin-dur-fast) var(--munin-ease);
}
.nudge.open { opacity: 1; transform: translateY(0); }
.root[data-position='bottom-right'] .nudge { right: 0; }
.root[data-position='bottom-left']  .nudge { left: 0; }
.nudge-close {
  width: 32px;
  height: 32px;
  border-radius: var(--munin-r-pill);
  background: var(--munin-paper);
  color: var(--munin-ink);
  box-shadow: var(--munin-shadow-md);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.root[data-position='bottom-right'] .nudge-close { align-self: flex-end; }
.root[data-position='bottom-left']  .nudge-close { align-self: flex-start; }
.nudge-close:hover { background: var(--munin-paper-deep); }
.nudge-close svg { width: 12px; height: 12px; fill: none; stroke: currentColor; stroke-width: 2.25; }
.nudge-message {
  display: block;
  width: 100%;
  text-align: left;
  padding: 14px 16px;
  background: var(--munin-nudge-bg, color-mix(in srgb, var(--munin-theme) var(--munin-nudge-mix, 12%), var(--munin-paper)));
  border-radius: var(--munin-r-bubble);
  box-shadow: var(--munin-shadow-md);
  color: var(--munin-nudge-fg, var(--munin-ink));
  font-size: 14.5px;
  line-height: 1.45;
  word-wrap: break-word;
}
.nudge-form {
  display: flex;
  align-items: center;
  border: 1px solid var(--munin-field-border);
  border-radius: var(--munin-r-control);
  background: var(--munin-paper);
  box-shadow: var(--munin-shadow-md);
  overflow: hidden;
}
.nudge-form:focus-within {
  outline: 2px solid var(--munin-theme-edge);
  outline-offset: 2px;
}
.nudge-input {
  flex: 1;
  min-width: 0;
  border: 0;
  background: transparent;
  padding: 12px 6px 12px 16px;
  font: inherit;
  font-size: 14.5px;
  color: var(--munin-ink);
  outline: none;
}
.nudge-input::placeholder { color: var(--munin-ink-mute); }
.nudge-send {
  flex-shrink: 0;
  width: 34px;
  height: 34px;
  margin: 5px;
  border-radius: var(--munin-r-control);
  background: var(--munin-theme-fill, var(--munin-theme));
  color: var(--munin-theme-fg);
  box-shadow: inset 0 0 0 1.5px var(--munin-fill-ring);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.nudge-send svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 2; }
.nudge-send:hover { background: color-mix(in srgb, var(--munin-theme-fill, var(--munin-theme)) 88%, black); }

/* ─── Panel ──────────────────────────────────────────── */
.panel {
  position: absolute;
  bottom: 0;
  background: var(--munin-paper);
  border-radius: var(--munin-r-panel);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  transform: translateY(20px) scale(.96);
  opacity: 0;
  pointer-events: none;
  transform-origin: bottom right;
  transition:
    transform var(--munin-dur-base) var(--munin-ease),
    opacity var(--munin-dur-fast) var(--munin-ease);
  box-shadow:
    var(--munin-shadow-xl),
    inset 0 0 0 1px var(--munin-edge);
  width: 400px;
  height: 640px;
  max-width: calc(100vw - 48px);
  max-height: calc(100vh - 48px);
}
.root[data-position='bottom-left']  .panel { left: 0;  transform-origin: bottom left;  }
.root[data-position='bottom-right'] .panel { right: 0; transform-origin: bottom right; }
.panel.open {
  transform: translateY(0) scale(1);
  opacity: 1;
  pointer-events: auto;
}
.panel[hidden] { display: none; }
.root[data-size='compact']  .panel { width: 380px; height: 560px; }
.root[data-size='standard'] .panel { width: 400px; height: 640px; }
.root[data-size='generous'] .panel { width: 440px; height: 720px; }

/* ─── Panel head ─────────────────────────────────────── */
.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 16px;
  background: var(--munin-header);
  color: var(--munin-header-fg);
  box-shadow: inset 0 -1px 0 var(--munin-head-rule);
  flex-shrink: 0;
}
.panel-head :focus-visible { outline-color: var(--munin-header-fg); }
.panel-head-left { display: flex; align-items: center; gap: 12px; min-width: 0; }
.panel-head-mark {
  flex-shrink: 0;
  width: 32px; height: 32px;
  border-radius: var(--munin-r-pill);
  background: color-mix(in srgb, var(--munin-header-fg) 10%, transparent);
  display: inline-flex; align-items: center; justify-content: center;
}
.panel-head-mark svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2; }
.panel-head-text { min-width: 0; }
.panel-head-org {
  font-size: 16px;
  font-weight: 600;
  line-height: 1.25;
  letter-spacing: -0.01em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.panel-head-meta {
  margin-top: 2px;
  font-size: 13px;
  font-weight: 500;
  color: color-mix(in srgb, var(--munin-header-fg) 75%, transparent);
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.panel-head-dot {
  width: 6px; height: 6px;
  border-radius: 50%;
  background: var(--munin-chrome-success);
}
.panel-head-right { display: flex; gap: 4px; }
.icon-btn {
  width: 32px; height: 32px;
  border-radius: var(--munin-r-control);
  color: var(--munin-header-fg);
  display: inline-flex; align-items: center; justify-content: center;
}
.icon-btn:hover { background: color-mix(in srgb, var(--munin-header-fg) 10%, transparent); }
.icon-btn svg { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 2; }

/* ─── Status banner ──────────────────────────────────── */
.status {
  padding: 8px 16px;
  background: var(--munin-warn-bg);
  color: var(--munin-warn-fg);
  font-size: 13px;
  font-weight: 500;
}
.status[hidden] { display: none; }

/* ─── Panel body ─────────────────────────────────────── */
.panel-body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.screen {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  animation: munin-enter var(--munin-dur-base) var(--munin-ease);
}
.screen[hidden] { display: none; }

/* ─── Welcome ────────────────────────────────────────── */
.welcome-body {
  padding: 24px 20px 16px;
  overflow-y: auto;
  flex: 1;
  min-height: 0;
}
.welcome-eyebrow {
  font-size: 13px;
  font-weight: 500;
  color: var(--munin-ink-mute);
}
.welcome-h1 {
  font-weight: 600;
  font-size: 26px;
  line-height: 1.15;
  letter-spacing: -0.018em;
  margin: 6px 0 20px;
  color: var(--munin-ink);
}
.welcome-h1 em {
  font-style: var(--munin-greeting-emphasis, normal);
  color: inherit;
}

.cta {
  width: 100%;
  background: var(--munin-ink);
  color: var(--munin-paper);
  border-radius: var(--munin-r-surface);
  padding: 16px 18px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  text-align: left;
  transition: background var(--munin-dur-fast) var(--munin-ease), transform var(--munin-dur-fast) var(--munin-ease);
}
.cta:hover { background: color-mix(in srgb, var(--munin-ink) 88%, var(--munin-paper)); }
.cta:active { transform: scale(.99); }
.cta-label { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.cta-eyebrow {
  font-size: 16px;
  font-weight: 600;
  line-height: 1.3;
  letter-spacing: -0.01em;
}
.cta-sub {
  font-size: 13px;
  color: color-mix(in srgb, var(--munin-paper) 72%, var(--munin-ink));
}
.cta-arrow { flex-shrink: 0; display: inline-flex; }
.cta-arrow svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 2; }

.section-head {
  margin: 24px 0 4px;
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  font-size: 13px;
  font-weight: 500;
  color: var(--munin-ink-mute);
}
.section-meta { font-family: var(--munin-mono); }

.past { list-style: none; padding: 0; margin: 0 -12px 18px; }
.past-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border-radius: var(--munin-r-field);
  background: none;
  width: 100%;
  text-align: left;
  cursor: pointer;
  transition: background var(--munin-dur-fast) var(--munin-ease);
  font: inherit;
  color: inherit;
}
.past-row:hover { background: var(--munin-paper-deep); }
.past-row:focus-visible { outline-offset: -2px; }
.past-text { min-width: 0; flex: 1; }
.past-title {
  font-size: 16px;
  line-height: 1.35;
  color: var(--munin-ink);
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.past-row:hover .past-title { text-decoration: underline; text-underline-offset: 3px; }
.past-preview {
  font-size: 14.5px;
  color: var(--munin-ink-mute);
  margin-top: 1px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.past-meta { display: flex; flex-direction: column; align-items: flex-end; gap: 4px; flex-shrink: 0; }
.past-chevron { flex-shrink: 0; display: inline-flex; margin-left: -4px; color: var(--munin-ink-mute); }
.past-chevron svg { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 2; }
.past-row:hover .past-chevron { color: var(--munin-ink); }
.tag {
  display: inline-block;
  font-size: 13px;
  font-weight: 500;
  line-height: 1.4;
  padding: 1px 9px;
  border-radius: var(--munin-r-tag);
}
.tag::first-letter { text-transform: uppercase; }
.tag-open { background: var(--munin-success-tint); color: var(--munin-success); }
.tag-closed { background: var(--munin-overlay); color: var(--munin-ink-soft); }
.tag-snoozed { background: var(--munin-overlay); color: var(--munin-ink-soft); }
.past-when {
  font-size: 13px;
  color: var(--munin-ink-mute);
}

.empty {
  margin-top: 24px;
  padding: 28px 16px;
  background: var(--munin-paper-deep);
  border-radius: var(--munin-r-surface);
  text-align: center;
  color: var(--munin-ink-soft);
}
.empty-glyph { color: var(--munin-ink-mute); margin-bottom: 10px; display: inline-flex; }
.empty-glyph svg { width: 28px; height: 28px; fill: none; stroke: currentColor; stroke-width: 1.5; }
.empty-title {
  font-size: 16px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--munin-ink);
  margin-bottom: 4px;
}
.empty-sub { font-size: 14.5px; color: var(--munin-ink-mute); }

/* ─── Chat ───────────────────────────────────────────── */
.screen.chat { position: relative; }
.chat-head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--munin-rule);
  flex-shrink: 0;
  background: var(--munin-paper);
}
.back-btn {
  flex-shrink: 0;
  width: 32px; height: 32px;
  border-radius: var(--munin-r-control);
  color: var(--munin-ink-soft);
  display: inline-flex; align-items: center; justify-content: center;
}
.back-btn:hover { background: var(--munin-paper-deep); color: var(--munin-ink); }
.back-btn svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 2; }
.chat-head-text { flex: 1; min-width: 0; }
.chat-title {
  font-size: 16px;
  font-weight: 600;
  letter-spacing: -0.01em;
  line-height: 1.25;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  color: var(--munin-ink);
}
.chat-sub {
  margin-top: 2px;
  font-size: 13px;
  font-weight: 500;
  color: var(--munin-ink-mute);
  line-height: 1.35;
  display: flex;
  align-items: center;
  gap: 7px;
}
.chat-sub-dot {
  flex-shrink: 0;
  width: 6px; height: 6px; border-radius: 50%;
  background: var(--munin-success);
}
.chat-sub-label {
  flex: 1;
  min-width: 0;
  height: 1.35em;
  display: flex;
  flex-wrap: wrap;
  overflow: hidden;
}
.chat-sub-lead {
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.chat-sub-rest { white-space: pre; }
.chat-sub.offline .chat-sub-dot { background: var(--munin-ink-mute); }

.messages {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 18px 18px 8px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  background: var(--munin-paper);
  scroll-behavior: smooth;
}

.msg, .system, .card { animation: munin-enter var(--munin-dur-base) var(--munin-ease); }
@keyframes munin-enter {
  from { opacity: 0; transform: translateY(6px); }
}

.msg { display: flex; flex-direction: column; gap: 5px; max-width: 86%; }
.msg.mine   { align-self: flex-end;   align-items: flex-end;   }
.msg.theirs { align-self: flex-start; align-items: flex-start; }
.msg-head {
  font-size: 13px;
  font-weight: 500;
  color: var(--munin-ink-mute);
  display: flex;
  gap: 5px;
  align-items: baseline;
}
.msg-who { color: var(--munin-ink-soft); font-weight: 600; }
.msg-role { color: var(--munin-ink-mute); }
.msg-t { color: var(--munin-ink-mute); font-size: 13px; }
.msg-t.mine { padding-right: 2px; }

.bubble {
  background: var(--munin-agent-tint);
  color: var(--munin-ink);
  padding: 10px 14px;
  border-radius: var(--munin-r-bubble);
  border-bottom-left-radius: var(--munin-r-bubble-tail);
  font-size: 14.5px;
  line-height: 1.45;
  max-width: 100%;
  word-wrap: break-word;
}
.msg.mine .bubble {
  background: var(--munin-ink);
  color: var(--munin-paper);
  border-bottom-left-radius: var(--munin-r-bubble);
  border-bottom-right-radius: var(--munin-r-bubble-tail);
  white-space: pre-wrap;
}
.msg.human .bubble { background: var(--munin-verdigris-tint); }
.msg.human .msg-who { color: var(--munin-verdigris); }
.bubble p { margin: 0; }
.bubble p + p { margin-top: 8px; }
.bubble ul, .bubble ol { margin: 6px 0 0; padding-left: 20px; }
.bubble li { margin: 2px 0; }
.bubble code {
  font-family: var(--munin-mono);
  font-size: 13px;
  border: 1px solid color-mix(in srgb, currentColor 20%, transparent);
  padding: 0 4px;
  border-radius: 4px;
}
.bubble pre {
  margin: 6px 0 0;
  padding: 8px 10px;
  border: 1px solid color-mix(in srgb, currentColor 20%, transparent);
  border-radius: 8px;
  overflow-x: auto;
  font-family: var(--munin-mono);
  font-size: 13px;
  line-height: 1.4;
  white-space: pre;
}
.bubble pre code {
  border: 0;
  padding: 0;
  font-size: inherit;
}
.bubble a {
  color: currentColor;
  text-decoration: underline;
  text-underline-offset: 2px;
}
.bubble a:focus-visible { outline-color: currentColor; }
.bubble strong { font-weight: 600; }
.bubble em { font-style: italic; }

.bubble.typing { display: inline-flex; gap: 4px; padding: 13px 14px; }
.bubble.typing span {
  width: 6px; height: 6px; border-radius: 50%;
  background: var(--munin-ink-mute);
  animation: munin-blink 1.2s infinite ease-in-out;
}
.bubble.typing span:nth-child(2) { animation-delay: .15s; }
.bubble.typing span:nth-child(3) { animation-delay: .3s; }
@keyframes munin-blink {
  0%, 60%, 100% { opacity: .25; transform: translateY(0); }
  30%           { opacity: 1;   transform: translateY(-3px); }
}

/* System divider — "Pulled in a teammate", "Conversation closed", etc. */
.system {
  display: flex;
  align-items: center;
  gap: 10px;
  align-self: stretch;
  font-size: 13px;
  font-weight: 500;
  color: var(--munin-ink-mute);
  padding: 4px 0;
}
.system-line { flex: 1; height: 1px; background: var(--munin-rule); }
.system-text { text-align: center; }

/* Inline email-save card */
.card {
  align-self: stretch;
  background: var(--munin-paper-deep);
  border-radius: var(--munin-r-surface);
  padding: 14px 16px;
}
.card-eyebrow {
  font-size: 14.5px;
  font-weight: 600;
  color: var(--munin-ink);
}
.card-title {
  font-size: 14.5px;
  line-height: 1.45;
  margin: 2px 0 12px;
  color: var(--munin-ink-soft);
}
.card-form { display: flex; gap: 6px; }
.card-error {
  margin-top: 6px;
  font-size: 13px;
  font-weight: 500;
  color: var(--munin-danger);
}
.card-form input {
  flex: 1;
  min-width: 0;
  border: 1px solid var(--munin-field-border);
  background: var(--munin-paper);
  border-radius: var(--munin-r-field);
  padding: 9px 12px;
  font: inherit;
  font-size: 14.5px;
  color: var(--munin-ink);
  outline: none;
}
.card-form input::placeholder { color: var(--munin-ink-mute); }
.card-form input:focus {
  outline: 2px solid var(--munin-theme-edge);
  outline-offset: -1px;
}
.card-form button {
  flex-shrink: 0;
  background: var(--munin-ink);
  color: var(--munin-paper);
  border-radius: var(--munin-r-control);
  padding: 0 16px;
  font-size: 14.5px;
  font-weight: 500;
  transition: background var(--munin-dur-fast) var(--munin-ease);
}
.card-form button:hover { background: color-mix(in srgb, var(--munin-ink) 88%, var(--munin-paper)); }
.card-skip {
  margin-top: 10px;
  font-size: 13px;
  font-weight: 500;
  color: var(--munin-ink-mute);
}
.card-skip:hover { color: var(--munin-ink); text-decoration: underline; text-underline-offset: 3px; }
.card-done .card-eyebrow { color: var(--munin-success); }
.card-done .card-title { margin-bottom: 0; }
.card-done .card-title strong { color: var(--munin-ink); font-weight: 600; }

/* ─── Composer ───────────────────────────────────────── */
.composer {
  display: flex;
  align-items: stretch;
  gap: 8px;
  padding: 12px 14px;
  border-top: 1px solid var(--munin-rule);
  background: var(--munin-paper);
  flex-shrink: 0;
}
.composer textarea {
  flex: 1;
  box-sizing: border-box;
  border: 1px solid var(--munin-field-border);
  background: var(--munin-paper);
  border-radius: var(--munin-r-field);
  padding: 10px 14px;
  font: inherit;
  font-size: 14.5px;
  line-height: 1.4;
  color: var(--munin-ink);
  resize: none;
  outline: none;
  max-height: 110px;
  overflow-y: auto;
  min-height: 56px;
}
.composer textarea::placeholder { color: var(--munin-ink-mute); }
.composer textarea:focus {
  outline: 2px solid var(--munin-theme-edge);
  outline-offset: -1px;
}
.composer-row {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  justify-content: flex-end;
  gap: 4px;
}
.send {
  width: 38px;
  height: 38px;
  border-radius: var(--munin-r-control);
  color: var(--munin-ink-mute);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--munin-paper-deep);
  transition: background var(--munin-dur-fast) var(--munin-ease), color var(--munin-dur-fast) var(--munin-ease);
}
.send:hover:not(:disabled) { background: var(--munin-paper-deeper); color: var(--munin-ink); }
.send:disabled { cursor: not-allowed; }
.send.active {
  background: var(--munin-theme-fill, var(--munin-theme));
  color: var(--munin-theme-fg);
  box-shadow: inset 0 0 0 1.5px var(--munin-fill-ring);
}
.send.active:hover:not(:disabled) {
  background: color-mix(in srgb, var(--munin-theme-fill, var(--munin-theme)) 88%, black);
  color: var(--munin-theme-fg);
}
.send svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 2; }

/* ─── Voice — header trigger pill ────────────────────── */
.voice-trigger {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border-radius: var(--munin-r-control);
  padding: 7px 12px 7px 10px;
  color: var(--munin-ink-soft);
  background: var(--munin-paper-deep);
  font-size: 13px;
  font-weight: 500;
  transition: background var(--munin-dur-fast) var(--munin-ease), color var(--munin-dur-fast) var(--munin-ease);
}
.voice-trigger:hover { color: var(--munin-ink); background: var(--munin-paper-deeper); }
.voice-trigger:disabled { opacity: 0.55; cursor: not-allowed; }
.voice-trigger svg { width: 13px; height: 13px; fill: none; stroke: currentColor; stroke-width: 2; }
.voice-trigger[hidden] { display: none; }

/* ─── Voice — minimized banner above messages ────────── */
.voice-banner {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  background: var(--munin-chrome);
  color: var(--munin-chrome-fg);
  border: 0;
  padding: 10px 16px;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  flex-shrink: 0;
  text-align: left;
  box-shadow: inset 0 -1px 0 var(--munin-head-rule);
  transition: background var(--munin-dur-fast) var(--munin-ease);
}
.voice-banner:hover { background: color-mix(in srgb, var(--munin-chrome) 88%, var(--munin-chrome-fg)); }
.voice-banner:focus-visible { outline-color: var(--munin-chrome-fg); outline-offset: -3px; }
.voice-banner[hidden] { display: none; }
.voice-banner-left { display: inline-flex; align-items: center; gap: 8px; }
.voice-banner-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--munin-chrome-success);
  animation: voice-blink 1.4s ease-in-out infinite;
}
.voice-banner[data-muted='true'] .voice-banner-dot {
  background: var(--munin-chrome-warn);
  animation: none;
}
.voice-banner[data-state='error'] .voice-banner-dot { background: var(--munin-chrome-danger); animation: none; }
.voice-banner-timer { font-family: var(--munin-mono); color: var(--munin-chrome-fg); font-variant-numeric: tabular-nums; }
.voice-banner-muted-tag {
  margin-left: 6px;
  color: var(--munin-chrome-warn);
}
.voice-banner-muted-tag[hidden] { display: none; }
.voice-banner-right {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: color-mix(in srgb, var(--munin-chrome-fg) 65%, transparent);
}
.voice-banner-right svg { width: 13px; height: 13px; fill: none; stroke: currentColor; stroke-width: 2; }

/* ─── Voice — full-overlay call screen ───────────────── */
.voice-call {
  position: absolute;
  inset: 0;
  background: var(--munin-chrome);
  color: var(--munin-chrome-fg);
  display: flex;
  flex-direction: column;
  z-index: 5;
}
.voice-call[hidden] { display: none; }
.voice-call :focus-visible { outline-color: var(--munin-chrome-fg); }
.voice-call-min {
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin: 12px 0 0 12px;
  color: color-mix(in srgb, var(--munin-chrome-fg) 70%, transparent);
  font-size: 13px;
  font-weight: 500;
  padding: 8px 12px;
  border-radius: var(--munin-r-control);
  background: transparent;
}
.voice-call-min svg { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 2; }
.voice-call-min:hover { color: var(--munin-chrome-fg); background: color-mix(in srgb, var(--munin-chrome-fg) 10%, transparent); }
.voice-call-stage {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  padding: 12px 24px 24px;
  text-align: center;
}
.voice-call-avatar {
  position: relative;
  width: 96px;
  height: 96px;
  border-radius: 50%;
  background: color-mix(in srgb, var(--munin-chrome-fg) 8%, transparent);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 6px;
  color: var(--munin-chrome-fg);
}
.voice-call-avatar svg { width: 48px; height: 48px; fill: none; stroke: currentColor; stroke-width: 1.8; }
.voice-call-avatar.initials {
  font-size: 26px;
  font-weight: 600;
  letter-spacing: -0.01em;
}
.voice-call-avatar.pulsing::before,
.voice-call-avatar.pulsing::after {
  content: '';
  position: absolute;
  inset: -1px;
  border-radius: 50%;
  border: 1px solid color-mix(in srgb, var(--munin-chrome-fg) 22%, transparent);
  animation: voice-callpulse 2s ease-out infinite;
  pointer-events: none;
}
.voice-call-avatar.pulsing::after { animation-delay: 1s; }
.voice-call-name {
  font-size: 26px;
  font-weight: 600;
  letter-spacing: -0.018em;
  line-height: 1.15;
}
.voice-call-status {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 500;
  color: color-mix(in srgb, var(--munin-chrome-fg) 75%, transparent);
}
.voice-call-status .voice-call-sep { color: color-mix(in srgb, var(--munin-chrome-fg) 45%, transparent); }
.voice-call-status .voice-call-timer { font-family: var(--munin-mono); color: var(--munin-chrome-fg); font-variant-numeric: tabular-nums; }
.voice-call-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--munin-chrome-success);
}
.voice-call-dot.blink { animation: voice-blink 1.4s ease-in-out infinite; }
.voice-call[data-state='error'] .voice-call-dot { background: var(--munin-chrome-danger); animation: none; }
.voice-call-hint {
  max-width: 260px;
  margin-top: 6px;
  font-size: 13px;
  line-height: 1.45;
  color: color-mix(in srgb, var(--munin-chrome-fg) 65%, transparent);
}
.voice-call-controls {
  display: flex;
  justify-content: center;
  gap: 12px;
  padding: 18px 18px 26px;
}
.voice-call-btn {
  flex: 0 1 110px;
  background: color-mix(in srgb, var(--munin-chrome-fg) 10%, transparent);
  color: var(--munin-chrome-fg);
  border-radius: var(--munin-r-surface);
  padding: 14px 8px 12px;
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  font-weight: 500;
  transition: background var(--munin-dur-fast) var(--munin-ease);
}
.voice-call-btn:hover { background: color-mix(in srgb, var(--munin-chrome-fg) 16%, transparent); }
.voice-call-btn.on { background: color-mix(in srgb, var(--munin-chrome-fg) 24%, transparent); }
.voice-call-btn svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 1.8; }
.voice-call-btn-end {
  background: var(--munin-chrome-end);
  color: var(--munin-chrome-fg);
}
.voice-call-btn-end:hover { background: var(--munin-chrome-end-hover); }

@keyframes voice-blink {
  0%, 100% { opacity: 0.3; }
  50%      { opacity: 1; }
}
@keyframes voice-callpulse {
  0%   { transform: scale(1);   opacity: 1; }
  100% { transform: scale(1.9); opacity: 0; }
}

/* ─── Footer credit ──────────────────────────────────── */
.footer-credit {
  padding: 8px 16px 10px;
  font-size: 13px;
  color: var(--munin-ink-mute);
  text-align: center;
  border-top: 1px solid var(--munin-rule);
  background: var(--munin-paper);
  flex-shrink: 0;
}
.footer-credit strong { color: var(--munin-ink-soft); font-weight: 600; }
.footer-credit a { color: inherit; text-decoration: none; }
.footer-credit a:hover { color: var(--munin-ink); }
.footer-credit a:hover strong { color: var(--munin-ink); text-decoration: underline; text-underline-offset: 2px; }
.composer textarea:disabled { opacity: 0.55; cursor: not-allowed; }

/* ─── Responsive + reduced motion ────────────────────── */
@media (max-width: 600px) {
  .root { bottom: 16px; }
  .root[data-position='bottom-right'] { right: 16px; }
  .root[data-position='bottom-left']  { left:  16px; }
  .nudge { max-width: calc(100vw - 32px); }
  .nudge-form { display: none; }

  .root[data-size] .panel {
    position: fixed;
    inset: 0;
    width: 100vw;
    height: 100vh;
    height: 100dvh;
    max-width: none;
    max-height: none;
    border-radius: 0;
    transform-origin: bottom center;
  }
  .panel-head { padding-top: calc(14px + env(safe-area-inset-top)); }
  .composer { padding-bottom: calc(12px + env(safe-area-inset-bottom)); }
  .voice-call { padding-top: env(safe-area-inset-top); }
  .voice-call-controls { padding-bottom: calc(26px + env(safe-area-inset-bottom)); }
}

@media (min-width: 601px) and (max-height: 480px) {
  .root[data-size] .panel {
    position: fixed;
    top: 0;
    bottom: 0;
    height: auto;
    max-height: none;
    border-radius: 0;
  }
}

@media (hover: none) and (pointer: coarse) {
  .composer textarea,
  .card-form input,
  .nudge-input { font-size: 16px; }
  .icon-btn,
  .back-btn { width: 44px; height: 44px; margin: -6px; }
  .nudge-close,
  .lightbox-close { width: 44px; height: 44px; }
  .card-form button { min-height: 44px; }
  .card-skip { padding: 8px 0; margin-top: 2px; }
}

@media (prefers-reduced-motion: reduce) {
  .launcher,
  .panel,
  .nudge,
  .cta,
  .past-row,
  .send,
  .attach,
  .voice-trigger,
  .voice-banner,
  .voice-call-btn,
  .card-form button { transition: none; }
  .screen,
  .msg,
  .system,
  .card,
  .bubble.typing span,
  .voice-banner-dot,
  .voice-call-dot.blink,
  .voice-call-avatar.pulsing::before,
  .voice-call-avatar.pulsing::after { animation: none; }
  .bubble.typing span { opacity: 0.6; }
  .messages { scroll-behavior: auto; }
}
`;

const PRODUCT_LIST_CSS = String.raw`
.msg.has-app { max-width: 100%; align-self: stretch; }
.msg.has-app .bubble { max-width: 86%; }

.verify {
  display: inline-flex;
  align-items: center;
  align-self: flex-start;
  gap: 8px;
  max-width: 100%;
  min-height: 44px;
  box-sizing: border-box;
  padding: 10px 16px;
  border-radius: var(--munin-r-surface);
  background: var(--munin-ink);
  color: var(--munin-paper);
  font-size: 15px;
  font-weight: 600;
  line-height: 1.3;
  text-decoration: none;
  transition: background var(--munin-dur-fast) var(--munin-ease);
}
.verify:hover { background: color-mix(in srgb, var(--munin-ink) 88%, var(--munin-paper)); }
.verify:focus-visible { outline: 2px solid var(--munin-theme-edge); outline-offset: 2px; }
.verify .pcard-arrow { margin-top: 0; stroke: currentColor; }

.plist-rail {
  width: 100%;
  display: flex;
  gap: 10px;
  overflow-x: auto;
  scroll-snap-type: x proximity;
  scroll-padding-inline: 18px;
  margin: 0 -18px;
  padding: 5px 18px;
  scrollbar-width: none;
  -webkit-overflow-scrolling: touch;
}
.plist-rail::-webkit-scrollbar { display: none; }

.pcard {
  flex: 0 0 144px;
  display: flex;
  flex-direction: column;
  scroll-snap-align: start;
  border-radius: var(--munin-r-surface);
  background: var(--munin-paper-deep);
  overflow: hidden;
  isolation: isolate;
  color: inherit;
  text-decoration: none;
}
a.pcard { cursor: pointer; transition: background var(--munin-dur-fast) var(--munin-ease); }
a.pcard:hover { background: var(--munin-paper-deeper); }
a.pcard:focus-visible { outline: 2px solid var(--munin-theme-edge); outline-offset: 2px; }

.pcard-media {
  position: relative;
  display: block;
}

.pcard-shot {
  display: block;
  width: 100%;
  aspect-ratio: 1 / 1;
  object-fit: contain;
  background: var(--munin-shot);
  mix-blend-mode: var(--munin-shot-blend);
  filter: var(--munin-shot-filter);
}
.pcard-shot-empty {
  mix-blend-mode: normal;
  filter: none;
  background: var(--munin-paper-deep);
  background-image: repeating-linear-gradient(
    -45deg,
    var(--munin-paper-deep),
    var(--munin-paper-deep) 6px,
    var(--munin-paper-deeper) 6px,
    var(--munin-paper-deeper) 7px
  );
}

.pcard-price {
  position: absolute;
  left: 7px;
  bottom: 7px;
  max-width: calc(100% - 14px);
  box-sizing: border-box;
  padding: 1px 8px;
  border-radius: var(--munin-r-pill);
  background: ${PAPER};
  box-shadow: 0 0 0 1px color-mix(in srgb, ${INK} 12%, transparent), 0 1px 2px color-mix(in srgb, ${INK} 14%, transparent);
  font-family: var(--munin-mono);
  font-size: 13px;
  font-weight: 500;
  line-height: 1.4;
  color: ${INK};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.pcard-body {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 6px;
  padding: 9px 10px 11px;
}
.pcard-name {
  min-width: 0;
  font-size: 13px;
  line-height: 1.35;
  font-weight: 500;
  color: var(--munin-ink);
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 3;
  line-clamp: 3;
  overflow: hidden;
  overflow-wrap: anywhere;
}
.pcard-arrow {
  flex: 0 0 14px;
  width: 14px;
  height: 14px;
  margin-top: 2px;
  fill: none;
  stroke: var(--munin-ink-mute);
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition: transform var(--munin-dur-fast) var(--munin-ease), stroke var(--munin-dur-fast) var(--munin-ease);
}
a.pcard:hover .pcard-arrow,
a.pcard:focus-visible .pcard-arrow {
  stroke: var(--munin-ink);
  transform: translate(1.5px, -1.5px);
}

@media (prefers-reduced-motion: reduce) {
  a.pcard, .pcard-arrow, .verify { transition: none; }
}

.composer-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.composer-main textarea { flex: 1; }

.composer-note {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  line-height: 1.35;
  font-weight: 500;
  color: var(--munin-danger);
  padding: 0 2px;
}
.composer-note-dot {
  width: 5px;
  height: 5px;
  flex: 0 0 auto;
  border-radius: 50%;
  background: currentColor;
}
.composer-note-text {
  flex: 1 1 auto;
  min-width: 0;
}

.composer-atts {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 0 2px;
}

.att-chip {
  position: relative;
  width: 44px;
  height: 44px;
  border-radius: var(--munin-r-field);
  border: 1px solid var(--munin-rule);
  overflow: hidden;
  background: var(--munin-shot);
  flex: 0 0 auto;
}
.att-chip-shot { display: block; width: 100%; height: 100%; object-fit: cover; }
.att-chip-uploading .att-chip-shot { opacity: 0.5; }
.att-chip-error { border-color: var(--munin-danger); }
.att-chip-error .att-chip-shot { opacity: 0.4; }

.att-chip-badge {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--munin-mono);
  font-size: 13px;
  color: ${INK};
  pointer-events: none;
}
.att-chip-error .att-chip-badge { color: var(--munin-danger); }
.att-chip-retry {
  border: none;
  padding: 0;
  background: transparent;
  cursor: pointer;
  pointer-events: auto;
}
.att-chip-retry:focus-visible { outline: 2px solid var(--munin-danger); outline-offset: -2px; }
.att-chip-retry svg {
  width: 18px;
  height: 18px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2.25;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.att-chip-drop {
  position: absolute;
  top: 0;
  right: 0;
  width: 24px;
  height: 24px;
  padding: 0;
  border: none;
  border-radius: var(--munin-r-field);
  background: color-mix(in srgb, var(--munin-paper) 90%, transparent);
  color: var(--munin-ink-soft);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.att-chip-drop:focus-visible { outline-offset: -2px; }
.att-chip-drop svg {
  width: 12px;
  height: 12px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.attach {
  width: 38px;
  height: 38px;
  border-radius: var(--munin-r-control);
  color: var(--munin-ink-mute);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--munin-paper-deep);
  transition: background var(--munin-dur-fast) var(--munin-ease), color var(--munin-dur-fast) var(--munin-ease);
}
.attach:hover:not(:disabled) { background: var(--munin-paper-deeper); color: var(--munin-ink); }
.attach:disabled { opacity: 0.55; cursor: not-allowed; }
.attach svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 2; }

.drop-hint {
  position: absolute;
  inset: 0;
  z-index: 4;
  display: flex;
  align-items: center;
  justify-content: center;
  background: color-mix(in srgb, var(--munin-paper) 88%, transparent);
  pointer-events: none;
}
.drop-hint span {
  border: 1px dashed var(--munin-field-border);
  border-radius: var(--munin-r-surface);
  padding: 12px 18px;
  font-size: 14.5px;
  font-weight: 500;
  color: var(--munin-ink-soft);
  background: var(--munin-paper);
}

.msg-atts {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  max-width: 100%;
}
.msg.mine .msg-atts { justify-content: flex-end; }

.msg-att {
  padding: 0;
  border: 1px solid var(--munin-rule);
  border-radius: var(--munin-r-surface);
  overflow: hidden;
  background: var(--munin-shot);
  max-width: 180px;
  display: inline-flex;
}
.msg-att img { display: block; max-width: 100%; height: auto; max-height: 180px; object-fit: cover; }
.msg-att-gone {
  padding: 10px 12px;
  border: 0;
  font-size: 13px;
  color: var(--munin-ink-mute);
  background: var(--munin-paper-deep);
  align-items: center;
}

.lightbox {
  position: absolute;
  inset: 0;
  z-index: 6;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: color-mix(in srgb, ${INK} 88%, transparent);
}
.lightbox :focus-visible { outline-color: ${PAPER}; }
.lightbox-img {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
  border-radius: var(--munin-r-surface);
}
.lightbox-close {
  position: absolute;
  top: 10px;
  right: 10px;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: color-mix(in srgb, ${PAPER} 14%, transparent);
  color: ${PAPER};
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.lightbox-close:hover { background: color-mix(in srgb, ${PAPER} 24%, transparent); }
.lightbox-close svg { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 2; }
`;
