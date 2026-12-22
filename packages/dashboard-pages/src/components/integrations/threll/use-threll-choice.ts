import { useEffect, useState } from 'react';
import {
  MAX_CUSTOMER_TOOLS,
  THRELL_CONFIRM_CODE_TOOL,
  type ThrellSetupDto,
  type ThrellToolDto,
  type ThrellToolsDto,
} from '@getmunin/types';
import { api } from '../../../api';
import { useTranslateError } from '../../../i18n/translate-error';

export type ThrellKeySource = { apiKey: string } | { setupId: string };

export const MAX_TICKED_TOOLS = MAX_CUSTOMER_TOOLS - 1;

export interface ThrellChoice {
  phone: boolean;
  setPhone: (next: boolean) => void;
  chatEmail: boolean;
  setChatEmail: (next: boolean) => void;
  chatEmailDisabled: boolean;
  tools: ThrellToolDto[] | null;
  toolsError: string | null;
  confirmsCode: boolean;
  ticked: ReadonlySet<string>;
  toggle: (name: string) => void;
  valid: boolean;
  payload: { phone: boolean; tools: string[] | null };
}

interface Loaded {
  workerId: string;
  tools: ThrellToolDto[] | null;
  error: string | null;
}

export function useThrellChoice(
  source: ThrellKeySource,
  workerId: string,
  current?: ThrellSetupDto,
): ThrellChoice {
  const translate = useTranslateError();
  const [phone, setPhone] = useState(current ? current.phone !== null : true);
  const [wantsChatEmail, setWantsChatEmail] = useState(current ? current.chatEmail !== null : true);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [picked, setPicked] = useState<{ workerId: string; names: Set<string> } | null>(null);
  const sourceKey = JSON.stringify(source);

  useEffect(() => {
    if (!workerId) return;
    let stale = false;
    api<ThrellToolsDto>('/v1/threll/tools', {
      method: 'POST',
      body: JSON.stringify({ ...(JSON.parse(sourceKey) as ThrellKeySource), workerId }),
    })
      .then(({ tools }) => {
        if (!stale) setLoaded({ workerId, tools, error: null });
      })
      .catch((err: unknown) => {
        if (!stale) setLoaded({ workerId, tools: null, error: translate(err) });
      });
    return () => {
      stale = true;
    };
  }, [sourceKey, workerId, translate]);

  const answer = loaded?.workerId === workerId ? loaded : null;
  const offered =
    answer?.tools?.filter((tool) => tool.name !== THRELL_CONFIRM_CODE_TOOL) ?? null;
  const saved =
    current?.id === workerId
      ? current.chatEmail?.tools.filter((name) => name !== THRELL_CONFIRM_CODE_TOOL)
      : undefined;
  const defaults =
    saved ??
    offered
      ?.filter((tool) => tool.readOnly)
      .slice(0, MAX_TICKED_TOOLS)
      .map((tool) => tool.name) ??
    [];
  const ticked = picked?.workerId === workerId ? picked.names : new Set(defaults);

  const hadChatEmail = Boolean(current?.chatEmail);
  const unavailable =
    offered?.length === 0 || (answer?.error != null && !hadChatEmail && saved === undefined);
  const chatEmail = wantsChatEmail && !unavailable;
  const known = offered !== null || saved !== undefined;

  function toggle(name: string) {
    const names = new Set(ticked);
    if (!names.delete(name)) names.add(name);
    setPicked({ workerId, names });
  }

  return {
    phone,
    setPhone,
    chatEmail,
    setChatEmail: setWantsChatEmail,
    chatEmailDisabled: unavailable,
    tools: offered,
    toolsError: answer?.error ?? null,
    confirmsCode: answer?.tools?.some((tool) => tool.needsVerification) ?? false,
    ticked,
    toggle,
    valid: (phone || chatEmail) && (!chatEmail || (known && ticked.size > 0)),
    payload: { phone, tools: chatEmail ? [...ticked] : null },
  };
}
