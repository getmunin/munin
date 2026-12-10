import {
  asBlock,
  blockTypeDef,
  blockTypeLabel,
  humanizeFieldName,
  readAssetField,
  type CmsAssetExpanded,
  type CmsFieldDef,
  type CmsRefExpanded,
} from './queue-panes/types';
import { useTranslations } from 'next-intl';
import { Markdown } from './queue-panes/shared';

export function FieldViewer({
  field,
  value,
  aspectLabel,
  refs,
  entryLocale,
  onOpenAsset,
}: {
  field: CmsFieldDef;
  value: unknown;
  aspectLabel: string;
  refs: Record<string, CmsRefExpanded> | undefined;
  entryLocale: string | undefined;
  onOpenAsset?: (assetId: string) => void;
}) {
  const t = useTranslations('dashboard.overview.drawer');
  switch (field.type) {
    case 'markdown':
    case 'rich_text':
      return (
        <ValueBox>
          <Markdown refs={refs} locale={entryLocale}>
            {asString(value)}
          </Markdown>
        </ValueBox>
      );
    case 'asset': {
      const asset = asAsset(value);
      if (!asset) return null;
      return <AssetFigure asset={asset} aspectLabel={aspectLabel} onOpen={onOpenAsset} />;
    }
    case 'blocks':
      return (
        <BlocksViewer
          field={field}
          value={value}
          aspectLabel={aspectLabel}
          refs={refs}
          entryLocale={entryLocale}
        />
      );
    case 'multi_select': {
      const items = Array.isArray(value) ? (value as unknown[]) : [];
      return <ValueBox>{items.map(scalarText).filter(Boolean).join(', ') || '—'}</ValueBox>;
    }
    case 'array':
      return (
        <ArrayViewer
          field={field}
          value={value}
          aspectLabel={aspectLabel}
          refs={refs}
          entryLocale={entryLocale}
        />
      );
    case 'boolean':
      return <ValueBox>{value === true ? t('cmsBooleanYes') : t('cmsBooleanNo')}</ValueBox>;
    case 'date':
      return <ValueBox>{formatDateValue(value, false) || '—'}</ValueBox>;
    case 'datetime':
      return <ValueBox>{formatDateValue(value, true) || '—'}</ValueBox>;
    case 'text':
      if (field.inlineRefs) {
        return (
          <ValueBox>
            <Markdown refs={refs} locale={entryLocale}>
              {asString(value)}
            </Markdown>
          </ValueBox>
        );
      }
      return <ValueBox>{asString(value) || '—'}</ValueBox>;
    case 'reference': {
      const ref = asReference(value);
      if (!ref) return <ValueBox>—</ValueBox>;
      const map = ref.expanded ? { ...refs, [ref.id]: ref.expanded } : (refs ?? {});
      return (
        <ValueBox>
          <Markdown refs={map} locale={entryLocale}>
            {`ref://${ref.id}`}
          </Markdown>
        </ValueBox>
      );
    }
    case 'select':
    case 'integer':
    case 'number':
      return <ValueBox>{scalarText(value) || '—'}</ValueBox>;
    default:
      return (
        <ValueBox>
          <pre className="w-full overflow-x-auto font-mono text-[13px] text-ink-mute">
            {JSON.stringify(value, null, 2)}
          </pre>
        </ValueBox>
      );
  }
}

export function ValueBox({ children }: { children: React.ReactNode }) {
  return (
    <div className="font-sans text-[15px] leading-relaxed text-ink dark:text-foreground">
      {children}
    </div>
  );
}

export function BlockCard({
  label,
  controls,
  children,
}: {
  label: string;
  controls?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-3 border-[1px] border-rule-soft bg-paper-deep/50 p-3 dark:border-rule-on-dark dark:bg-secondary/40 rounded-md">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-medium text-ink-label">
          {label}
        </span>
        {controls}
      </div>
      {children}
    </div>
  );
}

export function BlockProp({ children }: { children: React.ReactNode }) {
  return <div className="space-y-1.5">{children}</div>;
}

export function BlockPropLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[13px] font-medium text-ink-label">{children}</p>
  );
}

