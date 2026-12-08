'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  Copy,
  Mail,
  MessageCircle,
  MessageSquare,
  Phone,
  Plug,
  RefreshCw,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { api, ApiError } from '../api';
import { authClient } from '../auth-client';
import { useTranslateError } from '../i18n/translate-error';
import { LoadFailed } from '../components/load-failed';
import { FormError, toFormError, type FormErrorDetail } from '../components/form-error';
import { useConfirm } from '../components/confirm-dialog';
import { FormField } from '../components/form-field';
import { NativeSelect } from '../components/native-select';
import { useLoadGate } from '../lib/use-load-gate';
import { useSettingsLoadFailedProps } from '../lib/use-load-failed-props';
import { notify } from '../lib/notify';
import { useCopy } from '../lib/use-copy';
import {
  stripTrailingSlashes,
  CreateWidgetBody,
  UpdateWidgetBody,
  SetupEmailBody,
  ConfigureTwilioSmsBody,
  SendTwilioSmsTestBody,
  ConfigureMessageBirdSmsBody,
  SendMessageBirdSmsTestBody,
  ConfigureVapiBody,
  VapiCallInitiateBody,
  ConfigureThrellBody,
  ThrellCallInitiateBody,
} from '@getmunin/types';
import { dialogButtonClass, dialogFooterClass, dialogHintClass, dialogLabelClass } from '../lib/dialog-style';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Input,
  Label,
  Pill,
  cn,
} from '@getmunin/ui';
import { CardMenu } from '../components/card-kit';
import { ChannelIcon } from '../components/dashboard/channel-icon';
import {
  SettingsCard,
  SettingsCards,
  SettingsCardsSkeleton,
  SettingsColumn,
  SettingsEmptyRow,
  SettingsPageHeader,
  SettingsRowAction,
  SettingsRows,
  SettingsSection,
} from '../components/settings/scaffold';
import { CopyField } from '../components/copy-field';
import { CopyableSecret } from '../components/copyable-secret';
import {
  ChannelDialogShell,
  Segmented,
  channelSourcesSummary,
  useChannelKnowledge,
  type ChannelDialogTab,
  type ChannelSources,
} from '../components/channel-knowledge';
import { formatPhoneNumber } from '../lib/format-phone';
import { describeChannelError } from '../lib/channel-error';
import { MessageBirdLogo, ThrellLogo, TwilioLogo, VapiLogo } from './channel-vendor-logos';

interface ChannelDto {
  id: string;
  type: 'email' | 'voice' | 'chat' | 'sms';
  vendor: string;
  name: string;
  active: boolean;
  config: Record<string, unknown>;
  defaultAgentMode?: 'auto' | 'draft_only' | 'off';
  needsCredentials?: boolean;
  createdAt: string;
}

interface WidgetChannelDto extends ChannelDto {
  type: 'chat';
  config: {
    originAllowlist?: string[];
    voiceChannelId?: string;
  };
}

interface VoiceChannelOption {
  id: string;
  name: string;
  active: boolean;
}

const WIDGET_VOICE_VENDORS = new Set(['vapi', 'threll']);

function widgetVoiceOptions(channels: readonly ChannelDto[] | null): VoiceChannelOption[] {
  return (channels ?? [])
    .filter((c) => c.type === 'voice' && WIDGET_VOICE_VENDORS.has(c.vendor))
    .map((c) => ({ id: c.id, name: c.name, active: c.active }));
}

interface ChannelVendorFieldDto {
  name: string;
  required: boolean;
  secret: boolean;
  description?: string;
}

interface ChannelVendorDto {
  vendor: string;
  kind: 'sms' | 'voice';
  displayName: string;
  configFields: ChannelVendorFieldDto[];
}

interface EmailChannelDto extends ChannelDto {
  type: 'email';
  config: {
    addressing?: { fromAddress?: string; fromName?: string; replyToTemplate?: string };
    outbound?: {
      provider: 'smtp';
      host: string;
      port: number;
      secure?: boolean;
      username?: string;
      trackOpens?: boolean;
    };
    inbound?:
      | {
          provider: 'imap';
          host: string;
          port: number;
          secure?: boolean;
          username?: string;
          mailbox?: string;
        }
      | {
          provider: 'relay';
          address: string;
          allowedForwarders?: string[];
        };
    sendLimits?: { perDayMax?: number; perHourMax?: number };
  };
}

type InboundMode = 'none' | 'imap' | 'relay';

interface TwilioSmsChannelDto extends ChannelDto {
  type: 'sms';
  vendor: 'twilio';
  config: {
    accountSid?: string;
    authToken?: string;
    fromNumber?: string | null;
    messagingServiceSid?: string | null;
  };
}

interface MessageBirdSmsChannelDto extends ChannelDto {
  type: 'sms';
  vendor: 'messagebird';
  config: {
    accessKey?: string;
    signingKey?: string;
    originator?: string;
  };
}

interface VapiChannelDto extends ChannelDto {
  type: 'voice';
  vendor: 'vapi';
  config: {
    apiKey?: string;
    webhookSecret?: string;
    assistantId?: string;
    phoneNumberId?: string | null;
    publicKey?: string | null;
  };
}

interface ThrellChannelDto extends ChannelDto {
  type: 'voice';
  vendor: 'threll';
  config: {
    apiKey?: string;
    webhookSecret?: string;
    accountId?: string;
    workerId?: string;
  };
}

interface ChannelOptionItem {
  value: string;
  label: string;
  hint?: string | null;
}

interface ChannelOptionGroup {
  key: string;
  label: string;
  options: ChannelOptionItem[];
}

interface ChannelOptionsResponse {
  groups: ChannelOptionGroup[];
  context?: { label?: string };
}

function channelOptionsFor(res: ChannelOptionsResponse, key: string): ChannelOptionItem[] {
  return res.groups.find((g) => g.key === key)?.options ?? [];
}

function optionLabel(option: ChannelOptionItem): string {
  return option.hint ? `${option.label} (${option.hint})` : option.label;
}

interface CreatedWidget {
  id: string;
  name: string;
  widgetKey: string;
  identityVerificationSecret?: string;
}

interface RotatedIdentity {
  id: string;
  name: string;
  identityVerificationSecret: string;
}

interface ChannelAlertDto {
  id: string;
  source: string;
  subjectId: string | null;
  severity: 'warning' | 'error';
  title: string;
  detail: string | null;
  metadata: {
    attemptCount?: number;
    threshold?: number;
    failureKind?: 'transient' | 'permanent';
    deactivatedAt?: string;
    channelName?: string;
    undeliveredCount?: number;
  };
  resolvedAt: string | null;
  openedAt: string;
}

const KEY_DISPLAY_TIMEOUT_MS = 1500;

export function ChannelsPage() {
  const t = useTranslations('dashboard.channels');
  const tCommon = useTranslations('common');
  const translate = useTranslateError();
  const confirm = useConfirm();
  const [channels, setChannels] = useState<ChannelDto[] | null>(null);
  const [widgetOpen, setWidgetOpen] = useState(false);
  const [editWidget, setEditWidget] = useState<WidgetChannelDto | null>(null);
  const [emailOpen, setEmailOpen] = useState(false);
  const [editEmail, setEditEmail] = useState<EmailChannelDto | null>(null);
  const [addSmsOpen, setAddSmsOpen] = useState(false);
  const [editTwilioSms, setEditTwilioSms] = useState<TwilioSmsChannelDto | null>(null);
  const [editMessageBirdSms, setEditMessageBirdSms] = useState<MessageBirdSmsChannelDto | null>(null);
  const [addVoiceOpen, setAddVoiceOpen] = useState(false);
  const [editVapi, setEditVapi] = useState<VapiChannelDto | null>(null);
  const [placeVapiCallFor, setPlaceVapiCallFor] = useState<VapiChannelDto | null>(null);
  const [editThrell, setEditThrell] = useState<ThrellChannelDto | null>(null);
  const [placeThrellCallFor, setPlaceThrellCallFor] = useState<ThrellChannelDto | null>(null);
  const [rotated, setRotated] = useState<CreatedWidget | null>(null);
  const [rotatedIdentity, setRotatedIdentity] = useState<RotatedIdentity | null>(null);
  const [embedFor, setEmbedFor] = useState<ChannelDto | null>(null);
  const [sendTestFor, setSendTestFor] = useState<EmailChannelDto | null>(null);
  const [enterCredsFor, setEnterCredsFor] = useState<EmailChannelDto | null>(null);
  const [enterVendorCredsFor, setEnterVendorCredsFor] = useState<ChannelDto | null>(null);
  const [vendors, setVendors] = useState<ChannelVendorDto[]>([]);
  const [sendSmsTestFor, setSendSmsTestFor] = useState<TwilioSmsChannelDto | null>(null);
  const [sendMessageBirdTestFor, setSendMessageBirdTestFor] =
    useState<MessageBirdSmsChannelDto | null>(null);
  const [alerts, setAlerts] = useState<Record<string, ChannelAlertDto[]>>({});
  const [sources, setSources] = useState<Record<string, ChannelSources>>({});

  const load = useCallback(async () => {
    const [list, inboundAlerts, outboundAlerts, vendorsRes, sourcesRes] = await Promise.all([
      api<{ items: ChannelDto[] }>('/v1/conversations/channels'),
      api<{ items: ChannelAlertDto[] }>('/v1/system/alerts?source=channel_inbound').catch(() => ({
        items: [],
      })),
      api<{ items: ChannelAlertDto[] }>('/v1/system/alerts?source=channel_outbound').catch(() => ({
        items: [],
      })),
      api<ChannelVendorDto[]>('/v1/conversations/channels/vendors').catch(() => []),
      api<{ items: ChannelSources[] }>('/v1/conversations/channels/sources').catch(() => ({
        items: [],
      })),
    ]);
    setChannels(list.items);
    setVendors(vendorsRes);
    setSources(Object.fromEntries(sourcesRes.items.map((item) => [item.channelId, item])));
    const byChannel: Record<string, ChannelAlertDto[]> = {};
    for (const alert of [...outboundAlerts.items, ...inboundAlerts.items]) {
      if (!alert.subjectId || alert.resolvedAt) continue;
      byChannel[alert.subjectId] = [...(byChannel[alert.subjectId] ?? []), alert];
    }
    setAlerts(byChannel);
  }, []);

  const secretFieldsFor = useCallback(
    (vendor: string) =>
      vendors.find((v) => v.vendor === vendor)?.configFields.filter((f) => f.secret) ?? [],
    [vendors],
  );

  const { loadError, hasLoadedOnce, retrying, tryLoad, retry } = useLoadGate(load);
  const buildLoadFailedProps = useSettingsLoadFailedProps();
  const awaitingCredentialsCount = channels?.filter((c) => c.needsCredentials).length ?? 0;
  const voiceChannels = widgetVoiceOptions(channels);

  useEffect(() => {
    void tryLoad();
  }, [tryLoad]);

  async function rotateKey(channel: ChannelDto) {
    const ok = await confirm({
      title: t('rotateConfirmTitle'),
      message: t('rotateConfirm', { name: channel.name }),
      confirmLabel: t('rotateKey'),
      cancelLabel: tCommon('cancel'),
    });
    if (!ok) return;
    try {
      const result = await api<{ widgetKey: string }>(
        `/v1/conversations/channels/widget/${channel.id}/rotate-key`,
        { method: 'POST' },
      );
      setRotated({ id: channel.id, name: channel.name, widgetKey: result.widgetKey });
    } catch (err) {
      notify.error(translate(err) || t('errors.rotate'));
    }
  }

  async function rotateIdentity(channel: ChannelDto) {
    const ok = await confirm({
      title: t('rotateIdentityConfirmTitle'),
      message: t('rotateIdentityConfirm', { name: channel.name }),
      confirmLabel: t('rotateIdentity'),
      cancelLabel: tCommon('cancel'),
    });
    if (!ok) return;
    try {
      const result = await api<{ identityVerificationSecret: string }>(
        `/v1/conversations/channels/widget/${channel.id}/rotate-identity-secret`,
        { method: 'POST' },
      );
      setRotatedIdentity({
        id: channel.id,
        name: channel.name,
        identityVerificationSecret: result.identityVerificationSecret,
      });
    } catch (err) {
      notify.error(translate(err) || t('errors.rotateIdentity'));
    }
  }

  async function activateChannel(channel: ChannelDto) {
    try {
      await api(`/v1/conversations/channels/${channel.id}/activate`, { method: 'POST' });
      await tryLoad();
    } catch (err) {
      notify.error(translate(err) || t('errors.activate'));
    }
  }

  async function deleteChannel(channel: ChannelDto) {
    const ok = await confirm({
      title: t('deleteChannelConfirmTitle'),
      message: t('deleteChannelConfirm', { name: channel.name }),
      confirmLabel: t('deleteChannel'),
      cancelLabel: tCommon('cancel'),
      destructive: true,
    });
    if (!ok) return;
    try {
      await api(`/v1/conversations/channels/${channel.id}`, { method: 'DELETE' });
      await tryLoad();
    } catch (err) {
      notify.error(translate(err) || t('errors.delete'));
    }
  }

  if (loadError && !hasLoadedOnce) {
    return (
      <LoadFailed
        {...buildLoadFailedProps('channels', loadError, () => void retry(), retrying)}
      />
    );
  }

  return (
    <>
      <SettingsColumn full>
        <SettingsPageHeader
          eyebrow={t('eyebrow')}
          title={t.rich('title', { em: (chunks) => <em>{chunks}</em> })}
          description={t('subtitle')}
        />

        <SettingsSection
          title={t('channelsTitle')}
          description={
            awaitingCredentialsCount > 0
              ? t('awaitingCredentialsCount', { count: awaitingCredentialsCount })
              : undefined
          }
          action={
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button className="gap-2" />}>
                {t('addChannel')}
                <ChevronDown className="size-3.5" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => setWidgetOpen(true)}>
                  <MessageSquare className="size-4" />
                  {t('addWidget')}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setEmailOpen(true)}>
                  <Mail className="size-4" />
                  {t('addEmail')}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setAddSmsOpen(true)}>
                  <MessageCircle className="size-4" />
                  {t('addSms')}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setAddVoiceOpen(true)}>
                  <Phone className="size-4" />
                  {t('addVoice')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          }
        >
          {channels === null ? (
            <SettingsCardsSkeleton leading="circle" />
          ) : channels.length === 0 ? (
            <SettingsRows>
              <SettingsEmptyRow>
                <span className="block font-medium text-ink dark:text-foreground">
                  {t('emptyTitle')}
                </span>
                {t('emptyBody')}
              </SettingsEmptyRow>
            </SettingsRows>
          ) : (
            <SettingsCards>
              {channels.map((c) => (
                  <ChannelRow
                    key={c.id}
                    channel={c}
                    voiceChannels={voiceChannels}
                    sources={sources[c.id]}
                    alerts={alerts[c.id] ?? []}
                    onActivate={() => {
                      void activateChannel(c);
                    }}
                    onRotate={() => {
                      void rotateKey(c);
                    }}
                    onRotateIdentity={() => {
                      void rotateIdentity(c);
                    }}
                    onDelete={() => {
                      void deleteChannel(c);
                    }}
                    onShowEmbed={() => setEmbedFor(c)}
                    vendorLabel={vendors.find((v) => v.vendor === c.vendor)?.displayName}
                    canEnterCredentials={
                      c.type === 'email' || secretFieldsFor(c.vendor).length > 0
                    }
                    onEnterCredentials={() => {
                      if (c.type === 'email') setEnterCredsFor(c as EmailChannelDto);
                      else setEnterVendorCredsFor(c);
                    }}
                    onEdit={() => {
                      if (c.type === 'chat') {
                        setEditWidget(c as WidgetChannelDto);
                      } else if (c.type === 'sms' && c.vendor === 'twilio') {
                        setEditTwilioSms(c as TwilioSmsChannelDto);
                      } else if (c.type === 'sms' && c.vendor === 'messagebird') {
                        setEditMessageBirdSms(c as MessageBirdSmsChannelDto);
                      } else if (c.type === 'voice' && c.vendor === 'vapi') {
                        setEditVapi(c as VapiChannelDto);
                      } else if (c.type === 'voice' && c.vendor === 'threll') {
                        setEditThrell(c as ThrellChannelDto);
                      } else if (c.type === 'email') {
                        setEditEmail(c as EmailChannelDto);
                      }
                    }}
                    onSendTest={() => {
                      if (c.type === 'sms' && c.vendor === 'twilio') {
                        setSendSmsTestFor(c as TwilioSmsChannelDto);
                      } else if (c.type === 'sms' && c.vendor === 'messagebird') {
                        setSendMessageBirdTestFor(c as MessageBirdSmsChannelDto);
                      } else if (c.type === 'voice' && c.vendor === 'vapi') {
                        setPlaceVapiCallFor(c as VapiChannelDto);
                      } else if (c.type === 'voice' && c.vendor === 'threll') {
                        setPlaceThrellCallFor(c as ThrellChannelDto);
                      } else if (c.type === 'email') {
                        setSendTestFor(c as EmailChannelDto);
                      }
                    }}
                  />
                ))}
            </SettingsCards>
          )}
        </SettingsSection>
      </SettingsColumn>

      <CreateWidgetDialog
        open={widgetOpen}
        onOpenChange={setWidgetOpen}
        voiceChannels={voiceChannels}
        onCreated={() => {
          void tryLoad();
        }}
      />

      {editWidget && (
        <EditWidgetDialog
          channel={editWidget}
          sources={sources[editWidget.id]}
          voiceChannels={voiceChannels}
          onOpenChange={(next) => {
            if (!next) setEditWidget(null);
          }}
          onSaved={() => {
            void tryLoad();
          }}
        />
      )}

      <EmailChannelDialog
        open={emailOpen || editEmail !== null}
        editChannel={editEmail}
        sources={editEmail ? sources[editEmail.id] : undefined}
        onOpenChange={(next) => {
          if (!next) {
            setEmailOpen(false);
            setEditEmail(null);
          }
        }}
        onSaved={() => {
          void tryLoad();
        }}
      />

      <AddSmsDialog
        open={addSmsOpen}
        onOpenChange={setAddSmsOpen}
        onSaved={() => {
          void tryLoad();
        }}
      />

      {editTwilioSms && (
        <TwilioSmsChannelDialog
          open
          editChannel={editTwilioSms}
          sources={sources[editTwilioSms.id]}
          onOpenChange={(next) => {
            if (!next) setEditTwilioSms(null);
          }}
          onSaved={() => {
            void tryLoad();
          }}
        />
      )}

      {editMessageBirdSms && (
        <MessageBirdSmsChannelDialog
          open
          editChannel={editMessageBirdSms}
          sources={sources[editMessageBirdSms.id]}
          onOpenChange={(next) => {
            if (!next) setEditMessageBirdSms(null);
          }}
          onSaved={() => {
            void tryLoad();
          }}
        />
      )}

      <RotatedSecretDialog
        open={rotated !== null}
        title={t('rotatedTitle')}
        description={rotated ? t('rotatedDescription', { name: rotated.name }) : ''}
        rows={
          rotated
            ? [{ label: t('keyLabelWidget'), value: rotated.widgetKey }]
            : []
        }
        onClose={() => setRotated(null)}
      />

      <RotatedSecretDialog
        open={rotatedIdentity !== null}
        title={t('rotatedIdentityTitle')}
        description={
          rotatedIdentity ? t('rotatedIdentityDescription', { name: rotatedIdentity.name }) : ''
        }
        rows={
          rotatedIdentity
            ? [
                {
                  label: t('keyLabelIdentitySecret'),
                  value: rotatedIdentity.identityVerificationSecret,
                  hint: t('identitySecretHint'),
                },
              ]
            : []
        }
        onClose={() => setRotatedIdentity(null)}
      />

      {embedFor && <EmbedSnippetDialog channel={embedFor} onClose={() => setEmbedFor(null)} />}

      {sendTestFor && (
        <SendTestEmailDialog channel={sendTestFor} onClose={() => setSendTestFor(null)} />
      )}

      {enterCredsFor && (
        <EnterChannelCredentialsDialog
          channel={enterCredsFor}
          onClose={() => setEnterCredsFor(null)}
          onDone={() => {
            setEnterCredsFor(null);
            void tryLoad();
          }}
        />
      )}

      {enterVendorCredsFor && (
        <EnterVendorCredentialsDialog
          channel={enterVendorCredsFor}
          fields={secretFieldsFor(enterVendorCredsFor.vendor)}
          onClose={() => setEnterVendorCredsFor(null)}
          onDone={() => {
            setEnterVendorCredsFor(null);
            void tryLoad();
          }}
        />
      )}

      {sendSmsTestFor && (
        <SendTestSmsDialog
          channel={sendSmsTestFor}
          onClose={() => setSendSmsTestFor(null)}
        />
      )}

      {sendMessageBirdTestFor && (
        <SendTestMessageBirdSmsDialog
          channel={sendMessageBirdTestFor}
          onClose={() => setSendMessageBirdTestFor(null)}
        />
      )}

      <AddVoiceDialog
        open={addVoiceOpen}
        onOpenChange={setAddVoiceOpen}
        onSaved={() => {
          void tryLoad();
        }}
      />

      {editVapi && (
        <VapiChannelDialog
          open
          editChannel={editVapi}
          sources={sources[editVapi.id]}
          onOpenChange={(next) => {
            if (!next) setEditVapi(null);
          }}
          onSaved={() => {
            void tryLoad();
          }}
        />
      )}

      {placeVapiCallFor && (
        <PlaceVapiCallDialog
          channel={placeVapiCallFor}
          onClose={() => setPlaceVapiCallFor(null)}
        />
      )}

      {editThrell && (
        <ThrellChannelDialog
          open
          editChannel={editThrell}
          sources={sources[editThrell.id]}
          onOpenChange={(next) => {
            if (!next) setEditThrell(null);
          }}
          onSaved={() => {
            void tryLoad();
          }}
        />
      )}

      {placeThrellCallFor && (
        <PlaceThrellCallDialog
          channel={placeThrellCallFor}
          onClose={() => setPlaceThrellCallFor(null)}
        />
      )}
    </>
  );
}

