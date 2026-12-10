export const WIDGET_END_USER_BODY_MAX_CHARS = 1_000;
export const WIDGET_END_USER_BODY_HTML_MAX_CHARS = 4_000;
export const NUDGE_TEXT_MAX_CHARS = 280;
export const NUDGE_DELAY_MAX_SECONDS = 3_600;

const VALID_POSITIONS = ['bottom-right', 'bottom-left'] as const;
type Position = (typeof VALID_POSITIONS)[number];

const VALID_SIZES = ['compact', 'standard', 'generous'] as const;
type Size = (typeof VALID_SIZES)[number];

const VALID_FONTS = ['bundled', 'inherit'] as const;
type Fonts = (typeof VALID_FONTS)[number];

const VALID_COLOR_SCHEMES = ['auto', 'light', 'dark'] as const;
type ColorScheme = (typeof VALID_COLOR_SCHEMES)[number];

const VALID_CORNERS = ['square', 'rounded'] as const;
type Corners = (typeof VALID_CORNERS)[number];

const HEX64 = /^[0-9a-f]{64}$/i;
const HEX_COLOR = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const VISITOR_META_MAX_BYTES = 4 * 1024;

export interface WidgetVisitor {
  name?: string;
  email?: string;
  metadata?: Record<string, string | number | boolean>;
}

export interface WidgetConfig {
  host: string;
  widgetKey: string;
  channelId: string;
  externalId?: string;
  userHash?: string;
  verifiedEmail?: string;
  themeColor: string;
  launcherColor?: string;
  launcherIconColor?: string;
  headerColor?: string;
  position: Position;
  greeting: string | null;
  title: string | null;
  eyebrow: string | null;
  locale: string | null;
  size: Size;
  fonts: Fonts;
  corners: Corners;
  colorScheme: ColorScheme;
  showHistory: boolean;
  nudge: string | null;
  nudgeDelayMs: number;
  nudgeColor?: string;
  visitor?: WidgetVisitor;
  cookieDomain?: string;
}

export interface ParseError {
  attr: string;
  message: string;
}

export type ParseResult =
  | { ok: true; config: WidgetConfig; warnings: ParseError[] }
  | { ok: false; errors: ParseError[]; warnings: ParseError[] };

const DEFAULTS = {
  themeColor: '#0059DE',
  position: 'bottom-right' as Position,
  size: 'standard' as Size,
  fonts: 'bundled' as Fonts,
  corners: 'rounded' as Corners,
  colorScheme: 'auto' as ColorScheme,
  showHistory: true,
  nudgeDelaySeconds: 8,
};

