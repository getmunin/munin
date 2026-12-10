'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { useTranslations } from 'next-intl';
import { api } from '../api';
import { useTranslateError } from '../i18n/translate-error';
import { LoadFailed } from '../components/load-failed';
import { NativeSelect } from '../components/native-select';
import { Skeleton } from '../components/skeleton';
import {
  CheckboxRow,
  RadioRow,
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

type Detector = 'no_fnr' | 'se_pnr' | 'dk_cpr';
type Policy = 'off' | 'mask' | 'remove';
type Confidence = 'high' | 'medium';

interface RedactionPolicyDto {
  detectors: Detector[];
  policy: Policy;
  minConfidence: Confidence;
  configured: boolean;
  availableDetectors: Detector[];
}

const POLICIES: Policy[] = ['remove', 'mask', 'off'];
const CONFIDENCES: Confidence[] = ['high', 'medium'];
const FUZZY_DETECTORS: Detector[] = ['se_pnr', 'dk_cpr'];

export function PrivacyPage() {
  const t = useTranslations('dashboard.privacy');
  const tCommon = useTranslations('common');
  const translate = useTranslateError();

  const [loaded, setLoaded] = useState<RedactionPolicyDto | null>(null);
  const [detectors, setDetectors] = useState<Detector[]>([]);
  const [policy, setPolicy] = useState<Policy | null>(null);
  const [minConfidence, setMinConfidence] = useState<Confidence>('high');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);

  const load = useCallback(async () => {
    const data = await api<RedactionPolicyDto>('/v1/conversations/redaction');
    setLoaded(data);
    setDetectors(data.detectors);
    setPolicy(data.configured ? data.policy : null);
    setMinConfidence(data.minConfidence);
  }, []);

  const { loadError, hasLoadedOnce, retrying, tryLoad, retry } = useLoadGate(load);
  const buildLoadFailedProps = useSettingsLoadFailedProps();

  useEffect(() => {
    void tryLoad();
  }, [tryLoad]);

  const dirty =
    !!loaded &&
    policy !== null &&
    (!loaded.configured ||
      policy !== loaded.policy ||
      minConfidence !== loaded.minConfidence ||
      detectors.length !== loaded.detectors.length ||
      detectors.some((d) => !loaded.detectors.includes(d)));

  const confidenceApplies = detectors.some((d) => FUZZY_DETECTORS.includes(d));

  function toggle(detector: Detector) {
    setDetectors((current) =>
      current.includes(detector) ? current.filter((d) => d !== detector) : [...current, detector],
    );
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!dirty || saving || policy === null) return;
    setSaving(true);
    setError(null);
    try {
      const updated = await api<RedactionPolicyDto>('/v1/conversations/redaction', {
        method: 'PUT',
        body: JSON.stringify({ detectors, policy, minConfidence }),
      });
      setLoaded(updated);
      setDetectors(updated.detectors);
      setPolicy(updated.policy);
      setMinConfidence(updated.minConfidence);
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

  const detectorsSectionProps = {
    title: t('sectionTitle'),
    meta: loaded
      ? t('sectionMeta', { count: detectors.length, total: loaded.availableDetectors.length })
      : undefined,
    description: t('detectorsHint'),
  };

  return (
    <SettingsColumn>
      <SettingsPageHeader
        eyebrow={t('eyebrow')}
        title={t.rich('title', { em: (chunks) => <em>{chunks}</em> })}
        description={t('subtitle')}
      />

      {loaded === null ? (
        <SettingsSection {...detectorsSectionProps}>
          <div role="status" aria-busy="true" className="space-y-2 py-[22px]">
            <span className="sr-only">{tCommon('loading')}</span>
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-56" />
          </div>
        </SettingsSection>
      ) : (
        <form className="[&>*+*]:mt-14" onSubmit={(e) => void submit(e)}>
          <SettingsSection {...detectorsSectionProps}>
            <SettingsRows>
              {loaded.availableDetectors.map((detector) => (
                <div key={detector} className="py-[22px]">
                  <CheckboxRow
                    checked={detectors.includes(detector)}
                    onChange={() => toggle(detector)}
                    disabled={saving}
                    title={t(`detectors.${detector}.name`)}
                    description={t(`detectors.${detector}.hint`)}
                  />
                </div>
              ))}
            </SettingsRows>
          </SettingsSection>

          <SettingsSection
            title={t('policyLabel')}
            description={loaded.configured ? undefined : t('policyPickHint')}
          >
            <fieldset>
              <legend className="sr-only">{t('policyLabel')}</legend>
              <div className="border-y border-rule-soft dark:border-rule-on-dark [&>label]:py-4">
                {POLICIES.map((option) => (
                  <RadioRow
                    key={option}
                    name="redaction-policy"
                    checked={policy === option}
                    onChange={() => setPolicy(option)}
                    disabled={saving}
                    title={t(`policies.${option}`)}
                    description={t(`policyHint.${option}`)}
                  />
                ))}
              </div>
            </fieldset>

            {confidenceApplies ? (
              <div className="mt-6 space-y-2">
                <SettingsLabel htmlFor="redaction-confidence">
                  {t('confidenceLabel')}
                </SettingsLabel>
                <NativeSelect
                  id="redaction-confidence"
                  value={minConfidence}
                  onChange={(e) => setMinConfidence(e.target.value as Confidence)}
                  disabled={saving}
                  wrapperClassName={SETTINGS_MEASURE_FIELD}
                >
                  {CONFIDENCES.map((option) => (
                    <option key={option} value={option}>
                      {t(`confidences.${option}`)}
                    </option>
                  ))}
                </NativeSelect>
                <SettingsFieldNote>{t(`confidenceHint.${minConfidence}`)}</SettingsFieldNote>
              </div>
            ) : null}

            <div className="mt-6 space-y-4">
              <SettingsFieldNote>{t('scopeNote')}</SettingsFieldNote>

              {loaded.configured ? null : (
                <p className="flex max-w-[560px] items-start gap-2.5 text-[14.5px] leading-[1.5] text-ink dark:text-foreground">
                  <span
                    aria-hidden
                    className="mt-[7px] size-[7px] shrink-0 rounded-full bg-warning"
                  />
                  {t('unconfiguredNote')}
                </p>
              )}

              {error ? (
                <p className="text-[14.5px] text-destructive" role="alert">
                  {error}
                </p>
              ) : null}

              <div className="flex items-center gap-3">
                <SaveButton
                  type="submit"
                  dirty={dirty}
                  saving={saving}
                  label={tCommon('save')}
                  savingLabel={tCommon('saving')}
                />
                {policy === null ? (
                  <span className="text-[13px] text-ink-mute">{t('choosePolicyFirst')}</span>
                ) : null}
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
