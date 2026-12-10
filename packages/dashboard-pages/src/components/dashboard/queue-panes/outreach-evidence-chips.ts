export interface EvidenceChipParts {
  group: 'contact' | 'company' | null;
  field: string | null;
  value: string;
  label: string;
}

const FIELD_PAIR = /^([A-Za-z][\w.-]{0,39})\s*[=:]\s*(.+)$/;

export function describeEvidenceChip(chip: { label: string; value: string }): EvidenceChipParts {
  const lower = chip.label.toLowerCase();
  const group = /\bcontact\b/.test(lower) ? 'contact' : /\bcompany\b/.test(lower) ? 'company' : null;
  const pair = FIELD_PAIR.exec(chip.value);
  if (pair) return { group, field: pair[1]!.toLowerCase(), value: pair[2]!.trim(), label: chip.label };
  return { group, field: null, value: chip.value, label: chip.label };
}

export function describeKbRef(ref: string): string | null {
  const path = ref.replace(/^kb:\/\//, '');
  if (path.startsWith('kdoc_')) return null;
  const slug = path.split('/').filter(Boolean).pop();
  if (!slug) return null;
  const words = slug.replace(/\.[a-z]+$/i, '').replace(/[-_]+/g, ' ').trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : null;
}