export function parseConfig(scriptEl: HTMLElement): ParseResult {
  const errors: ParseError[] = [];
  const warnings: ParseError[] = [];

  const host = req(scriptEl, 'data-munin-host', errors);
  const widgetKey = req(scriptEl, 'data-widget-key', errors);
  const channelId = req(scriptEl, 'data-channel-id', errors);

  const externalId = scriptEl.getAttribute('data-external-id') ?? undefined;
  const userHash = scriptEl.getAttribute('data-user-hash') ?? undefined;
  if ((externalId && !userHash) || (userHash && !externalId)) {
    errors.push({
      attr: 'data-external-id+data-user-hash',
      message: 'both data-external-id and data-user-hash must be set together',
    });
  }
  const verifiedEmail = scriptEl.getAttribute('data-verified-email') ?? undefined;
  if (verifiedEmail && !externalId) {
    errors.push({
      attr: 'data-verified-email',
      message: 'requires data-external-id and data-user-hash, signed over the email',
    });
  }
  if (userHash && !HEX64.test(userHash)) {
    errors.push({
      attr: 'data-user-hash',
      message: 'must be a 64-char hex sha256 digest',
    });
  }

  const themeColor = optColor(scriptEl, 'data-munin-theme-color', warnings) ?? DEFAULTS.themeColor;
  const launcherColor = optColor(scriptEl, 'data-munin-launcher-color', warnings);
  const launcherIconColor = optColor(scriptEl, 'data-munin-launcher-icon-color', warnings);
  const headerColor = optColor(scriptEl, 'data-munin-header-color', warnings);
  const position = optPosition(scriptEl, warnings) ?? DEFAULTS.position;
  const greeting = scriptEl.getAttribute('data-munin-greeting');
  const title =
    scriptEl.getAttribute('data-munin-org-name') ?? scriptEl.getAttribute('data-munin-title');
  const eyebrow = scriptEl.getAttribute('data-munin-eyebrow');
  const locale = scriptEl.getAttribute('data-munin-locale');
  const size = optEnum(scriptEl, 'data-munin-size', VALID_SIZES, warnings) ?? DEFAULTS.size;
  const fonts = optEnum(scriptEl, 'data-munin-fonts', VALID_FONTS, warnings) ?? DEFAULTS.fonts;
  const corners =
    optEnum(scriptEl, 'data-munin-corners', VALID_CORNERS, warnings) ?? DEFAULTS.corners;
  const colorScheme =
    optEnum(scriptEl, 'data-munin-color-scheme', VALID_COLOR_SCHEMES, warnings) ??
    DEFAULTS.colorScheme;
  const showHistory =
    optBool(scriptEl, 'data-munin-show-history', warnings) ?? DEFAULTS.showHistory;
  const nudge = parseNudge(scriptEl);
  const nudgeColor = optColor(scriptEl, 'data-munin-nudge-color', warnings);
  const nudgeDelayMs =
    (optSeconds(scriptEl, 'data-munin-nudge-delay', NUDGE_DELAY_MAX_SECONDS, warnings) ??
      DEFAULTS.nudgeDelaySeconds) * 1000;

  const visitor = parseVisitor(scriptEl, warnings);
  const cookieDomain = optCookieDomain(scriptEl, warnings);

  if (errors.length > 0) {
    return { ok: false, errors, warnings };
  }

  return {
    ok: true,
    warnings,
    config: {
      host: stripTrailingSlash(host!),
      widgetKey: widgetKey!,
      channelId: channelId!,
      externalId,
      userHash,
      verifiedEmail,
      themeColor,
      launcherColor,
      launcherIconColor,
      headerColor,
      position,
      greeting,
      title,
      eyebrow,
      locale,
      size,
      fonts,
      corners,
      colorScheme,
      showHistory,
      nudge,
      nudgeDelayMs,
      nudgeColor,
      visitor,
      cookieDomain,
    },
  };
}

function req(el: HTMLElement, attr: string, errors: ParseError[]): string | null {
  const v = el.getAttribute(attr);
  if (!v || v.trim().length === 0) {
    errors.push({ attr, message: `${attr} is required` });
    return null;
  }
  return v.trim();
}

function optColor(el: HTMLElement, attr: string, warnings: ParseError[]): string | undefined {
  const v = el.getAttribute(attr);
  if (!v) return undefined;
  if (!HEX_COLOR.test(v.trim())) {
    warnings.push({ attr, message: `${attr} must be a hex color (e.g. #2563eb)` });
    return undefined;
  }
  return v.trim();
}