function ChannelRow({
  channel,
  voiceChannels,
  sources,
  alerts,
  onActivate,
  onRotate,
  onRotateIdentity,
  onDelete,
  onShowEmbed,
  vendorLabel,
  canEnterCredentials,
  onEnterCredentials,
  onEdit,
  onSendTest,
}: {
  channel: ChannelDto;
  voiceChannels: readonly VoiceChannelOption[];
  sources: ChannelSources | undefined;
  alerts: readonly ChannelAlertDto[];
  onActivate: () => void;
  onRotate: () => void;
  onRotateIdentity: () => void;
  onDelete: () => void;
  onShowEmbed: () => void;
  vendorLabel: string | undefined;
  canEnterCredentials: boolean;
  onEnterCredentials: () => void;
  onEdit: () => void;
  onSendTest: () => void;
}) {
  const t = useTranslations('dashboard.channels');
  const tCommon = useTranslations('common');
  const isChat = channel.type === 'chat';
  const isEmail = channel.type === 'email';
  const isTwilioSms = channel.type === 'sms' && channel.vendor === 'twilio';
  const isMessageBirdSms = channel.type === 'sms' && channel.vendor === 'messagebird';
  const isVapiVoice = channel.type === 'voice' && channel.vendor === 'vapi';
  const isThrellVoice = channel.type === 'voice' && channel.vendor === 'threll';
  const widgetConfig = isChat ? (channel.config as WidgetChannelDto['config'] | null) : null;
  const emailConfig = isEmail ? (channel.config as EmailChannelDto['config']) : null;
  const smsConfig = isTwilioSms ? (channel.config as TwilioSmsChannelDto['config']) : null;
  const mbSmsConfig = isMessageBirdSms
    ? (channel.config as MessageBirdSmsChannelDto['config'])
    : null;
  const origins = widgetConfig?.originAllowlist ?? [];

  const isDeactivated = !channel.active;
  const awaitingCredentials = channel.needsCredentials === true;
  const needsActivation = isDeactivated && !awaitingCredentials;
  const canEdit =
    !awaitingCredentials &&
    (isEmail || isTwilioSms || isMessageBirdSms || isVapiVoice || isThrellVoice);

  const kind = isChat
    ? t('typeChat')
    : isEmail
      ? t('typeEmail')
      : channel.type === 'sms'
        ? t('kindSms')
        : t('kindVoice');

  const identifier = isChat
    ? origins.length > 0
      ? origins.join(', ')
      : t('anyOrigin')
    : isEmail
      ? (emailConfig?.addressing?.fromAddress ?? null)
      : isTwilioSms && smsConfig?.fromNumber
        ? formatPhoneNumber(smsConfig.fromNumber)
        : isMessageBirdSms && mbSmsConfig?.originator
          ? formatPhoneNumber(mbSmsConfig.originator)
          : null;

  const vendorName =
    isChat || isEmail
      ? null
      : (vendorLabel ?? channel.vendor.charAt(0).toUpperCase() + channel.vendor.slice(1));

  const description = [kind, identifier, vendorName].filter(Boolean).join('\u00a0· ');

  const relayAddress =
    emailConfig?.inbound?.provider === 'relay' ? emailConfig.inbound.address : null;
  const voiceNote = isChat ? widgetVoiceNote(widgetConfig?.voiceChannelId, voiceChannels, t) : null;
  const sourcesNote = channelSourcesSummary(sources);
  const pendingNote = awaitingCredentials && !isChat && !isEmail;
  const anyOriginNote = isChat && origins.length === 0;

  const badge = awaitingCredentials ? (
    <Pill tone="review">{t('status.awaitingCredentials')}</Pill>
  ) : isDeactivated ? (
    <Pill tone="danger">
      {t('status.deactivated')}
    </Pill>
  ) : alerts.some((a) => a.source === 'channel_outbound') ? (
    <Pill tone="danger">{t('status.outboundFailing')}</Pill>
  ) : alerts.length > 0 ? (
    <Pill tone="danger">{t('status.inboundFailing')}</Pill>
  ) : undefined;

  const hasBelow =
    alerts.length > 0 ||
    pendingNote ||
    anyOriginNote ||
    voiceNote !== null ||
    Boolean(sourcesNote.spaces) ||
    Boolean(sourcesNote.connections) ||
    relayAddress !== null;

  const below = hasBelow ? (
    <div className="space-y-1 text-[13px] leading-[1.45] text-ink-mute">
      {alerts.map((a) => (
        <ChannelAlertNote key={a.id} alert={a} channel={channel} t={t} />
      ))}
      {pendingNote && <p>{t('descriptions.pendingCredentials')}</p>}
      {anyOriginNote && <p>{t('descriptions.chatAnyOrigin')}</p>}
      {voiceNote && (
        <p
          className={cn(
            'flex items-center gap-1.5',
            voiceNote.warn && 'text-ink dark:text-foreground',
          )}
        >
          <Phone aria-hidden className="size-3 shrink-0" />
          {voiceNote.text}
        </p>
      )}
      {sourcesNote.spaces && (
        <p className="flex items-center gap-1.5">
          <BookOpen aria-hidden className="size-3 shrink-0" />
          <span className="truncate" title={sourcesNote.spaces}>
            {t('knowledge.cardSpaces', { names: sourcesNote.spaces })}
          </span>
        </p>
      )}
      {sourcesNote.connections && (
        <p className="flex items-center gap-1.5">
          <Plug aria-hidden className="size-3 shrink-0" />
          <span className="truncate" title={sourcesNote.connections}>
            {t('knowledge.cardConnections', { names: sourcesNote.connections })}
          </span>
        </p>
      )}
      {relayAddress && (
        <div>
          <p>{t('email.relayCardPrefix')}</p>
          <p className="mt-0.5 flex items-start gap-1.5">
            <span className="break-all font-mono font-medium text-ink dark:text-foreground">
              {relayAddress}
            </span>
            <InlineCopyButton value={relayAddress} label={t('email.relayAddressLabel')} />
          </p>
        </div>
      )}
    </div>
  ) : undefined;

  const editAction = isChat ? (
    <SettingsRowAction onClick={onEdit}>{tCommon('edit')}</SettingsRowAction>
  ) : awaitingCredentials && canEnterCredentials ? (
    <SettingsRowAction onClick={onEnterCredentials}>
      {t('enterCredentials.button')}
    </SettingsRowAction>
  ) : canEdit ? (
    <SettingsRowAction onClick={onEdit}>{tCommon('edit')}</SettingsRowAction>
  ) : null;

  return (
    <SettingsCard
      leading={<ChannelIcon channelType={channel.type} />}
      title={channel.name}
      badge={badge}
      description={description}
      below={below}
      action={
        <>
          {needsActivation && (
            <SettingsRowAction onClick={onActivate}>{t('status.activate')}</SettingsRowAction>
          )}
          {editAction}
          <CardMenu label={t('moreActions')}>
            {isChat && (
              <>
                <DropdownMenuItem onClick={onShowEmbed}>{t('showEmbed')}</DropdownMenuItem>
                <DropdownMenuItem onClick={onRotate}>{t('rotateKey')}</DropdownMenuItem>
                <DropdownMenuItem onClick={onRotateIdentity}>
                  {t('rotateIdentity')}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
              </>
            )}
            {!awaitingCredentials && isEmail && (
              <>
                <DropdownMenuItem onClick={onSendTest}>{t('sendTestEmail')}</DropdownMenuItem>
                <DropdownMenuSeparator />
              </>
            )}
            {!awaitingCredentials && isTwilioSms && (
              <>
                <DropdownMenuItem onClick={onSendTest}>
                  {t('twilioSms.sendTest')}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
              </>
            )}
            {!awaitingCredentials && isMessageBirdSms && (
              <>
                <DropdownMenuItem onClick={onSendTest}>
                  {t('messageBirdSms.sendTest')}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
              </>
            )}
            {!awaitingCredentials && isVapiVoice && (
              <>
                <DropdownMenuItem onClick={onSendTest}>{t('vapi.placeCall')}</DropdownMenuItem>
                <DropdownMenuSeparator />
              </>
            )}
            {!awaitingCredentials && isThrellVoice && (
              <>
                <DropdownMenuItem onClick={onSendTest}>
                  {t('threll.placeCall')}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
              </>
            )}
            <DropdownMenuItem className="text-destructive" onClick={onDelete}>
              {t('deleteChannel')}
            </DropdownMenuItem>
          </CardMenu>
        </>
      }
    />
  );
}

function widgetVoiceNote(
  voiceChannelId: string | undefined,
  voiceChannels: readonly VoiceChannelOption[],
  t: ReturnType<typeof useTranslations<'dashboard.channels'>>,
): { text: string; warn: boolean } | null {
  if (voiceChannelId) {
    const linked = voiceChannels.find((c) => c.id === voiceChannelId);
    if (!linked) return { text: t('widgetVoice.cardMissing'), warn: true };
    return linked.active
      ? { text: t('widgetVoice.cardLinked', { name: linked.name }), warn: false }
      : { text: t('widgetVoice.cardLinkedInactive', { name: linked.name }), warn: true };
  }
  const active = voiceChannels.filter((c) => c.active);
  if (active.length === 0) return null;
  if (active.length > 1) return { text: t('widgetVoice.cardAmbiguous'), warn: true };
  return { text: t('widgetVoice.cardLinked', { name: active[0]!.name }), warn: false };
}

function ChannelAlertNote({
  alert,
  channel,
  t,
}: {
  alert: ChannelAlertDto;
  channel: ChannelDto;
  t: ReturnType<typeof useTranslations<'dashboard.channels'>>;
}) {
  const isDeactivated = !channel.active;
  const attempt = alert.metadata.attemptCount ?? 1;
  const threshold = alert.metadata.threshold ?? 5;
  const message =
    alert.source === 'channel_outbound'
      ? t('status.outboundFailingMessage', { count: alert.metadata.undeliveredCount ?? 1 })
      : isDeactivated
        ? t('status.deactivatedMessage', { threshold })
        : alert.metadata.failureKind === 'transient'
          ? t('status.retryingMessage', { attempt })
          : t('status.failingMessage', { attempt, threshold });
  const cause = describeChannelError(alert.detail);
  return (
    <div className="min-w-0">
      <p className="truncate text-ink dark:text-foreground">{message}</p>
      {cause ? (
        <p className="mt-0.5 text-ink-soft dark:text-foreground/80">
          {cause.kind === 'hostNotFound'
            ? t('status.cause.hostNotFound', { host: cause.host })
            : t(`status.cause.${cause.kind}`)}
        </p>
      ) : null}
      {alert.detail && (
        <p title={alert.detail} className="mt-0.5 truncate font-mono">
          {alert.detail}
        </p>
      )}
    </div>
  );
}

type ChannelVendor = 'twilio' | 'messagebird' | 'vapi' | 'threll';

function VendorLogo({
  vendor,
  className,
}: {
  vendor: ChannelVendor;
  className?: string;
}) {
  const Logo =
    vendor === 'twilio'
      ? TwilioLogo
      : vendor === 'messagebird'
        ? MessageBirdLogo
        : vendor === 'threll'
          ? ThrellLogo
          : VapiLogo;
  const colorClass =
    vendor === 'twilio'
      ? ''
      : 'text-ink dark:text-foreground';
  return <Logo className={cn('shrink-0', colorClass, className)} />;
}

interface VendorPickerOption<V extends string> {
  id: V;
  label: string;
}

