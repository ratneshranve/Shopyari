// Full-screen loading screen shown while switching between the Food and
// Quick Commerce storefronts. A tilted "menu" card floats in the centre with a
// progress stroke running around its border, and a "SWITCHING TO …" caption
// underneath. Implemented as a plain DOM overlay outside React so it works
// regardless of router type or which module tree the trigger button lives in;
// the route swap happens underneath while the overlay is fully visible.

const FADE_IN_MS = 180;
const NAVIGATE_AFTER_MS = 260;
const MIN_VISIBLE_MS = 1200;
const FADE_OUT_MS = 260;

const OVERLAY_ID = "mode-switch-overlay";
const STYLE_ID = "mode-switch-overlay-styles";

const MODES = {
  "to-food": {
    accent: "#E53935",
    title: "RESTAURANT",
    subtitle: "MENU",
    rows: ["Breakfast", "Mains", "Salads"],
    caption: ["SWITCHING TO", "FOOD"],
  },
  "to-quick": {
    accent: "#FE5502",
    title: "QUICK MART",
    subtitle: "ESSENTIALS",
    rows: ["Fruits & Veg", "Dairy & Bread", "Snacks"],
    caption: ["SWITCHING TO", "QUICK COMMERCE"],
  },
};

const STYLES = `
#${OVERLAY_ID} {
  position: fixed; inset: 0; z-index: 999999;
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  background: #ffffff; opacity: 0; transition: opacity ${FADE_IN_MS}ms ease;
  font-family: Inter, system-ui, -apple-system, sans-serif;
}
#${OVERLAY_ID}.is-visible { opacity: 1; }
#${OVERLAY_ID}.is-leaving { opacity: 0; transition: opacity ${FADE_OUT_MS}ms ease; }
#${OVERLAY_ID} .msw-card-wrap {
  position: relative; width: 150px; height: 200px;
  animation: msw-float 1.6s ease-in-out infinite;
}
#${OVERLAY_ID} .msw-card {
  position: absolute; inset: 0; border-radius: 26px; background: #ffffff;
  box-shadow: 0 24px 50px rgba(15, 23, 42, 0.14), 0 4px 12px rgba(15, 23, 42, 0.06);
  padding: 20px 16px 14px; box-sizing: border-box; overflow: hidden;
}
#${OVERLAY_ID} .msw-stroke { position: absolute; inset: -3px; width: calc(100% + 6px); height: calc(100% + 6px); overflow: visible; }
#${OVERLAY_ID} .msw-stroke rect {
  fill: none; stroke-width: 4; stroke-linecap: round;
  stroke-dasharray: 120 600; animation: msw-run 1.3s linear infinite;
}
#${OVERLAY_ID} .msw-title { text-align: center; font-family: Georgia, 'Times New Roman', serif; font-weight: 700; font-size: 13px; letter-spacing: 0.08em; color: #111827; }
#${OVERLAY_ID} .msw-rule { height: 1px; background: #111827; margin: 3px 6px 2px; }
#${OVERLAY_ID} .msw-sub { text-align: center; font-size: 7px; letter-spacing: 0.3em; color: #64748b; margin-bottom: 10px; }
#${OVERLAY_ID} .msw-row { margin-bottom: 11px; display: flex; align-items: flex-start; gap: 8px; }
#${OVERLAY_ID} .msw-row-body { flex: 1; min-width: 0; }
#${OVERLAY_ID} .msw-row-name { font-size: 9px; font-weight: 600; color: #1f2937; margin-bottom: 4px; white-space: nowrap; }
#${OVERLAY_ID} .msw-line { height: 3px; border-radius: 3px; background: #e5e7eb; margin-bottom: 3px; animation: msw-shimmer 1.2s ease-in-out infinite; }
#${OVERLAY_ID} .msw-dot {
  width: 18px; height: 18px; border-radius: 999px; background: #ffffff; flex-shrink: 0; margin-top: 4px;
  box-shadow: 0 2px 6px rgba(15, 23, 42, 0.14);
}
#${OVERLAY_ID} .msw-caption {
  margin-top: 44px; text-align: center; font-weight: 800; font-size: 22px; line-height: 1.2;
  letter-spacing: 0.01em; opacity: 0; transform: translateY(8px);
  animation: msw-rise 320ms ease forwards 120ms;
}
@keyframes msw-float {
  0%, 100% { transform: rotate(-8deg) translateY(0); }
  50% { transform: rotate(-6deg) translateY(-8px); }
}
@keyframes msw-run { to { stroke-dashoffset: -720; } }
@keyframes msw-shimmer { 0%, 100% { opacity: 1; } 50% { opacity: 0.55; } }
@keyframes msw-rise { to { opacity: 1; transform: translateY(0); } }
@media (prefers-reduced-motion: reduce) {
  #${OVERLAY_ID} .msw-card-wrap, #${OVERLAY_ID} .msw-stroke rect, #${OVERLAY_ID} .msw-line { animation: none; }
  #${OVERLAY_ID} .msw-card-wrap { transform: rotate(-8deg); }
}
`;

function ensureStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = STYLES;
  document.head.appendChild(style);
}

function buildOverlay(mode) {
  const overlay = document.createElement("div");
  overlay.id = OVERLAY_ID;
  overlay.setAttribute("role", "status");
  overlay.setAttribute("aria-live", "polite");

  const rowsHtml = mode.rows
    .map(
      (name, idx) => `
        <div class="msw-row">
          <div class="msw-row-body">
            <div class="msw-row-name">${name}</div>
            <div class="msw-line" style="width: 92%; animation-delay: ${idx * 0.15}s"></div>
            <div class="msw-line" style="width: 70%; animation-delay: ${idx * 0.15 + 0.1}s"></div>
            ${idx < 2 ? `<div class="msw-line" style="width: 55%; animation-delay: ${idx * 0.15 + 0.2}s"></div>` : ""}
          </div>
          <div class="msw-dot"></div>
        </div>`,
    )
    .join("");

  // Static, trusted markup only (no user input is interpolated).
  overlay.innerHTML = `
    <div class="msw-card-wrap">
      <div class="msw-card">
        <div class="msw-title">${mode.title}</div>
        <div class="msw-rule"></div>
        <div class="msw-sub">${mode.subtitle}</div>
        ${rowsHtml}
      </div>
      <svg class="msw-stroke" viewBox="0 0 156 206" preserveAspectRatio="none" aria-hidden="true">
        <rect x="2" y="2" width="152" height="202" rx="28" ry="28" stroke="${mode.accent}" />
      </svg>
    </div>
    <div class="msw-caption" style="color: ${mode.accent}">
      ${mode.caption[0]}<br />${mode.caption[1]}
    </div>
  `;
  return overlay;
}

export function navigateWithModeTransition(navigate, path, direction) {
  if (typeof document === "undefined") {
    navigate(path);
    return;
  }

  // Ignore repeated taps while a switch is already in progress.
  if (document.getElementById(OVERLAY_ID)) return;

  const mode = MODES[direction] || MODES["to-quick"];
  ensureStyles();
  const overlay = buildOverlay(mode);
  document.body.appendChild(overlay);

  // Commit the initial (transparent) state before fading in.
  overlay.getBoundingClientRect();
  requestAnimationFrame(() => overlay.classList.add("is-visible"));

  const startedAt = Date.now();

  window.setTimeout(() => {
    navigate(path);

    const remaining = Math.max(0, MIN_VISIBLE_MS - (Date.now() - startedAt));
    window.setTimeout(() => {
      overlay.classList.add("is-leaving");
      window.setTimeout(() => overlay.remove(), FADE_OUT_MS + 40);
    }, remaining);
  }, NAVIGATE_AFTER_MS);
}
