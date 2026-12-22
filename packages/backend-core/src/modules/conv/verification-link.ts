import { parseMessageComponents, verificationLabel, type VerificationComponent } from '@getmunin/types';
import { escapeHtml } from './email/markdown.ts';

export function verificationsOf(metadata: unknown): VerificationComponent[] {
  if (!metadata || typeof metadata !== 'object' || !('components' in metadata)) return [];
  return (parseMessageComponents(metadata.components) ?? []).filter((c) => c.type === 'verification');
}

export function withVerificationLinks(
  body: string,
  verifications: readonly VerificationComponent[],
  language: string | null,
): string {
  return [
    body,
    ...verifications.map((v) => `${verificationLabel(v.method, language)}:\n${v.url}`),
  ].join('\n\n');
}

export function renderVerificationButtons(
  verifications: readonly VerificationComponent[],
  language: string | null,
): string {
  return verifications
    .map(
      (v) =>
        `<p style="margin:20px 0;"><a href="${escapeHtml(v.url)}" style="display:inline-block;padding:12px 20px;border-radius:8px;background:#111111;color:#ffffff;font-size:16px;font-weight:600;text-decoration:none;">${escapeHtml(verificationLabel(v.method, language))}</a></p>`,
    )
    .join('\n');
}
