export function documentTitle(parts: Array<string | null | undefined>, product: string): string {
  const named = parts.map((p) => p?.trim()).filter((p): p is string => !!p);
  return [...new Set([...named, product])].join(' · ');
}