const DOMAIN = /^\.?([a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i;

function optCookieDomain(el: HTMLElement, warnings: ParseError[]): string | undefined {
  const raw = el.getAttribute('data-munin-cookie-domain');
  if (!raw) return undefined;
  const v = raw.trim();
  if (!DOMAIN.test(v)) {
    warnings.push({
      attr: 'data-munin-cookie-domain',
      message: 'must be a bare domain like .example.com; ignoring',
    });
    return undefined;
  }
  const host = typeof location !== 'undefined' ? location.hostname : '';
  const bare = v.replace(/^\./, '').toLowerCase();
  const h = host.toLowerCase();
  if (host && h !== bare && !h.endsWith(`.${bare}`)) {
    warnings.push({
      attr: 'data-munin-cookie-domain',
      message: `"${v}" is not a suffix of ${host}; ignoring`,
    });
    return undefined;
  }
  return v;
}

function optPosition(el: HTMLElement, warnings: ParseError[]): Position | undefined {
  const v = el.getAttribute('data-munin-position');
  if (!v) return undefined;
  const t = v.trim() as Position;
  if (!VALID_POSITIONS.includes(t)) {
    warnings.push({
      attr: 'data-munin-position',
      message: `must be one of ${VALID_POSITIONS.join(', ')}`,
    });
    return undefined;
  }
  return t;
}

function optEnum<T extends string>(
  el: HTMLElement,
  attr: string,
  allowed: readonly T[],
  warnings: ParseError[],
): T | undefined {
  const v = el.getAttribute(attr);
  if (!v) return undefined;
  const t = v.trim() as T;
  if (!allowed.includes(t)) {
    warnings.push({ attr, message: `${attr} must be one of ${allowed.join(', ')}` });
    return undefined;
  }
  return t;
}

function optBool(el: HTMLElement, attr: string, warnings: ParseError[]): boolean | undefined {
  const v = el.getAttribute(attr);
  if (v === null) return undefined;
  const t = v.trim().toLowerCase();
  if (t === '' || t === 'true' || t === '1' || t === 'yes') return true;
  if (t === 'false' || t === '0' || t === 'no') return false;
  warnings.push({ attr, message: `${attr} must be true|false` });
  return undefined;
}

function parseNudge(el: HTMLElement): string | null {
  const v = el.getAttribute('data-munin-nudge');
  if (v === null) return null;
  const t = v.trim();
  const lower = t.toLowerCase();
  if (lower === 'false' || lower === '0' || lower === 'no') return null;
  if (t === '' || lower === 'true' || lower === '1' || lower === 'yes') return '';
  return t.slice(0, NUDGE_TEXT_MAX_CHARS);
}

function optSeconds(
  el: HTMLElement,
  attr: string,
  max: number,
  warnings: ParseError[],
): number | undefined {
  const v = el.getAttribute(attr);
  if (v === null) return undefined;
  const t = v.trim();
  const n = Number(t);
  if (t === '' || !Number.isFinite(n) || n < 0 || n > max) {
    warnings.push({ attr, message: `${attr} must be a number of seconds between 0 and ${max}` });
    return undefined;
  }
  return n;
}

function parseVisitor(el: HTMLElement, warnings: ParseError[]): WidgetVisitor | undefined {
  const name = el.getAttribute('data-munin-visitor-name')?.trim();
  const emailRaw = el.getAttribute('data-munin-visitor-email')?.trim();
  let email: string | undefined;
  if (emailRaw) {
    if (EMAIL.test(emailRaw)) {
      email = emailRaw;
    } else {
      warnings.push({
        attr: 'data-munin-visitor-email',
        message: 'invalid email format; ignoring',
      });
    }
  }

  const metadata = parseVisitorMetadata(el, warnings);

  if (!name && !email && !metadata) return undefined;
  const out: WidgetVisitor = {};
  if (name) out.name = name.slice(0, 120);
  if (email) out.email = email;
  if (metadata) out.metadata = metadata;
  return out;
}

function parseVisitorMetadata(
  el: HTMLElement,
  warnings: ParseError[],
): Record<string, string | number | boolean> | undefined {
  const sugar: Record<string, string | number | boolean> = {};
  for (const a of Array.from(el.attributes)) {
    const m = /^data-munin-meta-(.+)$/.exec(a.name);
    if (!m) continue;
    const key = camelize(m[1]!);
    sugar[key] = a.value;
  }

  let explicit: Record<string, string | number | boolean> | null = null;
  const raw = el.getAttribute('data-munin-visitor-meta');
  if (raw) {
    if (byteLength(raw) > VISITOR_META_MAX_BYTES) {
      warnings.push({
        attr: 'data-munin-visitor-meta',
        message: `exceeds ${VISITOR_META_MAX_BYTES} bytes; ignoring`,
      });
    } else {
      try {
        const parsed = JSON.parse(raw) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          explicit = {};
          for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
            if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
              explicit[k] = v;
            } else {
              warnings.push({
                attr: 'data-munin-visitor-meta',
                message: `value at "${k}" must be string|number|boolean; dropped`,
              });
            }
          }
        } else {
          warnings.push({
            attr: 'data-munin-visitor-meta',
            message: 'must be a flat JSON object; ignoring',
          });
        }
      } catch {
        warnings.push({
          attr: 'data-munin-visitor-meta',
          message: 'malformed JSON; ignoring',
        });
      }
    }
  }

  const merged: Record<string, string | number | boolean> = { ...sugar, ...(explicit ?? {}) };
  return Object.keys(merged).length === 0 ? undefined : merged;
}

function camelize(kebab: string): string {
  return kebab.replace(/-([a-z0-9])/g, (_m, c: string) => c.toUpperCase());
}

function byteLength(s: string): number {
  return new TextEncoder().encode(s).length;
}

function stripTrailingSlash(s: string): string {
  return s.endsWith('/') ? s.slice(0, -1) : s;
}