function VendorPicker<V extends ChannelVendor>({
  options,
  value,
  onChange,
}: {
  options: ReadonlyArray<VendorPickerOption<V>>;
  value: V;
  onChange: (next: V) => void;
}) {
  return (
    <div className="flex rounded-full bg-paper-deep p-1 gap-1 dark:bg-white/[0.06]">
      {options.map((opt) => {
        const selected = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            aria-pressed={selected}
            className={cn(
              'flex flex-1 items-center justify-center gap-2 rounded-full px-3 py-1.5 text-[14.5px] transition-colors',
              selected
                ? 'bg-paper text-ink shadow-sm dark:bg-secondary dark:text-foreground'
                : 'text-muted-foreground hover:text-ink dark:hover:text-foreground',
            )}
          >
            <VendorLogo vendor={opt.id} className="size-4" />
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

type TwilioSender = 'number' | 'service';

function WidgetVoiceChannelField({
  voiceChannels,
  value,
  onChange,
}: {
  voiceChannels: readonly VoiceChannelOption[];
  value: string;
  onChange: (next: string) => void;
}) {
  const t = useTranslations('dashboard.channels');
  if (voiceChannels.length === 0 && !value) return null;
  const active = voiceChannels.filter((c) => c.active);
  const missing = value !== '' && !voiceChannels.some((c) => c.id === value);
  return (
    <FormField label={t('widgetVoice.label')} hint={t('widgetVoice.hint')}>
      <NativeSelect value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">
          {active.length === 1
            ? t('widgetVoice.automaticOnly', { name: active[0]!.name })
            : t('widgetVoice.automatic')}
        </option>
        {voiceChannels.map((c) => (
          <option key={c.id} value={c.id}>
            {c.active ? c.name : t('widgetVoice.inactiveOption', { name: c.name })}
          </option>
        ))}
        {missing && (
          <option value={value} disabled>
            {t('widgetVoice.missingOption')}
          </option>
        )}
      </NativeSelect>
    </FormField>
  );
}

function parseOriginAllowlist(raw: string): string[] {
  return raw
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

const channelDialogContentClass = 'flex max-h-[90vh] flex-col sm:max-w-[600px]';

function useChannelDialogTab(open: boolean) {
  const [tab, setTab] = useState<ChannelDialogTab>('channel');
  useEffect(() => {
    if (open) setTab('channel');
  }, [open]);
  return [tab, setTab] as const;
}

function WidgetAgentModeField({
  value,
  onChange,
  error,
}: {
  value: AgentMode | null;
  onChange: (next: AgentMode) => void;
  error?: string | null;
}) {
  const t = useTranslations('dashboard.channels');
  return (
    <FormField label={t('agentReplies.heading')} hint={t('agentReplies.hintWidget')} error={error}>
      <Segmented<AgentMode>
        label={t('agentReplies.heading')}
        options={[
          { value: 'off', label: t('agentReplies.segmentOff') },
          { value: 'draft_only', label: t('agentReplies.segmentDraft') },
          { value: 'auto', label: t('agentReplies.segmentAuto') },
        ]}
        value={value}
        onChange={onChange}
        className="[&>button]:py-2"
      />
    </FormField>
  );
}

function CreateWidgetDialog({
  open,
  onOpenChange,
  voiceChannels,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  voiceChannels: readonly VoiceChannelOption[];
  onCreated: () => void;
}) {
  const t = useTranslations('dashboard.channels');
  const tCommon = useTranslations('common');
  const translate = useTranslateError();
  const [name, setName] = useState('');
  const [originAllowlist, setOriginAllowlist] = useState('');
  const [originsError, setOriginsError] = useState<string | null>(null);
  const [voiceChannelId, setVoiceChannelId] = useState('');
  const [defaultAgentMode, setDefaultAgentMode] = useState<AgentMode | null>(null);
  const [agentModeError, setAgentModeError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<CreatedWidget | null>(null);
  const [submitError, setSubmitError] = useState<FormErrorDetail | null>(null);
  const [tab, setTab] = useChannelDialogTab(open);
  const knowledge = useChannelKnowledge(open, undefined);

  useEffect(() => {
    if (open) {
      setName('');
      setOriginAllowlist('');
      setOriginsError(null);
      setVoiceChannelId('');
      setDefaultAgentMode(null);
      setAgentModeError(null);
      setCreated(null);
      setSubmitError(null);
      setCreating(false);
    }
  }, [open]);

  async function submit() {
    if (!name.trim()) return;
    if (!defaultAgentMode) {
      setAgentModeError(t('agentReplies.required'));
      setTab('channel');
      return;
    }
    const allowlist = parseOriginAllowlist(originAllowlist);
    const parsed = CreateWidgetBody.safeParse({
      name: name.trim(),
      defaultAgentMode,
      originAllowlist: allowlist,
      voiceChannelId: voiceChannelId || undefined,
    });
    if (!parsed.success) {
      const issue = parsed.error.issues.find(
        (i) => Array.isArray(i.path) && i.path[0] === 'originAllowlist',
      );
      const badIndex = issue?.path[1];
      const badValue = typeof badIndex === 'number' ? allowlist[badIndex] : undefined;
      setOriginsError(t('originsInvalid', { invalid: badValue ?? allowlist.join(', ') }));
      setTab('channel');
      return;
    }
    setOriginsError(null);
    setCreating(true);
    setSubmitError(null);
    try {
      const result = await api<CreatedWidget>('/v1/conversations/channels/widget', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      const knowledgeError = await knowledge.commit(result.id);
      if (knowledgeError) notify.error(knowledgeError.message);
      setCreated(result);
      onCreated();
    } catch (err) {
      setSubmitError(toFormError(err, translate(err) || t('errors.create')));
    } finally {
      setCreating(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={created ? undefined : channelDialogContentClass}>
        {created ? (
          <>
            <DialogHeader>
              <DialogTitle>{t('createdTitle')}</DialogTitle>
              <DialogDescription>
                {t('createdDescription', { name: created.name })}
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-4 mt-2">
              <CopyableSecret label={t('keyLabelWidget')} value={created.widgetKey} />
              {created.identityVerificationSecret && (
                <CopyableSecret
                  label={t('keyLabelIdentitySecret')}
                  value={created.identityVerificationSecret}
                  hint={t('identitySecretHint')}
                />
              )}
            </div>
            <DialogFooter className={dialogFooterClass}>
              <Button
                variant="accent"
                className={dialogButtonClass}
                onClick={() => onOpenChange(false)}
              >
                {tCommon('gotIt')}
              </Button>
            </DialogFooter>
          </>
        ) : (
          <ChannelDialogShell
            eyebrow={t('knowledge.eyebrowNew', { kind: t('typeChat') })}
            title={t('createWidgetTitle')}
            description={t('createWidgetDescription')}
            tab={tab}
            onTabChange={setTab}
            knowledge={knowledge}
            channelName={name}
            onSubmit={() => void submit()}
            submitError={submitError}
            channelPanel={
              <div className="flex flex-col gap-4 pt-5">
                <FormField label={t('nameLabel')} hint={t('nameHint')}>
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={t('namePlaceholder')}
                    required
                    autoFocus
                  />
                </FormField>
                <FormField label={t('originsLabel')} hint={t('originsHint')}>
                  <Input
                    value={originAllowlist}
                    onChange={(e) => {
                      setOriginAllowlist(e.target.value);
                      if (originsError) setOriginsError(null);
                    }}
                    placeholder="https://example.com, https://www.example.com"
                    required={widgetAllowlistRequired()}
                    aria-invalid={originsError ? true : undefined}
                  />
                  {originsError && (
                    <p className="text-[14.5px] text-destructive" role="alert">
                      {originsError}
                    </p>
                  )}
                </FormField>
                <WidgetAgentModeField
                  value={defaultAgentMode}
                  onChange={(next) => {
                    setDefaultAgentMode(next);
                    setAgentModeError(null);
                  }}
                  error={agentModeError}
                />
                <WidgetVoiceChannelField
                  voiceChannels={voiceChannels}
                  value={voiceChannelId}
                  onChange={setVoiceChannelId}
                />
              </div>
            }
            actions={
              <>
                <Button
                  type="button"
                  variant="outline"
                  className={dialogButtonClass}
                  onClick={() => onOpenChange(false)}
                >
                  {tCommon('cancel')}
                </Button>
                <Button
                  type="submit"
                  variant="accent"
                  className={dialogButtonClass}
                  disabled={creating}
                >
                  {creating ? tCommon('creating') : t('createWidget')}
                  <span aria-hidden className="ml-1 font-mono">↵</span>
                </Button>
              </>
            }
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function EditWidgetDialog({
  channel,
  sources,
  voiceChannels,
  onOpenChange,
  onSaved,
}: {
  channel: WidgetChannelDto;
  sources: ChannelSources | undefined;
  voiceChannels: readonly VoiceChannelOption[];
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const t = useTranslations('dashboard.channels');
  const tCommon = useTranslations('common');
  const translate = useTranslateError();
  const [name, setName] = useState(channel.name);
  const [originAllowlist, setOriginAllowlist] = useState(
    (channel.config.originAllowlist ?? []).join(', '),
  );
  const [originsError, setOriginsError] = useState<string | null>(null);
  const [voiceChannelId, setVoiceChannelId] = useState(channel.config.voiceChannelId ?? '');
  const [defaultAgentMode, setDefaultAgentMode] = useState<AgentMode | null>(
    channel.defaultAgentMode ?? null,
  );
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<FormErrorDetail | null>(null);
  const [tab, setTab] = useChannelDialogTab(true);
  const knowledge = useChannelKnowledge(true, sources);

  async function submit() {
    const trimmedName = name.trim();
    if (!trimmedName) return;
    const allowlist = parseOriginAllowlist(originAllowlist);
    const previous = channel.config.originAllowlist ?? [];
    const originsChanged =
      allowlist.length !== previous.length || allowlist.some((o, i) => o !== previous[i]);
    const parsed = UpdateWidgetBody.safeParse({
      name: trimmedName !== channel.name ? trimmedName : undefined,
      originAllowlist: originsChanged ? allowlist : undefined,
      voiceChannelId: voiceChannelId || null,
      defaultAgentMode: defaultAgentMode ?? undefined,
    });
    if (!parsed.success) {
      const issue = parsed.error.issues.find(
        (i) => Array.isArray(i.path) && i.path[0] === 'originAllowlist',
      );
      const badIndex = issue?.path[1];
      const badValue = typeof badIndex === 'number' ? allowlist[badIndex] : undefined;
      setOriginsError(t('originsInvalid', { invalid: badValue ?? allowlist.join(', ') }));
      setTab('channel');
      return;
    }
    setOriginsError(null);
    setSaving(true);
    setSubmitError(null);
    try {
      await api(`/v1/conversations/channels/widget/${channel.id}`, {
        method: 'PATCH',
        body: JSON.stringify(parsed.data),
      });
    } catch (err) {
      setSubmitError(toFormError(err, translate(err) || t('errors.updateWidget')));
      setSaving(false);
      return;
    }
    const knowledgeError = await knowledge.commit(channel.id);
    setSaving(false);
    onSaved();
    if (knowledgeError) {
      setSubmitError(knowledgeError);
      setTab('knowledge');
      return;
    }
    notify.success(tCommon('saved'));
    onOpenChange(false);
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className={channelDialogContentClass}>
        <ChannelDialogShell
          eyebrow={t('knowledge.eyebrow', { kind: t('typeChat'), name: channel.name })}
          title={t('editWidgetTitle')}
          description={t('editWidgetDescription', { name: channel.name })}
          tab={tab}
          onTabChange={setTab}
          knowledge={knowledge}
          channelName={name}
          onSubmit={() => void submit()}
          submitError={submitError}
          channelPanel={
            <div className="flex flex-col gap-4 pt-5">
              <FormField label={t('nameLabel')} hint={t('nameHint')}>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t('namePlaceholder')}
                  required
                  autoFocus
                />
              </FormField>
              <FormField label={t('originsLabel')} hint={t('originsHint')}>
                <Input
                  value={originAllowlist}
                  onChange={(e) => {
                    setOriginAllowlist(e.target.value);
                    if (originsError) setOriginsError(null);
                  }}
                  placeholder="https://example.com, https://www.example.com"
                  required={widgetAllowlistRequired()}
                  aria-invalid={originsError ? true : undefined}
                />
                {originsError && (
                  <p className="text-[14.5px] text-destructive" role="alert">
                    {originsError}
                  </p>
                )}
              </FormField>
              <WidgetAgentModeField value={defaultAgentMode} onChange={setDefaultAgentMode} />
              <WidgetVoiceChannelField
                voiceChannels={voiceChannels}
                value={voiceChannelId}
                onChange={setVoiceChannelId}
              />
            </div>
          }
          actions={
            <ChannelDialogActions
              saving={saving}
              label={tCommon('saveChanges')}
              savingLabel={tCommon('saving')}
              onCancel={() => onOpenChange(false)}
            />
          }
        />
      </DialogContent>
    </Dialog>
  );
}

function ChannelDialogActions({
  saving,
  label,
  savingLabel,
  onCancel,
}: {
  saving: boolean;
  label: string;
  savingLabel: string;
  onCancel: () => void;
}) {
  const tCommon = useTranslations('common');
  return (
    <>
      <Button
        type="button"
        variant="outline"
        className={dialogButtonClass}
        onClick={onCancel}
        disabled={saving}
      >
        {tCommon('cancel')}
      </Button>
      <Button
        type="submit"
        variant="accent"
        className={dialogButtonClass}
        disabled={saving}
        pending={saving}
      >
        {saving ? savingLabel : label}
        <span aria-hidden className="ml-1 font-mono">↵</span>
      </Button>
    </>
  );
}

function zodIssuesToFieldErrors(
  issues: ReadonlyArray<{ path: ReadonlyArray<PropertyKey> }>,
  t: ReturnType<typeof useTranslations<'dashboard.channels'>>,
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of issues) {
    const path = issue.path;
    const last = path[path.length - 1];
    const parent = path[path.length - 2];
    if (last === 'fromAddress') {
      errors.fromAddress = t('email.fromAddressInvalid');
    } else if (last === 'host') {
      if (parent === 'outbound') errors.smtpHost = t('email.hostInvalid');
      else if (parent === 'inbound') errors.imapHost = t('email.hostInvalid');
    } else if (last === 'port') {
      if (parent === 'outbound') errors.smtpPort = t('email.portInvalid');
      else if (parent === 'inbound') errors.imapPort = t('email.portInvalid');
    } else if (last === 'fromNumber' || last === 'to') {
      errors[last] = t('errors.phoneNumberInvalid');
    } else if (typeof last === 'string') {
      errors[last] = t('errors.valueInvalid');
    }
  }
  return errors;
}

function zodIssuesToErrorMessage(
  issues: ReadonlyArray<{ path: ReadonlyArray<PropertyKey> }>,
  t: ReturnType<typeof useTranslations<'dashboard.channels'>>,
): string {
  return issues.some((i) => i.path[i.path.length - 1] === 'to')
    ? t('errors.phoneNumberInvalid')
    : t('errors.valueInvalid');
}

function widgetAllowlistRequired(): boolean {
  const raw = process.env.NEXT_PUBLIC_WIDGET_REQUIRE_ALLOWLIST?.trim().toLowerCase();
  return raw === '1' || raw === 'true';
}

function probeFailureDetail(probe: { smtp: string; imap: string }): string {
  const parts: string[] = [];
  if (probe.smtp !== 'ok') parts.push(`SMTP — ${stripProbeErrorPrefix(probe.smtp)}`);
  if (probe.imap.startsWith('error')) parts.push(`IMAP — ${stripProbeErrorPrefix(probe.imap)}`);
  return parts.join(' · ');
}

function stripProbeErrorPrefix(value: string): string {
  return value.startsWith('error: ') ? value.slice('error: '.length) : value;
}

function hostMoved(stored: string | undefined, current: string): boolean {
  if (!stored) return false;
  return stored.trim().toLowerCase() !== current.trim().toLowerCase();
}

function parsePositiveInt(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const n = Number.parseInt(trimmed, 10);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n;
}

type AgentMode = 'auto' | 'draft_only' | 'off';

const SMTP_ERROR_KEYS = ['smtpHost', 'smtpPort', 'username', 'password'];

function DialogSection({
  label,
  last,
  className,
  children,
}: {
  label?: string;
  last?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        'flex flex-col gap-3.5 py-5',
        !last && 'border-b-[1px] border-rule-soft dark:border-rule-on-dark',
        className,
      )}
    >
      {label ? (
        <span className="text-[13px] text-ink-soft dark:text-foreground/70 font-medium">
          {label}
        </span>
      ) : null}
      {children}
    </div>
  );
}

function TextLinkButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="border-b-[1px] border-current text-[13px] text-cobalt hover:text-cobalt-deep dark:text-cobalt-soft"
    >
      {children}
    </button>
  );
}

function CheckField({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 text-[14.5px] text-ink dark:text-foreground">
      <input
        type="checkbox"
        className="mt-0.5 size-4 shrink-0 accent-ink dark:accent-foreground"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>
        {label}
        {hint ? (
          <span className="mt-0.5 block text-[13px] leading-[1.5] text-ink-mute">{hint}</span>
        ) : null}
      </span>
    </label>
  );
}

function RelayAddressBar({ address }: { address: string }) {
  const tCommon = useTranslations('common');
  const { copied, copy } = useCopy();
  return (
    <div className="flex items-center justify-between gap-3 rounded-card bg-paper-deep px-3.5 py-2.5 dark:bg-secondary">
      <span className="min-w-0 break-all font-mono text-[13px] font-medium text-ink dark:text-foreground">
        {address}
      </span>
      <TextLinkButton onClick={() => copy(address)}>
        {copied ? tCommon('copied') : tCommon('copy')}
      </TextLinkButton>
    </div>
  );
}

function EmailChannelDialog({
  open,
  onOpenChange,
  onSaved,
  editChannel,
  sources,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
  editChannel: EmailChannelDto | null;
  sources: ChannelSources | undefined;
}) {
  const [isEdit, setIsEdit] = useState(editChannel !== null);
  const t = useTranslations('dashboard.channels');
  const tCommon = useTranslations('common');
  const translate = useTranslateError();
  const [name, setName] = useState('');
  const [defaultAgentMode, setDefaultAgentMode] = useState<AgentMode | null>(null);
  const [fromAddress, setFromAddress] = useState('');
  const [fromName, setFromName] = useState('');
  const [smtpHost, setSmtpHost] = useState('');
  const [smtpPort, setSmtpPort] = useState('587');
  const [smtpSecure, setSmtpSecure] = useState(false);
  const [smtpUsername, setSmtpUsername] = useState('');
  const [smtpPassword, setSmtpPassword] = useState('');
  const [smtpOpen, setSmtpOpen] = useState(true);
  const [trackOpens, setTrackOpens] = useState(false);
  const [inboundMode, setInboundMode] = useState<InboundMode>('none');
  const [imapHost, setImapHost] = useState('');
  const [imapPort, setImapPort] = useState('993');
  const [imapSecure, setImapSecure] = useState(true);
  const [imapUsername, setImapUsername] = useState('');
  const [imapPassword, setImapPassword] = useState('');
  const [imapMailbox, setImapMailbox] = useState('');
  const [relayAddress, setRelayAddress] = useState('');
  const [relayEnabled, setRelayEnabled] = useState(false);
  const [createdRelayAddress, setCreatedRelayAddress] = useState<string | null>(null);
  const [limitSending, setLimitSending] = useState(false);
  const [perDayMax, setPerDayMax] = useState('');
  const [perHourMax, setPerHourMax] = useState('');
  const [deliveryOpen, setDeliveryOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [submitError, setSubmitError] = useState<FormErrorDetail | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [tab, setTab] = useChannelDialogTab(open);
  const knowledge = useChannelKnowledge(open, sources);
  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  useEffect(() => {
    if (!open) return;
    setIsEdit(editChannel !== null);
    const cfg = editChannel?.config;
    setName(editChannel?.name ?? '');
    setDefaultAgentMode(cfg?.inbound ? (editChannel?.defaultAgentMode ?? null) : null);
    setFromAddress(cfg?.addressing?.fromAddress ?? '');
    setFromName(cfg?.addressing?.fromName ?? '');
    setSmtpHost(cfg?.outbound?.host ?? '');
    setSmtpPort(cfg?.outbound?.port != null ? String(cfg.outbound.port) : '587');
    setSmtpSecure(cfg?.outbound?.secure ?? false);
    setSmtpUsername(cfg?.outbound?.username ?? '');
    setSmtpPassword('');
    setSmtpOpen(!cfg?.outbound?.host);
    setTrackOpens(cfg?.outbound?.trackOpens ?? false);
    const imap = cfg?.inbound?.provider === 'imap' ? cfg.inbound : null;
    const relay = cfg?.inbound?.provider === 'relay' ? cfg.inbound : null;
    setInboundMode(cfg?.inbound?.provider ?? 'none');
    setImapHost(imap?.host ?? '');
    setImapPort(imap?.port != null ? String(imap.port) : '993');
    setImapSecure(imap?.secure ?? true);
    setImapUsername(imap?.username ?? '');
    setImapPassword('');
    setImapMailbox(imap?.mailbox ?? '');
    setRelayAddress(relay?.address ?? '');
    setLimitSending(cfg?.sendLimits?.perDayMax != null || cfg?.sendLimits?.perHourMax != null);
    setPerDayMax(
      cfg?.sendLimits?.perDayMax != null ? String(cfg.sendLimits.perDayMax) : '',
    );
    setPerHourMax(
      cfg?.sendLimits?.perHourMax != null ? String(cfg.sendLimits.perHourMax) : '',
    );
    setDeliveryOpen(false);
    setSubmitError(null);
    setFieldErrors({});
    setCreating(false);
    setCreatedRelayAddress(null);
  }, [open, editChannel]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    void api<{ relay?: { enabled?: boolean } }>(
      '/v1/conversations/channels/email/capabilities',
    )
      .then((res) => {
        if (!active) return;
        setRelayEnabled(res.relay?.enabled === true);
      })
      .catch(() => {
        if (!active) return;
        setRelayEnabled(false);
      });
    return () => {
      active = false;
    };
  }, [open]);

  const storedImap = editChannel?.config.inbound?.provider === 'imap' ? editChannel.config.inbound : null;
  const smtpHostMoved =
    isEdit && hostMoved(editChannel?.config.outbound?.host, smtpHost);
  const imapHostMoved =
    isEdit && inboundMode === 'imap' && storedImap !== null && hostMoved(storedImap.host, imapHost);

  async function submit() {
    if (!name.trim() || !fromAddress.trim() || !smtpHost.trim()) return;
    if (!isEdit && !smtpPassword) return;
    if ((smtpHostMoved && !smtpPassword) || (imapHostMoved && !imapPassword)) {
      setFieldErrors((prev) => ({
        ...prev,
        ...(smtpHostMoved && !smtpPassword ? { password: t('email.passwordAgain') } : {}),
        ...(imapHostMoved && !imapPassword ? { imapPassword: t('email.passwordAgain') } : {}),
      }));
      if (smtpHostMoved && !smtpPassword) setSmtpOpen(true);
      setTab('channel');
      return;
    }
    if (inboundMode !== 'none' && !defaultAgentMode) {
      setFieldErrors((prev) => ({ ...prev, defaultAgentMode: t('agentReplies.required') }));
      setTab('channel');
      return;
    }
    const payload = {
      ...(isEdit && editChannel ? { channelId: editChannel.id } : {}),
      name: name.trim(),
      ...(defaultAgentMode ? { defaultAgentMode } : {}),
      config: {
        addressing: {
          fromAddress: fromAddress.trim(),
          ...(fromName.trim() ? { fromName: fromName.trim() } : {}),
        },
        outbound: {
          provider: 'smtp' as const,
          host: smtpHost.trim(),
          port: Number.parseInt(smtpPort, 10),
          secure: smtpSecure,
          username: smtpUsername.trim(),
          ...(smtpPassword ? { password: smtpPassword } : {}),
          trackOpens,
        },
        ...(inboundMode === 'imap'
          ? {
              inbound: {
                provider: 'imap' as const,
                host: imapHost.trim(),
                port: Number.parseInt(imapPort, 10),
                secure: imapSecure,
                username: imapUsername.trim(),
                ...(imapPassword ? { password: imapPassword } : {}),
                ...(imapMailbox.trim() ? { mailbox: imapMailbox.trim() } : {}),
              },
            }
          : {}),
        ...(inboundMode === 'relay' ? { inbound: { provider: 'relay' as const } } : {}),
        ...(() => {
          if (!limitSending) return {};
          const sendLimits: { perDayMax?: number; perHourMax?: number } = {};
          const day = parsePositiveInt(perDayMax);
          const hour = parsePositiveInt(perHourMax);
          if (day !== null) sendLimits.perDayMax = day;
          if (hour !== null) sendLimits.perHourMax = hour;
          return Object.keys(sendLimits).length > 0 ? { sendLimits } : {};
        })(),
      },
    };
    const parsed = SetupEmailBody.safeParse(payload);
    if (!parsed.success) {
      const errors = zodIssuesToFieldErrors(parsed.error.issues, t);
      setFieldErrors(errors);
      if (SMTP_ERROR_KEYS.some((k) => errors[k])) setSmtpOpen(true);
      setTab('channel');
      return;
    }
    setFieldErrors({});
    setCreating(true);
    setSubmitError(null);
    try {
      const saved = await api<{
        id: string;
        active: boolean;
        probe?: { smtp: string; imap: string };
        config?: { inbound?: { provider?: string; address?: string } };
      }>('/v1/conversations/channels/email', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      const knowledgeError = await knowledge.commit(saved.id);
      onSaved();
      if (knowledgeError) {
        if (!isEdit) {
          notify.error(knowledgeError.message);
        } else {
          setSubmitError(knowledgeError);
          setTab('knowledge');
          return;
        }
      }
      if (saved.probe && !saved.active) {
        setSubmitError(
          toFormError(
            null,
            t('email.savedStillFailing', {
              detail: probeFailureDetail(saved.probe),
            }),
          ),
        );
        setTab('channel');
        if (saved.probe.smtp !== 'ok') setSmtpOpen(true);
        return;
      }
      const minted =
        saved.config?.inbound?.provider === 'relay' ? (saved.config.inbound.address ?? '') : '';
      if (!isEdit && minted) {
        setCreatedRelayAddress(minted);
        return;
      }
      onOpenChange(false);
    } catch (err) {
      setSubmitError(
        toFormError(err, translate(err) || t(isEdit ? 'errors.updateEmail' : 'errors.createEmail')),
      );
    } finally {
      setCreating(false);
    }
  }

  if (createdRelayAddress) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('email.relayCreatedTitle')}</DialogTitle>
            <DialogDescription>
              {t('email.relayCreatedDescription', { name: name.trim() })}
            </DialogDescription>
          </DialogHeader>
          <div className="mt-2 flex flex-col gap-4">
            <CopyableSecret
              label={t('email.relayAddressLabel')}
              value={createdRelayAddress}
              hint={t('email.relayAddressHint')}
            />
          </div>
          <DialogFooter className={dialogFooterClass}>
            <Button
              variant="accent"
              className={dialogButtonClass}
              onClick={() => onOpenChange(false)}
            >
              {tCommon('gotIt')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  const storedPasswordPlaceholder = isEdit ? t('email.passwordStored') : '••••••••';
  const deliverySummary = [
    trackOpens ? t('email.delivery.trackingOn') : t('email.delivery.trackingOff'),
    (() => {
      const day = limitSending ? parsePositiveInt(perDayMax) : null;
      const hour = limitSending ? parsePositiveInt(perHourMax) : null;
      if (day === null && hour === null) return t('email.delivery.noLimit');
      return [
        day !== null ? t('email.delivery.perDay', { count: day }) : null,
        hour !== null ? t('email.delivery.perHour', { count: hour }) : null,
      ]
        .filter(Boolean)
        .join(', ');
    })(),
  ].join(' · ');
  const smtpSummary = [
    `${smtpHost}:${smtpPort}`,
    smtpSecure ? t('email.securityTls') : t('email.securityStarttls'),
    smtpUsername,
  ]
    .filter(Boolean)
    .join(' · ');

  const channelPanel = (
    <div className="flex flex-col">
      <DialogSection>
        <FormField label={t('nameLabel')}>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. support-inbox"
            maxLength={120}
            required
          />
        </FormField>
      </DialogSection>

      <DialogSection label={t('email.outboundLabel')} className="pb-3.5">
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
          <FormField label={t('email.fromNameLabel')}>
            <Input
              value={fromName}
              onChange={(e) => setFromName(e.target.value)}
              placeholder="Acme Support"
              maxLength={120}
            />
          </FormField>
          <FormField label={t('email.fromAddressLabel')} error={fieldErrors.fromAddress}>
            <Input
              type="email"
              value={fromAddress}
              onChange={(e) => {
                setFromAddress(e.target.value);
                clearFieldError('fromAddress');
              }}
              placeholder="support@example.com"
              required
              aria-invalid={fieldErrors.fromAddress ? true : undefined}
            />
          </FormField>
        </div>
        <div className="flex flex-col gap-3.5">
        {smtpOpen ? (
          <>
            <div className="grid grid-cols-[minmax(0,1fr)_96px] gap-3">
              <FormField label={t('email.host')} error={fieldErrors.smtpHost}>
                <Input
                  value={smtpHost}
                  onChange={(e) => {
                    setSmtpHost(e.target.value);
                    clearFieldError('smtpHost');
                  }}
                  placeholder="smtp.example.com"
                  required
                  aria-invalid={fieldErrors.smtpHost ? true : undefined}
                />
              </FormField>
              <FormField label={t('email.port')} error={fieldErrors.smtpPort}>
                <Input
                  type="number"
                  value={smtpPort}
                  onChange={(e) => {
                    setSmtpPort(e.target.value);
                    clearFieldError('smtpPort');
                  }}
                  required
                  aria-invalid={fieldErrors.smtpPort ? true : undefined}
                />
              </FormField>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label={t('email.username')}>
                <Input
                  value={smtpUsername}
                  onChange={(e) => setSmtpUsername(e.target.value)}
                  required
                />
              </FormField>
              <FormField label={t('email.password')} error={fieldErrors.password}>
                <Input
                  type="password"
                  value={smtpPassword}
                  onChange={(e) => {
                    setSmtpPassword(e.target.value);
                    clearFieldError('password');
                  }}
                  placeholder={smtpHostMoved ? t('email.passwordAgain') : storedPasswordPlaceholder}
                  required={!isEdit || smtpHostMoved}
                  aria-invalid={fieldErrors.password ? true : undefined}
                />
              </FormField>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <CheckField checked={smtpSecure} onChange={setSmtpSecure} label={t('email.secure')} />
              {isEdit ? (
                <TextLinkButton onClick={() => setSmtpOpen(false)}>{tCommon('done')}</TextLinkButton>
              ) : null}
            </div>
          </>
        ) : (
          <div className="flex items-baseline justify-between gap-3">
            <p className="min-w-0 break-all font-mono text-[13px] text-ink dark:text-foreground">
              {smtpSummary}
            </p>
            <TextLinkButton onClick={() => setSmtpOpen(true)}>{t('email.change')}</TextLinkButton>
          </div>
        )}
        </div>
        <div className="flex flex-col gap-3.5 border-t-[1px] border-rule-soft pt-3.5 dark:border-rule-on-dark">
          <button
            type="button"
            aria-expanded={deliveryOpen}
            onClick={() => setDeliveryOpen((v) => !v)}
            className="flex items-baseline gap-3 text-left"
          >
            <span className="text-[14.5px] font-medium text-ink dark:text-foreground">
              {t('email.delivery.label')}
            </span>
            <span className="min-w-0 flex-1 truncate text-[13px] text-ink-mute">
              {deliverySummary}
            </span>
            <span aria-hidden className="font-mono text-[14.5px] text-ink dark:text-foreground">
              {deliveryOpen ? '−' : '+'}
            </span>
          </button>
          {deliveryOpen && (
            <>
              <CheckField
                checked={trackOpens}
                onChange={setTrackOpens}
                label={t('email.trackOpens')}
                hint={t('email.trackOpensHint')}
              />
              <CheckField
                checked={limitSending}
                onChange={setLimitSending}
                label={t('email.sendLimitsLabel')}
                hint={t('email.sendLimitsHelp')}
              />
              {limitSending && (
                <div className="grid grid-cols-1 gap-3 pl-[26px] sm:grid-cols-2">
                  <FormField label={t('email.perDayMax')}>
                    <Input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      step={1}
                      value={perDayMax}
                      onChange={(e) => setPerDayMax(e.target.value)}
                      placeholder={t('email.sendLimitsPlaceholder')}
                    />
                  </FormField>
                  <FormField label={t('email.perHourMax')}>
                    <Input
                      type="number"
                      inputMode="numeric"
                      min={1}
                      step={1}
                      value={perHourMax}
                      onChange={(e) => setPerHourMax(e.target.value)}
                      placeholder={t('email.sendLimitsPlaceholder')}
                    />
                  </FormField>
                </div>
              )}
            </>
          )}
        </div>
      </DialogSection>

      <DialogSection label={t('email.inboundLabel')} last={inboundMode === 'none'}>
        <FormField
          label={t('email.inboundModeLabel')}
          hint={t(`email.inboundModeHint.${inboundMode}`)}
        >
          <NativeSelect
            value={inboundMode}
            onChange={(e) => {
              setInboundMode(e.target.value as InboundMode);
              clearFieldError('imapHost');
              clearFieldError('imapPort');
            }}
          >
            <option value="none">{t('email.inboundModeNone')}</option>
            <option value="imap">{t('email.inboundModeImap')}</option>
            {(relayEnabled || inboundMode === 'relay') && (
              <option value="relay">{t('email.inboundModeRelay')}</option>
            )}
          </NativeSelect>
        </FormField>
        {inboundMode === 'relay' && relayAddress ? <RelayAddressBar address={relayAddress} /> : null}
        {inboundMode === 'imap' && (
          <>
            <div className="grid grid-cols-[minmax(0,1fr)_96px] gap-3">
              <FormField label={t('email.imapHost')} error={fieldErrors.imapHost}>
                <Input
                  value={imapHost}
                  onChange={(e) => {
                    setImapHost(e.target.value);
                    clearFieldError('imapHost');
                  }}
                  placeholder="imap.example.com"
                  required
                  aria-invalid={fieldErrors.imapHost ? true : undefined}
                />
              </FormField>
              <FormField label={t('email.port')} error={fieldErrors.imapPort}>
                <Input
                  type="number"
                  value={imapPort}
                  onChange={(e) => {
                    setImapPort(e.target.value);
                    clearFieldError('imapPort');
                  }}
                  required
                  aria-invalid={fieldErrors.imapPort ? true : undefined}
                />
              </FormField>
            </div>
            <CheckField checked={imapSecure} onChange={setImapSecure} label={t('email.secure')} />
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label={t('email.username')}>
                <Input
                  value={imapUsername}
                  onChange={(e) => setImapUsername(e.target.value)}
                  placeholder={fromAddress || undefined}
                  required
                />
              </FormField>
              <FormField label={t('email.password')} error={fieldErrors.imapPassword}>
                <Input
                  type="password"
                  value={imapPassword}
                  onChange={(e) => {
                    setImapPassword(e.target.value);
                    clearFieldError('imapPassword');
                  }}
                  placeholder={
                    imapHostMoved
                      ? t('email.passwordAgain')
                      : isEdit && storedImap
                        ? t('email.passwordStored')
                        : '••••••••'
                  }
                  required={!isEdit || !storedImap || imapHostMoved}
                  aria-invalid={fieldErrors.imapPassword ? true : undefined}
                />
              </FormField>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label={t('email.mailbox')}>
                <Input
                  value={imapMailbox}
                  onChange={(e) => setImapMailbox(e.target.value)}
                  placeholder="INBOX"
                  maxLength={120}
                />
              </FormField>
            </div>
          </>
        )}
      </DialogSection>

      {inboundMode !== 'none' && (
        <DialogSection label={t('agentReplies.heading')} last>
          <Segmented<AgentMode>
            label={t('agentReplies.heading')}
            options={[
              { value: 'off', label: t('agentReplies.segmentOff') },
              { value: 'draft_only', label: t('agentReplies.segmentDraft') },
              { value: 'auto', label: t('agentReplies.segmentAuto') },
            ]}
            value={defaultAgentMode}
            onChange={(next) => {
              setDefaultAgentMode(next);
              clearFieldError('defaultAgentMode');
            }}
            className="[&>button]:py-2"
          />
          {fieldErrors.defaultAgentMode ? (
            <p className="text-[14.5px] text-destructive" role="alert">
              {fieldErrors.defaultAgentMode}
            </p>
          ) : null}
          <p className="text-[13px] leading-[1.5] text-ink-mute">{t('agentReplies.hintShort')}</p>
        </DialogSection>
      )}

    </div>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={channelDialogContentClass}>
        <ChannelDialogShell
          eyebrow={
            isEdit && editChannel
              ? t('knowledge.eyebrow', { kind: t('typeEmail'), name: editChannel.name })
              : t('knowledge.eyebrowNew', { kind: t('typeEmail') })
          }
          title={t(isEdit ? 'email.editTitle' : 'email.createTitle')}
          description={isEdit ? undefined : t('email.createDescription')}
          tab={tab}
          onTabChange={setTab}
          knowledge={knowledge}
          channelName={name}
          onSubmit={() => void submit()}
          submitError={submitError}
          channelPanel={channelPanel}
          actions={
            <ChannelDialogActions
              saving={creating}
              label={isEdit ? tCommon('saveChanges') : t('email.create')}
              savingLabel={tCommon(isEdit ? 'saving' : 'creating')}
              onCancel={() => onOpenChange(false)}
            />
          }
        />
      </DialogContent>
    </Dialog>
  );
}

function EnterChannelCredentialsDialog({
  channel,
  onClose,
  onDone,
}: {
  channel: EmailChannelDto;
  onClose: () => void;
  onDone: () => void;
}) {
  const t = useTranslations('dashboard.channels');
  const tCommon = useTranslations('common');
  const translate = useTranslateError();
  const config = channel.config as {
    outbound?: { provider?: string };
    inbound?: { provider?: string };
  };
  const showSmtp = config.outbound?.provider === 'smtp';
  const showImap = config.inbound?.provider === 'imap';
  const [smtpPassword, setSmtpPassword] = useState('');
  const [imapPassword, setImapPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const canSubmit = (showSmtp ? smtpPassword.trim() : true) && (showImap ? imapPassword.trim() : true);

  async function submit() {
    setSaving(true);
    setError(null);
    try {
      const secrets: Record<string, string> = {};
      if (showSmtp && smtpPassword) secrets.smtpPassword = smtpPassword;
      if (showImap && imapPassword) secrets.imapPassword = imapPassword;
      const res = await api<{ ok: boolean; detail?: string; error?: string }>(
        `/v1/conversations/channels/${channel.id}/credentials`,
        { method: 'POST', body: JSON.stringify({ secrets }) },
      );
      if (res.ok) notify.success(t('enterCredentials.saved'));
      else notify.info(t('enterCredentials.savedUntested', { error: res.error ?? '' }));
      onDone();
    } catch (err) {
      const message = translate(err) || t('enterCredentials.error');
      const fields = err instanceof ApiError ? err.fieldErrors.map((fe) => fe.field) : [];
      setError(
        fields.length > 0
          ? `${message} ${t('enterCredentials.missingFields', { fields: fields.join(', ') })}`
          : message,
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('enterCredentials.title')}</DialogTitle>
          <DialogDescription>
            {t('enterCredentials.description', { name: channel.name })}
          </DialogDescription>
        </DialogHeader>
        <form
          className="mt-4 flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          {showSmtp && (
            <FormField label={t('enterCredentials.smtpLabel')}>
              <Input
                type="password"
                autoComplete="off"
                value={smtpPassword}
                onChange={(e) => setSmtpPassword(e.target.value)}
              />
            </FormField>
          )}
          {showImap && (
            <FormField label={t('enterCredentials.imapLabel')} error={error ?? undefined}>
              <Input
                type="password"
                autoComplete="off"
                value={imapPassword}
                onChange={(e) => setImapPassword(e.target.value)}
              />
            </FormField>
          )}
          <DialogFooter className={dialogFooterClass}>
            <Button
              type="button"
              variant="outline"
              className={dialogButtonClass}
              onClick={onClose}
              disabled={saving}
            >
              {tCommon('cancel')}
            </Button>
            <Button
              type="submit"
              variant="accent"
              className={dialogButtonClass}
              disabled={saving || !canSubmit}
              pending={saving}
            >
              {t('enterCredentials.submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const VENDOR_COPY_NAMESPACE: Record<string, string> = {
  twilio: 'twilioSms',
  messagebird: 'messageBirdSms',
  vapi: 'vapi',
  threll: 'threll',
};

function EnterVendorCredentialsDialog({
  channel,
  fields,
  onClose,
  onDone,
}: {
  channel: ChannelDto;
  fields: ChannelVendorFieldDto[];
  onClose: () => void;
  onDone: () => void;
}) {
  const t = useTranslations('dashboard.channels');
  const tCommon = useTranslations('common');
  const translate = useTranslateError();
  const [values, setValues] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const namespace = VENDOR_COPY_NAMESPACE[channel.vendor];
  const labelFor = (field: string): string => {
    const key = namespace ? `${namespace}.${field}Label` : '';
    return key && t.has(key) ? t(key) : field;
  };
  const canSubmit = fields.every((f) => !f.required || values[f.name]?.trim());

  async function submit() {
    setSaving(true);
    setError(null);
    try {
      const secrets: Record<string, string> = {};
      for (const f of fields) {
        const value = values[f.name]?.trim();
        if (value) secrets[f.name] = value;
      }
      const res = await api<{ ok: boolean; detail?: string; error?: string }>(
        `/v1/conversations/channels/${channel.id}/credentials`,
        { method: 'POST', body: JSON.stringify({ secrets }) },
      );
      if (res.ok) notify.success(t('enterCredentials.saved'));
      else notify.info(t('enterCredentials.savedUntested', { error: res.error ?? '' }));
      onDone();
    } catch (err) {
      const message = translate(err) || t('enterCredentials.error');
      const fields = err instanceof ApiError ? err.fieldErrors.map((fe) => fe.field) : [];
      setError(
        fields.length > 0
          ? `${message} ${t('enterCredentials.missingFields', { fields: fields.join(', ') })}`
          : message,
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('enterCredentials.title')}</DialogTitle>
          <DialogDescription>
            {t('enterCredentials.vendorDescription', { name: channel.name })}
          </DialogDescription>
        </DialogHeader>
        <form
          className="mt-4 flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          {fields.map((f, i) => (
            <FormField
              key={f.name}
              label={labelFor(f.name)}
              error={i === fields.length - 1 ? (error ?? undefined) : undefined}
            >
              <Input
                type="password"
                autoComplete="off"
                value={values[f.name] ?? ''}
                onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))}
              />
            </FormField>
          ))}
          <DialogFooter className={dialogFooterClass}>
            <Button
              type="button"
              variant="outline"
              className={dialogButtonClass}
              onClick={onClose}
              disabled={saving}
            >
              {tCommon('cancel')}
            </Button>
            <Button
              type="submit"
              variant="accent"
              className={dialogButtonClass}
              disabled={saving || !canSubmit}
              pending={saving}
            >
              {t('enterCredentials.submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function SendTestEmailDialog({
  channel,
  onClose,
}: {
  channel: EmailChannelDto;
  onClose: () => void;
}) {
  const t = useTranslations('dashboard.channels');
  const tCommon = useTranslations('common');
  const translate = useTranslateError();
  const { data: session } = authClient.useSession();
  const defaultEmail = session?.user?.email ?? '';
  const [to, setTo] = useState(defaultEmail);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    setTo(defaultEmail);
    setError(null);
    setSending(false);
  }, [defaultEmail]);

  async function submit() {
    const trimmed = to.trim();
    if (!trimmed) return;
    setSending(true);
    setError(null);
    try {
      await api(`/v1/conversations/channels/email/${channel.id}/send-test`, {
        method: 'POST',
        body: JSON.stringify({ to: trimmed }),
      });
      notify.success(t('sendTest.success', { to: trimmed }));
      onClose();
    } catch (err) {
      setError(translate(err) || t('errors.sendTest'));
    } finally {
      setSending(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('sendTest.title')}</DialogTitle>
          <DialogDescription>
            {t('sendTest.description', { name: channel.name })}
          </DialogDescription>
        </DialogHeader>
        <form
          className="mt-4 flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <FormField label={t('sendTest.toLabel')} hint={t('sendTest.toHint')} error={error ?? undefined}>
            <Input
              type="email"
              value={to}
              onChange={(e) => {
                setTo(e.target.value);
                if (error) setError(null);
              }}
              required
              autoFocus
              aria-invalid={error ? true : undefined}
            />
          </FormField>
          <DialogFooter className={dialogFooterClass}>
            <Button
              type="button"
              variant="outline"
              className={dialogButtonClass}
              onClick={onClose}
              disabled={sending}
            >
              {tCommon('cancel')}
            </Button>
            <Button
              type="submit"
              variant="accent"
              className={dialogButtonClass}
              disabled={sending || !to.trim()}
              pending={sending}
            >
              {sending ? t('sendTest.sending') : t('sendTest.submit')}
              <span aria-hidden className="ml-1 font-mono">↵</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

interface CalloutRow {
  label: string;
  value: string;
  hint?: string;
}

function RotatedSecretDialog({
  open,
  title,
  description,
  rows,
  onClose,
}: {
  open: boolean;
  title: string;
  description: string;
  rows: CalloutRow[];
  onClose: () => void;
}) {
  const tCommon = useTranslations('common');
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="mt-2 flex flex-col gap-4">
          {rows.map((row) => (
            <CopyableSecret key={row.label} label={row.label} value={row.value} hint={row.hint} />
          ))}
        </div>
        <DialogFooter className={dialogFooterClass}>
          <Button variant="accent" className={dialogButtonClass} onClick={onClose}>
            {tCommon('gotIt')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function InlineCopyButton({ value, label }: { value: string; label: string }) {
  const tCommon = useTranslations('common');
  const [copied, setCopied] = useState(false);
  function copy() {
    void navigator.clipboard.writeText(value).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), KEY_DISPLAY_TIMEOUT_MS);
    });
  }
  return (
    <button
      type="button"
      onClick={copy}
      title={copied ? tCommon('copied') : tCommon('copy')}
      aria-label={`${tCommon('copy')} — ${label}`}
      className={cn(
        'inline-flex shrink-0 items-center gap-1 transition-colors',
        copied ? 'text-success' : 'text-ink-mute hover:text-ink dark:hover:text-foreground',
      )}
    >
      {copied ? (
        <Check className="size-3.5" aria-hidden />
      ) : (
        <Copy className="size-3.5" aria-hidden />
      )}
      {copied && <span className="text-[13px] font-medium">{tCommon('copied')}</span>}
      <span aria-live="polite" className="sr-only">
        {copied ? tCommon('copied') : ''}
      </span>
    </button>
  );
}

function generateWebhookSecret(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function WebhookSecretField({
  value,
  onChange,
  generateLabel,
  regenerateLabel,
  emptyHint,
}: {
  value: string;
  onChange: (next: string) => void;
  generateLabel: string;
  regenerateLabel: string;
  emptyHint?: string;
}) {
  function regenerate() {
    onChange(generateWebhookSecret());
  }
  return (
    <div className="flex items-center gap-2">
      <CopyField
        value={value}
        resetMs={KEY_DISPLAY_TIMEOUT_MS}
        placeholder={emptyHint ?? '••••'}
      />
      <Button type="button" variant="outline" size="sm" onClick={regenerate}>
        <RefreshCw className="size-4" />
        {value ? regenerateLabel : generateLabel}
      </Button>
    </div>
  );
}

const HASH_SNIPPETS: Array<{ language: string; label: string; build: (channelId: string) => string }> = [
  {
    language: 'node',
    label: 'Node.js',
    build: () => `// Compute on every request, signed with your channel's identity secret.
import crypto from 'node:crypto';
const userHash = crypto
  .createHmac('sha256', process.env.MUNIN_IDENTITY_SECRET)
  .update(externalId) // your stable user id
  .digest('hex');`,
  },
  {
    language: 'ruby',
    label: 'Ruby',
    build: () => `require 'openssl'
user_hash = OpenSSL::HMAC.hexdigest(
  'sha256', ENV['MUNIN_IDENTITY_SECRET'], external_id
)`,
  },
  {
    language: 'php',
    label: 'PHP',
    build: () => `$userHash = hash_hmac(
  'sha256',
  $externalId,
  getenv('MUNIN_IDENTITY_SECRET')
);`,
  },
  {
    language: 'python',
    label: 'Python',
    build: () => `import hmac, hashlib, os
user_hash = hmac.new(
    os.environ['MUNIN_IDENTITY_SECRET'].encode(),
    external_id.encode(),
    hashlib.sha256,
).hexdigest()`,
  },
];

function EmbedSnippetDialog({
  channel,
  onClose,
}: {
  channel: ChannelDto;
  onClose: () => void;
}) {
  const t = useTranslations('dashboard.channels');
  const tCommon = useTranslations('common');
  const [language, setLanguage] = useState(HASH_SNIPPETS[0]!.language);

  const host = stripTrailingSlashes(process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001');
  const scriptSnippet = [
    `<script src="${host}/widget.js"`,
    `        data-munin-host="${host}"`,
    `        data-widget-key="<your widget key>"`,
    `        data-channel-id="${channel.id}"`,
    `        data-munin-fonts="inherit"`,
    `        defer></script>`,
  ].join('\n');

  const hashSnippet = HASH_SNIPPETS.find((s) => s.language === language)!.build(channel.id);

  const snippetCopy = useCopy(KEY_DISPLAY_TIMEOUT_MS);
  const hashCopy = useCopy(KEY_DISPLAY_TIMEOUT_MS);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t('embed.title', { name: channel.name })}</DialogTitle>
          <DialogDescription>{t('embed.description')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-8 py-2">
          <div className="space-y-3">
            <Label className={dialogLabelClass}>{t('embed.scriptLabel')}</Label>
            <pre className="overflow-x-auto rounded-card bg-paper-deep px-3.5 py-2.5 font-mono text-[13px] text-ink dark:bg-secondary dark:text-foreground">
              {scriptSnippet}
            </pre>
            <Button variant="outline" size="sm" onClick={() => snippetCopy.copy(scriptSnippet)}>
              <Copy className="size-4" />
              {snippetCopy.copied ? tCommon('copied') : t('embed.copyScript')}
            </Button>
            <p className={dialogHintClass}>{t('embed.scriptHint')}</p>
            <a href="/docs/guides/chat-widget" target="_blank" rel="noreferrer" className="text-[13px] underline">
              {t('embed.guideLinkLabel')}
            </a>
          </div>

          <div className="space-y-3">
            <Label className={dialogLabelClass}>{t('embed.hashLabel')}</Label>
            <p className={dialogHintClass}>{t('embed.hashHint')}</p>
            <div className="flex w-fit rounded-full bg-paper-deep p-1 gap-1 dark:bg-white/[0.06]">
              {HASH_SNIPPETS.map((s) => {
                const active = s.language === language;
                return (
                  <button
                    key={s.language}
                    type="button"
                    onClick={() => setLanguage(s.language)}
                    className={cn(
                      'w-24 h-7 rounded-full px-2.5 text-[13px] font-medium transition-colors duration-fast ease-munin',
                      active
                        ? 'bg-paper text-ink shadow-sm dark:bg-secondary dark:text-foreground'
                        : 'text-ink-mute hover:text-ink dark:text-foreground/70 dark:hover:text-foreground',
                    )}
                  >
                    {s.label}
                  </button>
                );
              })}
            </div>
            <pre className="overflow-x-auto rounded-card bg-paper-deep px-3.5 py-2.5 font-mono text-[13px] text-ink dark:bg-secondary dark:text-foreground">
              {hashSnippet}
            </pre>
            <Button variant="outline" size="sm" onClick={() => hashCopy.copy(hashSnippet)}>
              <Copy className="size-4" />
              {hashCopy.copied ? tCommon('copied') : t('embed.copyHash')}
            </Button>
          </div>
        </div>
        <DialogFooter className={dialogFooterClass}>
          <Button type="button" variant="accent" className={dialogButtonClass} onClick={onClose}>
            {tCommon('done')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function TwilioSmsChannelDialog({
  open,
  onOpenChange,
  onSaved,
  editChannel,
  sources,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
  editChannel: TwilioSmsChannelDto;
  sources: ChannelSources | undefined;
}) {
  const t = useTranslations('dashboard.channels');
  const tCommon = useTranslations('common');
  const translate = useTranslateError();
  const [name, setName] = useState(editChannel.name);
  const [accountSid, setAccountSid] = useState(editChannel.config?.accountSid ?? '');
  const [authToken, setAuthToken] = useState('');
  const [fromNumber, setFromNumber] = useState(editChannel.config?.fromNumber ?? '');
  const [messagingServiceSid, setMessagingServiceSid] = useState(
    editChannel.config?.messagingServiceSid ?? '',
  );
  const [defaultAgentMode, setDefaultAgentMode] = useState<'auto' | 'draft_only' | 'off'>(
    editChannel.defaultAgentMode ?? 'auto',
  );
  const [sender, setSender] = useState<TwilioSender>(
    editChannel.config?.messagingServiceSid ? 'service' : 'number',
  );
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<FormErrorDetail | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [tab, setTab] = useChannelDialogTab(open);
  const knowledge = useChannelKnowledge(open, sources);

  useEffect(() => {
    if (!open) return;
    setName(editChannel.name);
    setAccountSid(editChannel.config?.accountSid ?? '');
    setAuthToken('');
    setFromNumber(editChannel.config?.fromNumber ?? '');
    setMessagingServiceSid(editChannel.config?.messagingServiceSid ?? '');
    setSender(editChannel.config?.messagingServiceSid ? 'service' : 'number');
    setDefaultAgentMode(editChannel.defaultAgentMode ?? 'auto');
    setSubmitError(null);
    setFieldErrors({});
    setSaving(false);
  }, [open, editChannel]);

  async function submit() {
    const payload: Record<string, unknown> = {
      channelId: editChannel.id,
      ...(name.trim() ? { name: name.trim() } : {}),
      ...(accountSid.trim() ? { accountSid: accountSid.trim() } : {}),
      ...(authToken ? { authToken } : {}),
      ...(sender === 'service'
        ? { messagingServiceSid: messagingServiceSid.trim(), fromNumber: null }
        : { fromNumber: fromNumber.trim(), messagingServiceSid: null }),
      defaultAgentMode,
    };
    const parsed = ConfigureTwilioSmsBody.safeParse(payload);
    if (!parsed.success) {
      setFieldErrors(zodIssuesToFieldErrors(parsed.error.issues, t));
      setTab('channel');
      return;
    }
    setFieldErrors({});
    setSaving(true);
    setSubmitError(null);
    try {
      await api('/v1/conversations/channels/twilio-sms', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      const knowledgeError = await knowledge.commit(editChannel.id);
      onSaved();
      if (knowledgeError) {
        setSubmitError(knowledgeError);
        setTab('knowledge');
        return;
      }
      onOpenChange(false);
    } catch (err) {
      setSubmitError(toFormError(err, translate(err) || t('errors.updateTwilioSms')));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={channelDialogContentClass}>
        <ChannelDialogShell
          eyebrow={t('knowledge.eyebrow', { kind: t('kindSms'), name: editChannel.name })}
          title={t('twilioSms.editTitle')}
          description={t('twilioSms.editDescription')}
          tab={tab}
          onTabChange={setTab}
          knowledge={knowledge}
          channelName={name}
          onSubmit={() => void submit()}
          submitError={submitError}
          channelPanel={
            <div className="flex flex-col gap-4 pt-5">
              <FormField label={t('nameLabel')} hint={t('twilioSms.nameHint')}>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. main-twilio"
                  maxLength={120}
                />
              </FormField>
              <FormField
                label={t('twilioSms.accountSidLabel')}
                hint={t('twilioSms.accountSidHint')}
                error={fieldErrors.accountSid}
              >
                <Input
                  value={accountSid}
                  onChange={(e) => setAccountSid(e.target.value)}
                  placeholder="AC…"
                  autoComplete="off"
                />
              </FormField>
              <FormField
                label={t('twilioSms.authTokenLabel')}
                hint={t('twilioSms.authTokenHintEdit')}
              >
                <Input
                  type="password"
                  value={authToken}
                  onChange={(e) => setAuthToken(e.target.value)}
                  placeholder="••••"
                  autoComplete="off"
                />
              </FormField>
              <FormField label={t('twilioSms.senderLabel')} hint={t('twilioSms.senderHint')}>
                <NativeSelect value={sender} onChange={(e) => setSender(e.target.value as TwilioSender)}>
                  <option value="number">{t('twilioSms.senderNumber')}</option>
                  <option value="service">{t('twilioSms.senderService')}</option>
                </NativeSelect>
              </FormField>
              {sender === 'number' ? (
                <FormField
                  label={t('twilioSms.fromNumberLabel')}
                  hint={t('twilioSms.fromNumberHint')}
                  error={fieldErrors.fromNumber}
                >
                  <Input
                    value={fromNumber}
                    onChange={(e) => setFromNumber(e.target.value)}
                    placeholder="+15551234567"
                    maxLength={32}
                  />
                </FormField>
              ) : (
                <FormField
                  label={t('twilioSms.messagingServiceSidLabel')}
                  hint={t('twilioSms.messagingServiceSidHint')}
                  error={fieldErrors.messagingServiceSid}
                >
                  <Input
                    value={messagingServiceSid}
                    onChange={(e) => setMessagingServiceSid(e.target.value)}
                    placeholder="MG…"
                    maxLength={64}
                  />
                </FormField>
              )}
              <FormField label={t('agentReplies.label')} hint={t('agentReplies.hintSms')}>
                <NativeSelect
                  value={defaultAgentMode}
                  onChange={(e) =>
                    setDefaultAgentMode(e.target.value as 'auto' | 'draft_only' | 'off')
                  }
                >
                  <option value="auto">{t('agentReplies.auto')}</option>
                  <option value="draft_only">{t('agentReplies.draftOnly')}</option>
                  <option value="off">{t('agentReplies.off')}</option>
                </NativeSelect>
              </FormField>
            </div>
          }
          actions={
            <ChannelDialogActions
              saving={saving}
              label={tCommon('saveChanges')}
              savingLabel={tCommon('saving')}
              onCancel={() => onOpenChange(false)}
            />
          }
        />
      </DialogContent>
    </Dialog>
  );
}

function SendTestSmsDialog({
  channel,
  onClose,
}: {
  channel: TwilioSmsChannelDto;
  onClose: () => void;
}) {
  const t = useTranslations('dashboard.channels');
  const tCommon = useTranslations('common');
  const translate = useTranslateError();
  const [to, setTo] = useState('');
  const [body, setBody] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function submit() {
    const trimmed = to.trim();
    if (!trimmed) return;
    const payload: Record<string, unknown> = { to: trimmed };
    if (body.trim()) payload.body = body.trim();
    const parsed = SendTwilioSmsTestBody.safeParse(payload);
    if (!parsed.success) {
      setError(zodIssuesToErrorMessage(parsed.error.issues, t));
      return;
    }
    setSending(true);
    setError(null);
    try {
      await api(`/v1/conversations/channels/twilio-sms/${channel.id}/send-test`, {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      notify.success(t('twilioSms.sendTestDialog.success', { to: trimmed }));
      onClose();
    } catch (err) {
      setError(translate(err) || t('errors.sendTestSms'));
    } finally {
      setSending(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('twilioSms.sendTestDialog.title')}</DialogTitle>
          <DialogDescription>
            {t('twilioSms.sendTestDialog.description', { name: channel.name })}
          </DialogDescription>
        </DialogHeader>
        <form
          className="mt-4 flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <FormField
            label={t('twilioSms.sendTestDialog.toLabel')}
            hint={t('twilioSms.sendTestDialog.toHint')}
            error={error ?? undefined}
          >
            <Input
              value={to}
              onChange={(e) => {
                setTo(e.target.value);
                if (error) setError(null);
              }}
              required
              autoFocus
              placeholder="+15551234567"
              aria-invalid={error ? true : undefined}
            />
          </FormField>
          <FormField
            label={t('twilioSms.sendTestDialog.bodyLabel')}
            hint={t('twilioSms.sendTestDialog.bodyHint')}
          >
            <Input
              value={body}
              onChange={(e) => setBody(e.target.value)}
              maxLength={1600}
              placeholder={t('twilioSms.sendTestDialog.bodyPlaceholder')}
            />
          </FormField>
          <DialogFooter className={dialogFooterClass}>
            <Button
              type="button"
              variant="outline"
              className={dialogButtonClass}
              onClick={onClose}
              disabled={sending}
            >
              {tCommon('cancel')}
            </Button>
            <Button
              type="submit"
              variant="accent"
              className={dialogButtonClass}
              disabled={sending || !to.trim()}
              pending={sending}
            >
              {sending
                ? t('twilioSms.sendTestDialog.sending')
                : t('twilioSms.sendTestDialog.submit')}
              <span aria-hidden className="ml-1 font-mono">↵</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function MessageBirdSmsChannelDialog({
  open,
  onOpenChange,
  onSaved,
  editChannel,
  sources,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
  editChannel: MessageBirdSmsChannelDto;
  sources: ChannelSources | undefined;
}) {
  const t = useTranslations('dashboard.channels');
  const tCommon = useTranslations('common');
  const translate = useTranslateError();
  const [name, setName] = useState(editChannel.name);
  const [accessKey, setAccessKey] = useState('');
  const [signingKey, setSigningKey] = useState('');
  const [originator, setOriginator] = useState(editChannel.config?.originator ?? '');
  const [defaultAgentMode, setDefaultAgentMode] = useState<'auto' | 'draft_only' | 'off'>(
    editChannel.defaultAgentMode ?? 'auto',
  );
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<FormErrorDetail | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [tab, setTab] = useChannelDialogTab(open);
  const knowledge = useChannelKnowledge(open, sources);

  useEffect(() => {
    if (!open) return;
    setName(editChannel.name);
    setAccessKey('');
    setSigningKey('');
    setOriginator(editChannel.config?.originator ?? '');
    setDefaultAgentMode(editChannel.defaultAgentMode ?? 'auto');
    setSubmitError(null);
    setFieldErrors({});
    setSaving(false);
  }, [open, editChannel]);

  async function submit() {
    const payload: Record<string, unknown> = {
      channelId: editChannel.id,
      ...(name.trim() ? { name: name.trim() } : {}),
      ...(accessKey ? { accessKey } : {}),
      ...(signingKey ? { signingKey } : {}),
      ...(originator.trim() ? { originator: originator.trim() } : {}),
      defaultAgentMode,
    };
    const parsed = ConfigureMessageBirdSmsBody.safeParse(payload);
    if (!parsed.success) {
      setFieldErrors(zodIssuesToFieldErrors(parsed.error.issues, t));
      setTab('channel');
      return;
    }
    setFieldErrors({});
    setSaving(true);
    setSubmitError(null);
    try {
      await api('/v1/conversations/channels/messagebird-sms', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      const knowledgeError = await knowledge.commit(editChannel.id);
      onSaved();
      if (knowledgeError) {
        setSubmitError(knowledgeError);
        setTab('knowledge');
        return;
      }
      onOpenChange(false);
    } catch (err) {
      setSubmitError(toFormError(err, translate(err) || t('errors.updateMessageBirdSms')));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={channelDialogContentClass}>
        <ChannelDialogShell
          eyebrow={t('knowledge.eyebrow', { kind: t('kindSms'), name: editChannel.name })}
          title={t('messageBirdSms.editTitle')}
          description={t('messageBirdSms.editDescription')}
          tab={tab}
          onTabChange={setTab}
          knowledge={knowledge}
          channelName={name}
          onSubmit={() => void submit()}
          submitError={submitError}
          channelPanel={
            <div className="flex flex-col gap-4 pt-5">
              <FormField label={t('nameLabel')} hint={t('messageBirdSms.nameHint')}>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. nordic-messagebird"
                  maxLength={120}
                />
              </FormField>
              <FormField
                label={t('messageBirdSms.accessKeyLabel')}
                hint={t('messageBirdSms.accessKeyHintEdit')}
              >
                <Input
                  type="password"
                  value={accessKey}
                  onChange={(e) => setAccessKey(e.target.value)}
                  placeholder="••••"
                  autoComplete="off"
                />
              </FormField>
              <FormField
                label={t('messageBirdSms.signingKeyLabel')}
                hint={t('messageBirdSms.signingKeyHintEdit')}
              >
                <Input
                  type="password"
                  value={signingKey}
                  onChange={(e) => setSigningKey(e.target.value)}
                  placeholder="••••"
                  autoComplete="off"
                />
              </FormField>
              <FormField
                label={t('messageBirdSms.originatorLabel')}
                hint={t('messageBirdSms.originatorHint')}
                error={fieldErrors.originator}
              >
                <Input
                  value={originator}
                  onChange={(e) => setOriginator(e.target.value)}
                  placeholder="+15551234567 or AcmeSupport"
                  maxLength={32}
                />
              </FormField>
              <FormField label={t('agentReplies.label')} hint={t('agentReplies.hintSms')}>
                <NativeSelect
                  value={defaultAgentMode}
                  onChange={(e) =>
                    setDefaultAgentMode(e.target.value as 'auto' | 'draft_only' | 'off')
                  }
                >
                  <option value="auto">{t('agentReplies.auto')}</option>
                  <option value="draft_only">{t('agentReplies.draftOnly')}</option>
                  <option value="off">{t('agentReplies.off')}</option>
                </NativeSelect>
              </FormField>
            </div>
          }
          actions={
            <ChannelDialogActions
              saving={saving}
              label={tCommon('saveChanges')}
              savingLabel={tCommon('saving')}
              onCancel={() => onOpenChange(false)}
            />
          }
        />
      </DialogContent>
    </Dialog>
  );
}

function SendTestMessageBirdSmsDialog({
  channel,
  onClose,
}: {
  channel: MessageBirdSmsChannelDto;
  onClose: () => void;
}) {
  const t = useTranslations('dashboard.channels');
  const tCommon = useTranslations('common');
  const translate = useTranslateError();
  const [to, setTo] = useState('');
  const [body, setBody] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function submit() {
    const trimmed = to.trim();
    if (!trimmed) return;
    const payload: Record<string, unknown> = { to: trimmed };
    if (body.trim()) payload.body = body.trim();
    const parsed = SendMessageBirdSmsTestBody.safeParse(payload);
    if (!parsed.success) {
      setError(zodIssuesToErrorMessage(parsed.error.issues, t));
      return;
    }
    setSending(true);
    setError(null);
    try {
      await api(`/v1/conversations/channels/messagebird-sms/${channel.id}/send-test`, {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      notify.success(t('messageBirdSms.sendTestDialog.success', { to: trimmed }));
      onClose();
    } catch (err) {
      setError(translate(err) || t('errors.sendTestMessageBirdSms'));
    } finally {
      setSending(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('messageBirdSms.sendTestDialog.title')}</DialogTitle>
          <DialogDescription>
            {t('messageBirdSms.sendTestDialog.description', { name: channel.name })}
          </DialogDescription>
        </DialogHeader>
        <form
          className="mt-4 flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <FormField
            label={t('messageBirdSms.sendTestDialog.toLabel')}
            hint={t('messageBirdSms.sendTestDialog.toHint')}
            error={error ?? undefined}
          >
            <Input
              value={to}
              onChange={(e) => {
                setTo(e.target.value);
                if (error) setError(null);
              }}
              required
              autoFocus
              placeholder="+15551234567"
              aria-invalid={error ? true : undefined}
            />
          </FormField>
          <FormField
            label={t('messageBirdSms.sendTestDialog.bodyLabel')}
            hint={t('messageBirdSms.sendTestDialog.bodyHint')}
          >
            <Input
              value={body}
              onChange={(e) => setBody(e.target.value)}
              maxLength={1600}
              placeholder={t('messageBirdSms.sendTestDialog.bodyPlaceholder')}
            />
          </FormField>
          <DialogFooter className={dialogFooterClass}>
            <Button
              type="button"
              variant="outline"
              className={dialogButtonClass}
              onClick={onClose}
              disabled={sending}
            >
              {tCommon('cancel')}
            </Button>
            <Button
              type="submit"
              variant="accent"
              className={dialogButtonClass}
              disabled={sending || !to.trim()}
              pending={sending}
            >
              {sending
                ? t('messageBirdSms.sendTestDialog.sending')
                : t('messageBirdSms.sendTestDialog.submit')}
              <span aria-hidden className="ml-1 font-mono">↵</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type SmsVendor = 'twilio' | 'messagebird';

function AddSmsDialog({
  open,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const t = useTranslations('dashboard.channels');
  const tCommon = useTranslations('common');
  const translate = useTranslateError();
  const [vendor, setVendor] = useState<SmsVendor>('twilio');
  const [name, setName] = useState('');
  const [accountSid, setAccountSid] = useState('');
  const [authToken, setAuthToken] = useState('');
  const [fromNumber, setFromNumber] = useState('');
  const [messagingServiceSid, setMessagingServiceSid] = useState('');
  const [accessKey, setAccessKey] = useState('');
  const [signingKey, setSigningKey] = useState('');
  const [originator, setOriginator] = useState('');
  const [defaultAgentMode, setDefaultAgentMode] = useState<AgentMode | ''>('');
  const [sender, setSender] = useState<TwilioSender>('number');
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<FormErrorDetail | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [tab, setTab] = useChannelDialogTab(open);
  const knowledge = useChannelKnowledge(open, undefined);

  useEffect(() => {
    if (!open) return;
    setVendor('twilio');
    setDefaultAgentMode('');
    setSender('number');
    setName('');
    setAccountSid('');
    setAuthToken('');
    setFromNumber('');
    setMessagingServiceSid('');
    setAccessKey('');
    setSigningKey('');
    setOriginator('');
    setSubmitError(null);
    setFieldErrors({});
    setSaving(false);
  }, [open]);

  async function submitTwilio(): Promise<void> {
    const usingService = sender === 'service';
    if (usingService ? !messagingServiceSid.trim() : !fromNumber.trim()) {
      setFieldErrors({
        [usingService ? 'messagingServiceSid' : 'fromNumber']: t('twilioSms.senderRequired'),
      });
      setTab('channel');
      return;
    }
    const payload: Record<string, unknown> = {
      ...(name.trim() ? { name: name.trim() } : {}),
      ...(accountSid.trim() ? { accountSid: accountSid.trim() } : {}),
      ...(authToken ? { authToken } : {}),
      ...(usingService
        ? { messagingServiceSid: messagingServiceSid.trim() }
        : { fromNumber: fromNumber.trim() }),
      defaultAgentMode,
    };
    const parsed = ConfigureTwilioSmsBody.safeParse(payload);
    if (!parsed.success) {
      setFieldErrors(zodIssuesToFieldErrors(parsed.error.issues, t));
      setTab('channel');
      return;
    }
    setFieldErrors({});
    setSaving(true);
    setSubmitError(null);
    try {
      const created = await api<{ id: string }>('/v1/conversations/channels/twilio-sms', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      const knowledgeError = await knowledge.commit(created.id);
      if (knowledgeError) notify.error(knowledgeError.message);
      onOpenChange(false);
      onSaved();
    } catch (err) {
      setSubmitError(toFormError(err, translate(err) || t('errors.createTwilioSms')));
    } finally {
      setSaving(false);
    }
  }

  async function submitMessageBird(): Promise<void> {
    const payload: Record<string, unknown> = {
      ...(name.trim() ? { name: name.trim() } : {}),
      ...(accessKey ? { accessKey } : {}),
      ...(signingKey ? { signingKey } : {}),
      ...(originator.trim() ? { originator: originator.trim() } : {}),
      defaultAgentMode,
    };
    const parsed = ConfigureMessageBirdSmsBody.safeParse(payload);
    if (!parsed.success) {
      setFieldErrors(zodIssuesToFieldErrors(parsed.error.issues, t));
      setTab('channel');
      return;
    }
    setFieldErrors({});
    setSaving(true);
    setSubmitError(null);
    try {
      const created = await api<{ id: string }>('/v1/conversations/channels/messagebird-sms', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      const knowledgeError = await knowledge.commit(created.id);
      if (knowledgeError) notify.error(knowledgeError.message);
      onOpenChange(false);
      onSaved();
    } catch (err) {
      setSubmitError(toFormError(err, translate(err) || t('errors.createMessageBirdSms')));
    } finally {
      setSaving(false);
    }
  }

  function submit(): void {
    if (!defaultAgentMode) {
      setFieldErrors({ defaultAgentMode: t('agentReplies.required') });
      setTab('channel');
      return;
    }
    setFieldErrors({});
    if (vendor === 'twilio') void submitTwilio();
    else void submitMessageBird();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={channelDialogContentClass}>
        <ChannelDialogShell
          eyebrow={t('knowledge.eyebrowNew', { kind: t('kindSms') })}
          title={t('addSmsDialog.title')}
          description={t('addSmsDialog.description')}
          tab={tab}
          onTabChange={setTab}
          knowledge={knowledge}
          channelName={name}
          onSubmit={submit}
          submitError={submitError}
          channelPanel={
            <div className="flex flex-col gap-4 pt-5">
              <VendorPicker
                options={[
                  { id: 'twilio', label: t('typeTwilioSms') },
                  { id: 'messagebird', label: t('typeMessageBirdSms') },
                ]}
                value={vendor}
                onChange={(next) => setVendor(next)}
              />
              {vendor === 'twilio' ? (
                <>
                  <FormField label={t('nameLabel')} hint={t('twilioSms.nameHint')}>
                    <Input
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. main-twilio"
                      maxLength={120}
                      required
                    />
                  </FormField>
                  <FormField
                    label={t('twilioSms.accountSidLabel')}
                    hint={t('twilioSms.accountSidHint')}
                    error={fieldErrors.accountSid}
                  >
                    <Input
                      value={accountSid}
                      onChange={(e) => setAccountSid(e.target.value)}
                      placeholder="AC…"
                      autoComplete="off"
                      required
                    />
                  </FormField>
                  <FormField
                    label={t('twilioSms.authTokenLabel')}
                    hint={t('twilioSms.authTokenHintCreate')}
                  >
                    <Input
                      type="password"
                      value={authToken}
                      onChange={(e) => setAuthToken(e.target.value)}
                      autoComplete="off"
                      required
                    />
                  </FormField>
                  <FormField label={t('twilioSms.senderLabel')} hint={t('twilioSms.senderHint')}>
                    <NativeSelect
                      value={sender}
                      onChange={(e) => setSender(e.target.value as TwilioSender)}
                    >
                      <option value="number">{t('twilioSms.senderNumber')}</option>
                      <option value="service">{t('twilioSms.senderService')}</option>
                    </NativeSelect>
                  </FormField>
                  {sender === 'number' ? (
                    <FormField
                      label={t('twilioSms.fromNumberLabel')}
                      hint={t('twilioSms.fromNumberHint')}
                      error={fieldErrors.fromNumber}
                    >
                      <Input
                        value={fromNumber}
                        onChange={(e) => setFromNumber(e.target.value)}
                        placeholder="+15551234567"
                        maxLength={32}
                      />
                    </FormField>
                  ) : (
                    <FormField
                      label={t('twilioSms.messagingServiceSidLabel')}
                      hint={t('twilioSms.messagingServiceSidHint')}
                      error={fieldErrors.messagingServiceSid}
                    >
                      <Input
                        value={messagingServiceSid}
                        onChange={(e) => setMessagingServiceSid(e.target.value)}
                        placeholder="MG…"
                        maxLength={64}
                      />
                    </FormField>
                  )}
                </>
              ) : (
                <>
                  <FormField label={t('nameLabel')} hint={t('messageBirdSms.nameHint')}>
                    <Input
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. nordic-messagebird"
                      maxLength={120}
                      required
                    />
                  </FormField>
                  <FormField
                    label={t('messageBirdSms.accessKeyLabel')}
                    hint={t('messageBirdSms.accessKeyHintCreate')}
                  >
                    <Input
                      type="password"
                      value={accessKey}
                      onChange={(e) => setAccessKey(e.target.value)}
                      autoComplete="off"
                      required
                    />
                  </FormField>
                  <FormField
                    label={t('messageBirdSms.signingKeyLabel')}
                    hint={t('messageBirdSms.signingKeyHintCreate')}
                  >
                    <Input
                      type="password"
                      value={signingKey}
                      onChange={(e) => setSigningKey(e.target.value)}
                      autoComplete="off"
                      required
                    />
                  </FormField>
                  <FormField
                    label={t('messageBirdSms.originatorLabel')}
                    hint={t('messageBirdSms.originatorHint')}
                    error={fieldErrors.originator}
                  >
                    <Input
                      value={originator}
                      onChange={(e) => setOriginator(e.target.value)}
                      placeholder="+15551234567 or AcmeSupport"
                      maxLength={32}
                      required
                    />
                  </FormField>
                </>
              )}
              <FormField
                label={t('agentReplies.label')}
                hint={t('agentReplies.hintSms')}
                error={fieldErrors.defaultAgentMode}
              >
                <NativeSelect
                  value={defaultAgentMode}
                  onChange={(e) => setDefaultAgentMode(e.target.value as AgentMode)}
                  required
                >
                  <option value="" disabled>
                    {t('agentReplies.choose')}
                  </option>
                  <option value="auto">{t('agentReplies.auto')}</option>
                  <option value="draft_only">{t('agentReplies.draftOnly')}</option>
                  <option value="off">{t('agentReplies.off')}</option>
                </NativeSelect>
              </FormField>
            </div>
          }
          actions={
            <ChannelDialogActions
              saving={saving}
              label={t('addSmsDialog.create')}
              savingLabel={tCommon('creating')}
              onCancel={() => onOpenChange(false)}
            />
          }
        />
      </DialogContent>
    </Dialog>
  );
}

type VoiceVendor = 'vapi' | 'threll';

function AddVoiceDialog({
  open,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const t = useTranslations('dashboard.channels');
  const tCommon = useTranslations('common');
  const translate = useTranslateError();
  const confirm = useConfirm();
  const [vendor, setVendor] = useState<VoiceVendor>('threll');
  const [name, setName] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [assistantId, setAssistantId] = useState('');
  const [phoneNumberId, setPhoneNumberId] = useState('');
  const [publicKey, setPublicKey] = useState('');
  const [workerId, setWorkerId] = useState('');
  const [stage, setStage] = useState<'form' | 'options'>('form');
  const [options, setOptions] = useState<ChannelOptionItem[]>([]);
  const [optionsAccountLabel, setOptionsAccountLabel] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<FormErrorDetail | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [createdChannelId, setCreatedChannelId] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setVendor('threll');
    setName('');
    setApiKey('');
    setWebhookSecret('');
    setAssistantId('');
    setPhoneNumberId('');
    setPublicKey('');
    setWorkerId('');
    setStage('form');
    setOptions([]);
    setOptionsAccountLabel(null);
    setSubmitError(null);
    setFieldErrors({});
    setSaving(false);
    setCreatedChannelId(null);
  }, [open]);

  async function fetchVapiAssistants(): Promise<void> {
    const errors: Record<string, string> = {};
    if (!name.trim()) errors.name = t('errors.required');
    if (!apiKey) errors.apiKey = t('errors.required');
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }
    setFieldErrors({});
    setSaving(true);
    setSubmitError(null);
    try {
      const res = await api<ChannelOptionsResponse>('/v1/conversations/channels/options', {
        method: 'POST',
        body: JSON.stringify({ vendor: 'vapi', config: { apiKey } }),
      });
      const assistants = channelOptionsFor(res, 'assistants');
      setOptions(assistants);
      setOptionsAccountLabel(null);
      setAssistantId(assistants[0]?.value ?? '');
      setStage('options');
    } catch (err) {
      setSubmitError(toFormError(err, translate(err) || t('errors.createVapi')));
    } finally {
      setSaving(false);
    }
  }

  async function submitVapi(replaceWebhook = false): Promise<void> {
    const generatedSecret = generateWebhookSecret();
    const payload: Record<string, unknown> = {
      ...(name.trim() ? { name: name.trim() } : {}),
      ...(apiKey ? { apiKey } : {}),
      webhookSecret: generatedSecret,
      ...(assistantId.trim() ? { assistantId: assistantId.trim() } : {}),
      ...(phoneNumberId.trim() ? { phoneNumberId: phoneNumberId.trim() } : {}),
      ...(publicKey.trim() ? { publicKey: publicKey.trim() } : {}),
      ...(replaceWebhook ? { replaceWebhook: true } : {}),
    };
    const parsed = ConfigureVapiBody.safeParse(payload);
    if (!parsed.success) {
      setFieldErrors(zodIssuesToFieldErrors(parsed.error.issues, t));
      return;
    }
    setFieldErrors({});
    setSaving(true);
    setSubmitError(null);
    try {
      const created = await api<{ id: string; webhookConfigured?: boolean }>(
        '/v1/conversations/channels/vapi',
        {
          method: 'POST',
          body: JSON.stringify(parsed.data),
        },
      );
      onSaved();
      if (created.webhookConfigured) {
        onOpenChange(false);
      } else {
        setWebhookSecret(generatedSecret);
        setCreatedChannelId(created.id);
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === 'webhook_conflict') {
        setSaving(false);
        const ok = await confirm({
          title: t('vapi.replaceWebhook.title'),
          message: t('vapi.replaceWebhook.message'),
          confirmLabel: t('vapi.replaceWebhook.confirm'),
          cancelLabel: tCommon('cancel'),
          destructive: true,
        });
        if (ok) await submitVapi(true);
        return;
      }
      setSubmitError(toFormError(err, translate(err) || t('errors.createVapi')));
    } finally {
      setSaving(false);
    }
  }

  async function fetchThrellWorkers(): Promise<void> {
    const errors: Record<string, string> = {};
    if (!name.trim()) errors.name = t('errors.required');
    if (!apiKey) errors.apiKey = t('errors.required');
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }
    setFieldErrors({});
    setSaving(true);
    setSubmitError(null);
    try {
      const res = await api<ChannelOptionsResponse>('/v1/conversations/channels/options', {
        method: 'POST',
        body: JSON.stringify({ vendor: 'threll', config: { apiKey } }),
      });
      const workers = channelOptionsFor(res, 'workers');
      setOptions(workers);
      setOptionsAccountLabel(res.context?.label ?? null);
      setWorkerId(workers[0]?.value ?? '');
      setStage('options');
    } catch (err) {
      setSubmitError(toFormError(err, translate(err) || t('errors.createThrell')));
    } finally {
      setSaving(false);
    }
  }

  async function createThrell(replaceWebhook = false): Promise<void> {
    const payload = {
      name: name.trim(),
      apiKey,
      workerId,
      ...(replaceWebhook ? { replaceWebhook: true } : {}),
    };
    const parsed = ConfigureThrellBody.safeParse(payload);
    if (!parsed.success) {
      setFieldErrors(zodIssuesToFieldErrors(parsed.error.issues, t));
      return;
    }
    setSaving(true);
    setSubmitError(null);
    try {
      await api<{ id: string }>('/v1/conversations/channels/threll', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      onSaved();
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'webhook_conflict') {
        setSaving(false);
        const ok = await confirm({
          title: t('threll.replaceWebhook.title'),
          message: t('threll.replaceWebhook.message'),
          confirmLabel: t('threll.replaceWebhook.confirm'),
          cancelLabel: tCommon('cancel'),
          destructive: true,
        });
        if (ok) await createThrell(true);
        return;
      }
      setSubmitError(toFormError(err, translate(err) || t('errors.createThrell')));
    } finally {
      setSaving(false);
    }
  }

  function submit(): void {
    setFieldErrors({});
    if (vendor === 'vapi') void fetchVapiAssistants();
    else if (vendor === 'threll') void fetchThrellWorkers();
  }

  function createForVendor(): void {
    if (vendor === 'vapi') void submitVapi();
    else void createThrell();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        {createdChannelId ? (
          <VapiConnectionStage
            channelId={createdChannelId}
            webhookSecret={webhookSecret}
            onDone={() => onOpenChange(false)}
          />
        ) : stage === 'options' ? (
          <ChannelOptionStage
            title={vendor === 'threll' ? t('threll.workerStage.title') : t('vapi.assistantStage.title')}
            description={
              vendor === 'threll'
                ? optionsAccountLabel
                  ? t('threll.workerStage.descriptionAccount', { account: optionsAccountLabel })
                  : t('threll.workerStage.description')
                : t('vapi.assistantStage.description')
            }
            fieldLabel={vendor === 'threll' ? t('threll.workerLabel') : t('vapi.assistantIdLabel')}
            fieldHint={vendor === 'threll' ? t('threll.workerHint') : t('vapi.assistantIdHint')}
            emptyMessage={
              vendor === 'threll' ? t('threll.workerStage.empty') : t('vapi.assistantStage.empty')
            }
            options={options}
            value={vendor === 'threll' ? workerId : assistantId}
            onChange={vendor === 'threll' ? setWorkerId : setAssistantId}
            saving={saving}
            onBack={() => setStage('form')}
            onCreate={createForVendor}
          />
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{t('addVoiceDialog.title')}</DialogTitle>
              <DialogDescription>{t('addVoiceDialog.description')}</DialogDescription>
            </DialogHeader>
            <form
              className="mt-4 flex flex-col gap-4"
              onSubmit={(e) => {
                e.preventDefault();
                submit();
              }}
            >
              <VendorPicker
                options={[
                  { id: 'threll', label: t('typeThrell') },
                  { id: 'vapi', label: t('typeVapi') },
                ]}
                value={vendor}
                onChange={(next) => setVendor(next)}
              />
              {vendor === 'vapi' ? (
                <>
                  <FormField label={t('nameLabel')} hint={t('vapi.nameHint')}>
                    <Input
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. main-vapi"
                      maxLength={120}
                      required
                    />
                  </FormField>
                  <FormField label={t('vapi.apiKeyLabel')} hint={t('vapi.apiKeyHintCreate')}>
                    <Input
                      type="password"
                      value={apiKey}
                      onChange={(e) => setApiKey(e.target.value)}
                      autoComplete="off"
                      required
                    />
                  </FormField>
                  <FormField
                    label={t('vapi.publicKeyLabel')}
                    hint={t('vapi.publicKeyHintCreate')}
                    error={fieldErrors.publicKey}
                  >
                    <Input
                      value={publicKey}
                      onChange={(e) => setPublicKey(e.target.value)}
                      maxLength={256}
                      autoComplete="off"
                    />
                  </FormField>
                  <FormField
                    label={t('vapi.phoneNumberIdLabel')}
                    hint={t('vapi.phoneNumberIdHint')}
                    error={fieldErrors.phoneNumberId}
                  >
                    <Input
                      value={phoneNumberId}
                      onChange={(e) => setPhoneNumberId(e.target.value)}
                      maxLength={128}
                    />
                  </FormField>
                </>
              ) : (
                <>
                  <FormField label={t('nameLabel')} hint={t('threll.nameHint')}>
                    <Input
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. main-threll"
                      maxLength={120}
                      required
                    />
                  </FormField>
                  <FormField label={t('threll.apiKeyLabel')} hint={t('threll.apiKeyHintCreate')}>
                    <Input
                      type="password"
                      value={apiKey}
                      onChange={(e) => setApiKey(e.target.value)}
                      autoComplete="off"
                      required
                    />
                  </FormField>
                </>
              )}
              {submitError && <FormError detail={submitError} />}
              <DialogFooter className={dialogFooterClass}>
                <Button
                  type="button"
                  variant="outline"
                  className={dialogButtonClass}
                  onClick={() => onOpenChange(false)}
                  disabled={saving}
                >
                  {tCommon('cancel')}
                </Button>
                <Button
                  type="submit"
                  variant="accent"
                  className={dialogButtonClass}
                  disabled={saving}
                  pending={saving}
                >
                  {saving ? tCommon('creating') : tCommon('continue')}
                  <span aria-hidden className="ml-1 font-mono">↵</span>
                </Button>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function vapiWebhookUrl(channelId: string): string {
  const host = stripTrailingSlashes(process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001');
  return `${host}/v1/conversations/channels/${channelId}/webhook`;
}

function VapiConnectionStage({
  channelId,
  webhookSecret,
  onDone,
}: {
  channelId: string;
  webhookSecret: string;
  onDone: () => void;
}) {
  const t = useTranslations('dashboard.channels');
  const tCommon = useTranslations('common');
  return (
    <>
      <DialogHeader>
        <DialogTitle>{t('vapi.connectionStage.title')}</DialogTitle>
        <DialogDescription>{t('vapi.connectionStage.description')}</DialogDescription>
      </DialogHeader>
      <div className="mt-2 flex flex-col gap-4">
        <CopyableSecret
          label={t('vapi.connectionStage.serverUrlLabel')}
          value={vapiWebhookUrl(channelId)}
          hint={t('vapi.connectionStage.serverUrlHint')}
        />
        <CopyableSecret
          label={t('vapi.connectionStage.webhookSecretLabel')}
          value={webhookSecret}
          hint={t('vapi.connectionStage.webhookSecretHint')}
        />
      </div>
      <DialogFooter className={dialogFooterClass}>
        <Button variant="accent" className={dialogButtonClass} onClick={onDone}>
          {tCommon('done')}
        </Button>
      </DialogFooter>
    </>
  );
}

function VapiChannelDialog({
  open,
  onOpenChange,
  onSaved,
  editChannel,
  sources,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
  editChannel: VapiChannelDto;
  sources: ChannelSources | undefined;
}) {
  const t = useTranslations('dashboard.channels');
  const tCommon = useTranslations('common');
  const translate = useTranslateError();
  const [name, setName] = useState(editChannel.name);
  const [apiKey, setApiKey] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [assistantId, setAssistantId] = useState(editChannel.config?.assistantId ?? '');
  const [phoneNumberId, setPhoneNumberId] = useState(editChannel.config?.phoneNumberId ?? '');
  const [publicKey, setPublicKey] = useState(editChannel.config?.publicKey ?? '');
  const [assistants, setAssistants] = useState<ChannelOptionItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<FormErrorDetail | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [tab, setTab] = useChannelDialogTab(open);
  const knowledge = useChannelKnowledge(open, sources);

  useEffect(() => {
    if (!open) return;
    setName(editChannel.name);
    setApiKey('');
    setWebhookSecret('');
    setAssistantId(editChannel.config?.assistantId ?? '');
    setPhoneNumberId(editChannel.config?.phoneNumberId ?? '');
    setPublicKey(editChannel.config?.publicKey ?? '');
    setAssistants([]);
    setSubmitError(null);
    setFieldErrors({});
    setSaving(false);
    let cancelled = false;
    void api<ChannelOptionsResponse>(`/v1/conversations/channels/${editChannel.id}/options`, {
      method: 'POST',
    })
      .then((res) => {
        if (!cancelled) setAssistants(channelOptionsFor(res, 'assistants'));
      })
      .catch(() => {
        if (!cancelled) setAssistants([]);
      });
    return () => {
      cancelled = true;
    };
  }, [open, editChannel]);

  async function submit() {
    const payload: Record<string, unknown> = {
      channelId: editChannel.id,
      ...(name.trim() ? { name: name.trim() } : {}),
      ...(apiKey ? { apiKey } : {}),
      ...(webhookSecret ? { webhookSecret } : {}),
      ...(assistantId.trim() ? { assistantId: assistantId.trim() } : {}),
      ...(phoneNumberId.trim() ? { phoneNumberId: phoneNumberId.trim() } : {}),
      ...(publicKey.trim() ? { publicKey: publicKey.trim() } : {}),
    };
    const parsed = ConfigureVapiBody.safeParse(payload);
    if (!parsed.success) {
      setFieldErrors(zodIssuesToFieldErrors(parsed.error.issues, t));
      setTab('channel');
      return;
    }
    setFieldErrors({});
    setSaving(true);
    setSubmitError(null);
    try {
      await api('/v1/conversations/channels/vapi', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      const knowledgeError = await knowledge.commit(editChannel.id);
      onSaved();
      if (knowledgeError) {
        setSubmitError(knowledgeError);
        setTab('knowledge');
        return;
      }
      onOpenChange(false);
    } catch (err) {
      setSubmitError(toFormError(err, translate(err) || t('errors.updateVapi')));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={channelDialogContentClass}>
        <ChannelDialogShell
          eyebrow={t('knowledge.eyebrow', { kind: t('kindVoice'), name: editChannel.name })}
          title={t('vapi.editTitle')}
          description={t('vapi.editDescription')}
          tab={tab}
          onTabChange={setTab}
          knowledge={knowledge}
          channelName={name}
          onSubmit={() => void submit()}
          submitError={submitError}
          channelPanel={
            <div className="flex flex-col gap-4 pt-5">
              <FormField label={t('nameLabel')} hint={t('vapi.nameHint')}>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. main-vapi"
                  maxLength={120}
                />
              </FormField>
              <FormField label={t('vapi.apiKeyLabel')} hint={t('vapi.apiKeyHintEdit')}>
                <Input
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="••••"
                  autoComplete="off"
                />
              </FormField>
              <FormField
                label={t('vapi.publicKeyLabel')}
                hint={t('vapi.publicKeyHintEdit')}
                error={fieldErrors.publicKey}
              >
                <Input
                  value={publicKey}
                  onChange={(e) => setPublicKey(e.target.value)}
                  maxLength={256}
                  autoComplete="off"
                />
              </FormField>
              <FormField label={t('vapi.webhookSecretLabel')} hint={t('vapi.webhookSecretHintEdit')}>
                <WebhookSecretField
                  value={webhookSecret}
                  onChange={setWebhookSecret}
                  generateLabel={t('vapi.webhookSecretGenerate')}
                  regenerateLabel={t('vapi.webhookSecretRegenerate')}
                  emptyHint={t('vapi.webhookSecretKeepHint')}
                />
              </FormField>
              <FormField
                label={t('vapi.assistantIdLabel')}
                hint={t('vapi.assistantIdHint')}
                error={fieldErrors.assistantId}
              >
                {assistants.length > 0 ? (
                  <NativeSelect value={assistantId} onChange={(e) => setAssistantId(e.target.value)}>
                    {!assistants.some((a) => a.value === assistantId) && assistantId ? (
                      <option value={assistantId}>{assistantId}</option>
                    ) : null}
                    {assistants.map((a) => (
                      <option key={a.value} value={a.value}>
                        {optionLabel(a)}
                      </option>
                    ))}
                  </NativeSelect>
                ) : (
                  <Input
                    value={assistantId}
                    onChange={(e) => setAssistantId(e.target.value)}
                    maxLength={128}
                  />
                )}
              </FormField>
              <FormField
                label={t('vapi.phoneNumberIdLabel')}
                hint={t('vapi.phoneNumberIdHint')}
                error={fieldErrors.phoneNumberId}
              >
                <Input
                  value={phoneNumberId}
                  onChange={(e) => setPhoneNumberId(e.target.value)}
                  maxLength={128}
                />
              </FormField>
            </div>
          }
          actions={
            <ChannelDialogActions
              saving={saving}
              label={tCommon('saveChanges')}
              savingLabel={tCommon('saving')}
              onCancel={() => onOpenChange(false)}
            />
          }
        />
      </DialogContent>
    </Dialog>
  );
}

function PlaceVapiCallDialog({
  channel,
  onClose,
}: {
  channel: VapiChannelDto;
  onClose: () => void;
}) {
  const t = useTranslations('dashboard.channels');
  const tCommon = useTranslations('common');
  const translate = useTranslateError();
  const [to, setTo] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [placing, setPlacing] = useState(false);

  async function submit() {
    const trimmed = to.trim();
    if (!trimmed) return;
    const payload: Record<string, unknown> = { to: trimmed };
    if (customerName.trim()) payload.customerName = customerName.trim();
    const parsed = VapiCallInitiateBody.safeParse(payload);
    if (!parsed.success) {
      setError(zodIssuesToErrorMessage(parsed.error.issues, t));
      return;
    }
    setPlacing(true);
    setError(null);
    try {
      await api(`/v1/conversations/channels/vapi/${channel.id}/call`, {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      notify.success(t('vapi.placeCallDialog.success', { to: trimmed }));
      onClose();
    } catch (err) {
      setError(translate(err) || t('errors.placeVapiCall'));
    } finally {
      setPlacing(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('vapi.placeCallDialog.title')}</DialogTitle>
          <DialogDescription>
            {t('vapi.placeCallDialog.description', { name: channel.name })}
          </DialogDescription>
        </DialogHeader>
        <form
          className="mt-4 flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <FormField
            label={t('vapi.placeCallDialog.toLabel')}
            hint={t('vapi.placeCallDialog.toHint')}
            error={error ?? undefined}
          >
            <Input
              value={to}
              onChange={(e) => {
                setTo(e.target.value);
                if (error) setError(null);
              }}
              required
              autoFocus
              placeholder="+15551234567"
              aria-invalid={error ? true : undefined}
            />
          </FormField>
          <FormField
            label={t('vapi.placeCallDialog.customerNameLabel')}
            hint={t('vapi.placeCallDialog.customerNameHint')}
          >
            <Input
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              maxLength={120}
            />
          </FormField>
          <DialogFooter className={dialogFooterClass}>
            <Button
              type="button"
              variant="outline"
              className={dialogButtonClass}
              onClick={onClose}
              disabled={placing}
            >
              {tCommon('cancel')}
            </Button>
            <Button
              type="submit"
              variant="accent"
              className={dialogButtonClass}
              disabled={placing || !to.trim()}
              pending={placing}
            >
              {placing
                ? t('vapi.placeCallDialog.placing')
                : t('vapi.placeCallDialog.submit')}
              <span aria-hidden className="ml-1 font-mono">↵</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ChannelOptionStage({
  title,
  description,
  fieldLabel,
  fieldHint,
  emptyMessage,
  options,
  value,
  onChange,
  saving,
  onBack,
  onCreate,
}: {
  title: string;
  description: string;
  fieldLabel: string;
  fieldHint: string;
  emptyMessage: string;
  options: ChannelOptionItem[];
  value: string;
  onChange: (value: string) => void;
  saving: boolean;
  onBack: () => void;
  onCreate: () => void;
}) {
  const t = useTranslations('dashboard.channels');
  const tCommon = useTranslations('common');
  const hasOptions = options.length > 0;
  return (
    <>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      <div className="mt-4 flex flex-col gap-4">
        {hasOptions ? (
          <FormField label={fieldLabel} hint={fieldHint}>
            <NativeSelect value={value} onChange={(e) => onChange(e.target.value)}>
              {options.map((option) => (
                <option key={option.value} value={option.value}>
                  {optionLabel(option)}
                </option>
              ))}
            </NativeSelect>
          </FormField>
        ) : (
          <p className={dialogHintClass}>{emptyMessage}</p>
        )}
      </div>
      <DialogFooter className={dialogFooterClass}>
        <Button
          type="button"
          variant="outline"
          className={dialogButtonClass}
          onClick={onBack}
          disabled={saving}
        >
          {tCommon('back')}
        </Button>
        <Button
          type="button"
          variant="accent"
          className={dialogButtonClass}
          onClick={onCreate}
          disabled={saving || !hasOptions}
          pending={saving}
        >
          {saving ? tCommon('creating') : t('addVoiceDialog.create')}
        </Button>
      </DialogFooter>
    </>
  );
}

function ThrellChannelDialog({
  open,
  onOpenChange,
  onSaved,
  editChannel,
  sources,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
  editChannel: ThrellChannelDto;
  sources: ChannelSources | undefined;
}) {
  const t = useTranslations('dashboard.channels');
  const tCommon = useTranslations('common');
  const translate = useTranslateError();
  const confirm = useConfirm();
  const [name, setName] = useState(editChannel.name);
  const [apiKey, setApiKey] = useState('');
  const [workerId, setWorkerId] = useState(editChannel.config?.workerId ?? '');
  const [workers, setWorkers] = useState<ChannelOptionItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<FormErrorDetail | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [tab, setTab] = useChannelDialogTab(open);
  const knowledge = useChannelKnowledge(open, sources);

  useEffect(() => {
    if (!open) return;
    setName(editChannel.name);
    setApiKey('');
    setWorkerId(editChannel.config?.workerId ?? '');
    setWorkers([]);
    setSubmitError(null);
    setFieldErrors({});
    setSaving(false);
    let cancelled = false;
    void api<ChannelOptionsResponse>(`/v1/conversations/channels/${editChannel.id}/options`, {
      method: 'POST',
    })
      .then((res) => {
        if (!cancelled) setWorkers(channelOptionsFor(res, 'workers'));
      })
      .catch(() => {
        if (!cancelled) setWorkers([]);
      });
    return () => {
      cancelled = true;
    };
  }, [open, editChannel]);

  async function submit(replaceWebhook = false) {
    const payload: Record<string, unknown> = {
      channelId: editChannel.id,
      ...(name.trim() ? { name: name.trim() } : {}),
      ...(apiKey ? { apiKey } : {}),
      ...(workerId.trim() ? { workerId: workerId.trim() } : {}),
      ...(replaceWebhook ? { replaceWebhook: true } : {}),
    };
    const parsed = ConfigureThrellBody.safeParse(payload);
    if (!parsed.success) {
      setFieldErrors(zodIssuesToFieldErrors(parsed.error.issues, t));
      setTab('channel');
      return;
    }
    setFieldErrors({});
    setSaving(true);
    setSubmitError(null);
    try {
      await api('/v1/conversations/channels/threll', {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      const knowledgeError = await knowledge.commit(editChannel.id);
      onSaved();
      if (knowledgeError) {
        setSubmitError(knowledgeError);
        setTab('knowledge');
        return;
      }
      onOpenChange(false);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'webhook_conflict') {
        setSaving(false);
        const ok = await confirm({
          title: t('threll.replaceWebhook.title'),
          message: t('threll.replaceWebhook.message'),
          confirmLabel: t('threll.replaceWebhook.confirm'),
          cancelLabel: tCommon('cancel'),
          destructive: true,
        });
        if (ok) await submit(true);
        return;
      }
      setSubmitError(toFormError(err, translate(err) || t('errors.updateThrell')));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={channelDialogContentClass}>
        <ChannelDialogShell
          eyebrow={t('knowledge.eyebrow', { kind: t('kindVoice'), name: editChannel.name })}
          title={t('threll.editTitle')}
          description={t('threll.editDescription')}
          tab={tab}
          onTabChange={setTab}
          knowledge={knowledge}
          channelName={name}
          onSubmit={() => void submit()}
          submitError={submitError}
          channelPanel={
            <div className="flex flex-col gap-4 pt-5">
              <FormField label={t('nameLabel')} hint={t('threll.nameHint')}>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. main-threll"
                  maxLength={120}
                />
              </FormField>
              <FormField label={t('threll.apiKeyLabel')} hint={t('threll.apiKeyHintEdit')}>
                <Input
                  type="password"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder="••••"
                  autoComplete="off"
                />
              </FormField>
              <FormField
                label={t('threll.workerLabel')}
                hint={t('threll.workerHint')}
                error={fieldErrors.workerId}
              >
                {workers.length > 0 ? (
                  <NativeSelect value={workerId} onChange={(e) => setWorkerId(e.target.value)}>
                    {!workers.some((w) => w.value === workerId) && workerId ? (
                      <option value={workerId}>{workerId}</option>
                    ) : null}
                    {workers.map((worker) => (
                      <option key={worker.value} value={worker.value}>
                        {optionLabel(worker)}
                      </option>
                    ))}
                  </NativeSelect>
                ) : (
                  <Input
                    value={workerId}
                    onChange={(e) => setWorkerId(e.target.value)}
                    maxLength={128}
                  />
                )}
              </FormField>
            </div>
          }
          actions={
            <ChannelDialogActions
              saving={saving}
              label={tCommon('saveChanges')}
              savingLabel={tCommon('saving')}
              onCancel={() => onOpenChange(false)}
            />
          }
        />
      </DialogContent>
    </Dialog>
  );
}

function PlaceThrellCallDialog({
  channel,
  onClose,
}: {
  channel: ThrellChannelDto;
  onClose: () => void;
}) {
  const t = useTranslations('dashboard.channels');
  const tCommon = useTranslations('common');
  const translate = useTranslateError();
  const [to, setTo] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [placing, setPlacing] = useState(false);

  async function submit() {
    const trimmed = to.trim();
    if (!trimmed) return;
    const payload: Record<string, unknown> = { to: trimmed };
    if (customerName.trim()) payload.customerName = customerName.trim();
    const parsed = ThrellCallInitiateBody.safeParse(payload);
    if (!parsed.success) {
      setError(zodIssuesToErrorMessage(parsed.error.issues, t));
      return;
    }
    setPlacing(true);
    setError(null);
    try {
      await api(`/v1/conversations/channels/threll/${channel.id}/call`, {
        method: 'POST',
        body: JSON.stringify(parsed.data),
      });
      notify.success(t('threll.placeCallDialog.success', { to: trimmed }));
      onClose();
    } catch (err) {
      setError(translate(err) || t('errors.placeThrellCall'));
    } finally {
      setPlacing(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('threll.placeCallDialog.title')}</DialogTitle>
          <DialogDescription>
            {t('threll.placeCallDialog.description', { name: channel.name })}
          </DialogDescription>
        </DialogHeader>
        <form
          className="mt-4 flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <FormField
            label={t('threll.placeCallDialog.toLabel')}
            hint={t('threll.placeCallDialog.toHint')}
            error={error ?? undefined}
          >
            <Input
              value={to}
              onChange={(e) => {
                setTo(e.target.value);
                if (error) setError(null);
              }}
              required
              autoFocus
              placeholder="+15551234567"
              aria-invalid={error ? true : undefined}
            />
          </FormField>
          <FormField
            label={t('threll.placeCallDialog.customerNameLabel')}
            hint={t('threll.placeCallDialog.customerNameHint')}
          >
            <Input
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              maxLength={120}
            />
          </FormField>
          <DialogFooter className={dialogFooterClass}>
            <Button
              type="button"
              variant="outline"
              className={dialogButtonClass}
              onClick={onClose}
              disabled={placing}
            >
              {tCommon('cancel')}
            </Button>
            <Button
              type="submit"
              variant="accent"
              className={dialogButtonClass}
              disabled={placing || !to.trim()}
              pending={placing}
            >
              {placing
                ? t('threll.placeCallDialog.placing')
                : t('threll.placeCallDialog.submit')}
              <span aria-hidden className="ml-1 font-mono">↵</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