export function BlocksViewer({
  field,
  value,
  aspectLabel,
  refs,
  entryLocale,
}: {
  field: CmsFieldDef;
  value: unknown;
  aspectLabel: string;
  refs: Record<string, CmsRefExpanded> | undefined;
  entryLocale: string | undefined;
}) {
  const blocks: unknown[] = Array.isArray(value) ? (value as unknown[]) : [];
  if (blocks.length === 0) return null;
  return (
    <div className="space-y-3">
      {blocks.map((raw, index) => {
        const block = asBlock(raw);
        const bt = block ? blockTypeDef(field, block.type) : null;
        const key = block?.key ?? `block-${index}`;
        if (!block || !bt) {
          return (
            <BlockCard key={key} label={block?.type ?? 'block'}>
              <pre className="w-full overflow-x-auto font-mono text-[13px] text-ink-mute">
                {JSON.stringify(block?.props ?? raw, null, 2)}
              </pre>
            </BlockCard>
          );
        }
        const visible = bt.fields.filter((pf) => !isEmpty(block.props[pf.name]));
        return (
          <BlockCard key={key} label={blockTypeLabel(bt)}>
            {visible.length === 0 ? (
              <p className="font-sans text-sm text-ink-mute">—</p>
            ) : (
              visible.map((pf) => (
                <BlockProp key={pf.name}>
                  <BlockPropLabel>{humanizeFieldName(pf.name)}</BlockPropLabel>
                  <FieldViewer
                    field={pf}
                    value={block.props[pf.name]}
                    aspectLabel={aspectLabel}
                    refs={refs}
                    entryLocale={entryLocale}
                  />
                </BlockProp>
              ))
            )}
          </BlockCard>
        );
      })}
    </div>
  );
}

export function ArrayViewer({
  field,
  value,
  aspectLabel,
  refs,
  entryLocale,
}: {
  field: CmsFieldDef;
  value: unknown;
  aspectLabel: string;
  refs: Record<string, CmsRefExpanded> | undefined;
  entryLocale: string | undefined;
}) {
  const items: unknown[] = Array.isArray(value) ? (value as unknown[]) : [];
  if (items.length === 0) return null;
  const itemDef = field.options?.items;
  if (itemDef?.type === 'asset' || itemDef?.type === 'reference') {
    return (
      <div className="space-y-2">
        {items.map((it, index) => (
          <FieldViewer
            key={index}
            field={itemDef}
            value={it}
            aspectLabel={aspectLabel}
            refs={refs}
            entryLocale={entryLocale}
          />
        ))}
      </div>
    );
  }
  return (
    <ValueBox>
      <ul className="list-disc space-y-1 pl-5">
        {items.map((it, index) => (
          <li key={index}>
            {field.inlineRefs && typeof it === 'string' ? (
              <Markdown refs={refs} locale={entryLocale}>
                {it}
              </Markdown>
            ) : (
              scalarText(it) || '—'
            )}
          </li>
        ))}
      </ul>
    </ValueBox>
  );
}

export function AssetFigure({
  asset,
  aspectLabel,
  onOpen,
}: {
  asset: CmsAssetExpanded;
  aspectLabel: string;
  onOpen?: (assetId: string) => void;
}) {
  const t = useTranslations('dashboard.overview.drawer');
  return (
    <figure className="border-[1px] border-rule-soft bg-paper dark:border-rule-on-dark dark:bg-card rounded-sm">
      <div className="relative aspect-[16/9] w-full overflow-hidden">
        <img
          src={asset.publicUrl}
          alt={asset.altText ?? ''}
          className="size-full object-cover"
        />
        <span className="absolute right-2 bottom-2 text-[13px] font-medium text-ink-label bg-paper/85 px-1.5 py-0.5 dark:bg-card/85">
          {aspectLabel}
        </span>
      </div>
      {onOpen ? (
        <figcaption className="flex items-baseline justify-between gap-3 border-t-[1px] border-rule-soft px-3 py-2 dark:border-rule-on-dark">
          <span className="min-w-0 truncate text-[13px] text-ink-mute">{asset.altText ?? ''}</span>
          <button
            type="button"
            onClick={() => onOpen(asset.id)}
            className="shrink-0 text-[13px] font-medium text-ink-label underline-offset-2 hover:text-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring dark:hover:text-foreground"
          >
            {t('cmsOpenInMedia')}
          </button>
        </figcaption>
      ) : null}
    </figure>
  );
}

export function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export function formatDateValue(value: unknown, withTime: boolean): string {
  const raw = asString(value);
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  return withTime
    ? d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
    : d.toLocaleDateString(undefined, { dateStyle: 'medium' });
}

export function scalarText(value: unknown): string {
  if (value == null) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return String(value);
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  return JSON.stringify(value);
}

export function asAsset(value: unknown): CmsAssetExpanded | null {
  if (!value || typeof value !== 'object') return null;
  return readAssetField({ v: value }, 'v');
}

export function isEmpty(value: unknown): boolean {
  if (value == null) return true;
  if (typeof value === 'string') return value.length === 0;
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

export function asReference(
  value: unknown,
): { id: string; expanded: CmsRefExpanded | null } | null {
  if (typeof value === 'string') return value ? { id: value, expanded: null } : null;
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  if (typeof v.id !== 'string') return null;
  const complete =
    typeof v.slug === 'string' &&
    typeof v.collection === 'string' &&
    typeof v.locale === 'string' &&
    !!v.data &&
    typeof v.data === 'object';
  return {
    id: v.id,
    expanded: complete
      ? {
          id: v.id,
          slug: v.slug as string,
          collection: v.collection as string,
          locale: v.locale as string,
          data: v.data as Record<string, unknown>,
        }
      : null,
  };
}
