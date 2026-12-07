'use client';

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { useTranslations } from 'next-intl';
import { Button, Checkbox, Input } from '@getmunin/ui';
import { api } from '../api';
import { useTranslateError } from '../i18n/translate-error';
import { LoadFailed } from '../components/load-failed';
import { NativeSelect } from '../components/native-select';
import { Skeleton } from '../components/skeleton';
import {
  CheckboxRow,
  SaveButton,
  SettingsColumn,
  SettingsFieldNote,
  SettingsLabel,
  SettingsPageHeader,
  SettingsRows,
  SettingsSection,
  SETTINGS_MEASURE_FIELD,
} from '../components/settings/scaffold';
import { useLoadGate } from '../lib/use-load-gate';
import { useSettingsLoadFailedProps } from '../lib/use-load-failed-props';
import {
  WEEKDAYS,
  formFromRules,
  initialForm,
  recommendedForm,
  rulesFromForm,
  sameRules,
  timeZoneOptions,
  type SendRulesDto,
  type SendRulesForm,
  type Weekday,
} from '../lib/send-rules-form';

function WeekdayCheckbox({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean;
  onChange: () => void;
  disabled?: boolean;
  label: string;
}) {
  const id = useId();
  return (
    <div className="flex items-center gap-1.5">
      <Checkbox id={id} checked={checked} onCheckedChange={onChange} disabled={disabled} />
      <label
        htmlFor={id}
        className="cursor-pointer text-[13px] text-ink dark:text-foreground"
      >
        {label}
      </label>
    </div>
  );
}

function browserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function SendRulesPage() {
  const t = useTranslations('dashboard.sendRules');
  const tCommon = useTranslations('common');
  const translate = useTranslateError();

  const [loaded, setLoaded] = useState<SendRulesDto | null>(null);
  const [form, setForm] = useState<SendRulesForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);

  const load = useCallback(async () => {
    const data = await api<SendRulesDto>('/v1/outreach/send-rules');
    setLoaded(data);
    setForm(initialForm(data, browserTimeZone()));
  }, []);

  const { loadError, hasLoadedOnce, retrying, tryLoad, retry } = useLoadGate(load);
  const buildLoadFailedProps = useSettingsLoadFailedProps();

  useEffect(() => {
    void tryLoad();
  }, [tryLoad]);

  const zones = useMemo(() => timeZoneOptions(form?.timezone ?? 'UTC'), [form?.timezone]);
  const parsed = form ? rulesFromForm(form) : null;
  const dirty =
    !!loaded && !!parsed && 'rules' in parsed && (!loaded.configured || !sameRules(parsed.rules, loaded));

  function patch(next: Partial<SendRulesForm>) {
    setForm((current) => (current ? { ...current, ...next } : current));
    setError(null);
  }

  function toggleDay(day: Weekday) {
    if (!form) return;
    patch({ days: form.days.includes(day) ? form.days.filter((d) => d !== day) : [...form.days, day] });
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!parsed || saving) return;
    if ('error' in parsed) {
      setError(t(`errors.${parsed.error}`));
      return;
    }
    if (!dirty) return;
    setSaving(true);
    setError(null);
    try {
      const updated = await api<SendRulesDto>('/v1/outreach/send-rules', {
        method: 'PUT',
        body: JSON.stringify(parsed.rules),
      });
      setLoaded(updated);
      setForm(formFromRules(updated, updated.recommended));
      setSavedAt(Date.now());
    } catch (err) {
      setError(translate(err) || t('errors.save'));
    } finally {
      setSaving(false);
    }
  }

  if (loadError && !hasLoadedOnce) {
    return (
      <LoadFailed {...buildLoadFailedProps('settings', loadError, () => void retry(), retrying)} />
    );
  }

  return (
    <SettingsColumn>
      <SettingsPageHeader
        eyebrow={t('eyebrow')}
        title={t.rich('title', { em: (chunks) => <em>{chunks}</em> })}
        description={t('subtitle')}
      />

      {loaded === null || form === null ? (
        <SettingsSection title={t('timingTitle')}>
          <div role="status" aria-busy="true" className="space-y-2 py-[22px]">
            <span className="sr-only">{tCommon('loading')}</span>
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-56" />
          </div>
        </SettingsSection>
      ) : (
        <form className="[&>*+*]:mt-14" onSubmit={(e) => void submit(e)}>
          {loaded.configured ? null : (
            <div className="flex max-w-[560px] flex-col items-start gap-3">
              <p className="flex items-start gap-2.5 text-[14.5px] leading-[1.5] text-ink dark:text-foreground">
                <span
                  aria-hidden
                  className="mt-[7px] size-[7px] shrink-0 rounded-full bg-warning"
                />
                {t('unconfiguredNote')}
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={saving}
                onClick={() => setForm(recommendedForm(loaded, browserTimeZone()))}
              >
                {t('useRecommended')}
              </Button>
            </div>
          )}

          <SettingsSection title={t('timingTitle')} description={t('timingHint')}>
            <SettingsRows>
              <FieldRow>
                <div className="space-y-2">
                  <SettingsLabel htmlFor="send-rules-timezone">{t('timezoneLabel')}</SettingsLabel>
                  <NativeSelect
                    id="send-rules-timezone"
                    value={form.timezone}
                    onChange={(e) => patch({ timezone: e.target.value })}
                    disabled={saving}
                    wrapperClassName={SETTINGS_MEASURE_FIELD}
                  >
                    {zones.map((zone) => (
                      <option key={zone} value={zone}>
                        {zone}
                      </option>
                    ))}
                  </NativeSelect>
                  <SettingsFieldNote>{t('timezoneHint')}</SettingsFieldNote>
                </div>
              </FieldRow>
              <FieldRow>
                <CheckboxRow
                  checked={form.quietEnabled}
                  onChange={() => patch({ quietEnabled: !form.quietEnabled })}
                  disabled={saving}
                  title={t('quietTitle')}
                  description={t('quietHint')}
                />
                {form.quietEnabled ? (
                  <div className="flex flex-wrap items-end gap-3 pl-[26px] pt-4">
                    <div className="space-y-1.5">
                      <SettingsLabel htmlFor="send-rules-quiet-from">{t('quietFrom')}</SettingsLabel>
                      <Input
                        id="send-rules-quiet-from"
                        type="time"
                        value={form.quietFrom}
                        onChange={(e) => patch({ quietFrom: e.target.value })}
                        disabled={saving}
                        className="w-[120px]"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <SettingsLabel htmlFor="send-rules-quiet-to">{t('quietTo')}</SettingsLabel>
                      <Input
                        id="send-rules-quiet-to"
                        type="time"
                        value={form.quietTo}
                        onChange={(e) => patch({ quietTo: e.target.value })}
                        disabled={saving}
                        className="w-[120px]"
                      />
                    </div>
                  </div>
                ) : null}
              </FieldRow>
              <FieldRow>
                <CheckboxRow
                  checked={form.daysEnabled}
                  onChange={() => patch({ daysEnabled: !form.daysEnabled })}
                  disabled={saving}
                  title={t('daysTitle')}
                  description={t('daysHint')}
                />
                {form.daysEnabled ? (
                  <fieldset className="flex flex-wrap gap-x-4 gap-y-2 pl-[26px] pt-4">
                    <legend className="sr-only">{t('daysTitle')}</legend>
                    {WEEKDAYS.map((day) => (
                      <WeekdayCheckbox
                        key={day}
                        checked={form.days.includes(day)}
                        onChange={() => toggleDay(day)}
                        disabled={saving}
                        label={t(`days.${day}`)}
                      />
                    ))}
                  </fieldset>
                ) : null}
              </FieldRow>
            </SettingsRows>
          </SettingsSection>

          <SettingsSection title={t('frequencyTitle')} description={t('frequencyHint')}>
            <SettingsRows>
              <FieldRow>
                <CheckboxRow
                  checked={form.capEnabled}
                  onChange={() => patch({ capEnabled: !form.capEnabled })}
                  disabled={saving}
                  title={t('capTitle')}
                  description={t('capHint')}
                />
                {form.capEnabled ? (
                  <div className="space-y-1.5 pl-[26px] pt-4">
                    <SettingsLabel htmlFor="send-rules-cap">{t('capLabel')}</SettingsLabel>
                    <Input
                      id="send-rules-cap"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={50}
                      step={1}
                      value={form.cap}
                      onChange={(e) => patch({ cap: e.target.value })}
                      disabled={saving}
                      className="w-[120px]"
                    />
                  </div>
                ) : null}
              </FieldRow>
              <FieldRow>
                <div className="space-y-2">
                  <SettingsLabel htmlFor="send-rules-cooldown">{t('cooldownLabel')}</SettingsLabel>
                  <Input
                    id="send-rules-cooldown"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={720}
                    step={1}
                    value={form.cooldownHours}
                    onChange={(e) => patch({ cooldownHours: e.target.value })}
                    disabled={saving}
                    className="w-[120px]"
                  />
                  <SettingsFieldNote>{t('cooldownHint')}</SettingsFieldNote>
                </div>
              </FieldRow>
            </SettingsRows>

            <div className="mt-6 space-y-4">
              <SettingsFieldNote>{t('scopeNote')}</SettingsFieldNote>
              {error ? (
                <p className="text-[14.5px] text-destructive" role="alert">
                  {error}
                </p>
              ) : null}
              <div className="flex items-center gap-3">
                <SaveButton
                  type="submit"
                  dirty={dirty || (!!parsed && 'error' in parsed)}
                  saving={saving}
                  label={tCommon('save')}
                  savingLabel={tCommon('saving')}
                />
                {savedAt && !dirty && !error ? (
                  <span key={savedAt} className="text-[13px] text-ink-mute">
                    {tCommon('saved')}
                  </span>
                ) : null}
              </div>
            </div>
          </SettingsSection>
        </form>
      )}
    </SettingsColumn>
  );
}

function FieldRow({ children }: { children: ReactNode }) {
  return <div className="py-[22px]">{children}</div>;
}
