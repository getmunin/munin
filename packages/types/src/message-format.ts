export interface PriceRange {
  currency: string;
  priceMin: string | null;
  priceMax: string | null;
}

export function formatPriceRange(price: PriceRange, locale: string): string | null {
  const min = toAmount(price.priceMin);
  const max = toAmount(price.priceMax);
  if (min === null && max === null) return null;
  const low = min ?? max!;
  const high = max ?? min!;
  if (high > low) {
    return `${formatAmount(low, price.currency, locale, false)}–${formatAmount(high, price.currency, locale, true)}`;
  }
  return formatAmount(low, price.currency, locale, true);
}

function toAmount(raw: string | null): number | null {
  if (raw === null || raw === '') return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

function formatAmount(
  amount: number,
  currency: string,
  locale: string,
  withCurrency: boolean,
): string {
  const digits = Number.isInteger(amount) ? 0 : 2;
  const plain = new Intl.NumberFormat(locale, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(amount);
  if (!withCurrency) return plain;
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }).format(amount);
  } catch {
    return `${plain} ${currency}`;
  }
}

const VERIFICATION_METHOD_NAMES: Record<string, string> = {
  vipps: 'Vipps',
  bankid: 'BankID',
};

const VERIFICATION_LABELS: Record<string, { identity: string; withMethod?: string }> = {
  en: { identity: 'Verify who you are', withMethod: 'Verify with {method}' },
  nb: { identity: 'Bekreft hvem du er', withMethod: 'Bekreft med {method}' },
  nn: { identity: 'Stadfest kven du er', withMethod: 'Stadfest med {method}' },
  sv: { identity: 'Verifiera vem du är', withMethod: 'Verifiera med {method}' },
  da: { identity: 'Bekræft, hvem du er', withMethod: 'Bekræft med {method}' },
  de: { identity: 'Identität bestätigen', withMethod: 'Mit {method} bestätigen' },
  nl: { identity: 'Bevestig wie je bent', withMethod: 'Bevestig met {method}' },
  es: { identity: 'Verificar tu identidad', withMethod: 'Verificar con {method}' },
  fr: { identity: 'Vérifier votre identité', withMethod: 'Vérifier avec {method}' },
  it: { identity: 'Verifica la tua identità', withMethod: 'Verifica con {method}' },
  pt: { identity: 'Verificar a sua identidade', withMethod: 'Verificar com {method}' },
  fi: { identity: 'Vahvista henkilöllisyytesi' },
  is: { identity: 'Staðfestu hver þú ert' },
  et: { identity: 'Kinnita oma isik' },
  lv: { identity: 'Apliecini savu identitāti' },
  lt: { identity: 'Patvirtinkite savo tapatybę' },
  pl: { identity: 'Potwierdź swoją tożsamość' },
  cs: { identity: 'Ověřte svou totožnost' },
  sk: { identity: 'Overte svoju totožnosť' },
  hu: { identity: 'Igazolja személyazonosságát' },
  ro: { identity: 'Verifică-ți identitatea' },
};

export function verificationLabel(method: string, language: string | null | undefined): string {
  const primary = (language ?? '').toLowerCase().split(/[-_]/)[0] ?? '';
  const labels = VERIFICATION_LABELS[primary === 'no' ? 'nb' : primary] ?? VERIFICATION_LABELS.en!;
  const name = VERIFICATION_METHOD_NAMES[method];
  if (!name) return labels.identity;
  return labels.withMethod?.replace('{method}', name) ?? `${labels.identity}: ${name}`;
}
