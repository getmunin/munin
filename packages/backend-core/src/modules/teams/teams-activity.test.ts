import { describe, expect, it } from 'vitest';
import { activityThreadRef, TeamsActivitySchema, type TeamsInboundActivity } from './teams-activity.ts';

const SERVICE_URL = 'https://connector.test/emea/';
const CHANNEL_ID = ['19:support', 'thread.tacv2'].join('@');
const OTHER_CHANNEL_ID = ['19:parsed', 'thread.tacv2'].join('@');

function activity(overrides: Record<string, unknown>): TeamsInboundActivity {
  return TeamsActivitySchema.parse({
    type: 'message',
    serviceUrl: SERVICE_URL,
    conversation: { id: `${CHANNEL_ID};messageid=1700000000001` },
    ...overrides,
  });
}

describe('activityThreadRef', () => {
  it('takes the root from channelData.replyChain before parsing conversation.id', () => {
    const ref = activityThreadRef(
      activity({
        conversation: { id: `${OTHER_CHANNEL_ID};messageid=1700000000009` },
        channelData: { channel: { id: CHANNEL_ID }, replyChain: { id: '1700000000001' } },
      }),
    );
    expect(ref).toEqual({ channelId: CHANNEL_ID, rootActivityId: '1700000000001' });
  });

  it('resolves a thread reply shaped like the ones Teams sends, which carry no replyToId', () => {
    const ref = activityThreadRef(
      activity({
        channelData: {
          tenant: { id: 'tenant-1' },
          team: { id: CHANNEL_ID, aadGroupId: 'group-1' },
          channel: { id: CHANNEL_ID },
          replyChain: { id: '1700000000001' },
          teamsChannelId: CHANNEL_ID,
          teamsTeamId: CHANNEL_ID,
        },
      }),
    );
    expect(ref).toEqual({ channelId: CHANNEL_ID, rootActivityId: '1700000000001' });
  });

  it('falls back to parsing conversation.id, then replyToId, when replyChain is absent', () => {
    expect(activityThreadRef(activity({})).rootActivityId).toBe('1700000000001');
    expect(
      activityThreadRef(activity({ conversation: { id: CHANNEL_ID }, replyToId: '1700000000002' }))
        .rootActivityId,
    ).toBe('1700000000002');
    expect(activityThreadRef(activity({ conversation: { id: CHANNEL_ID } }))).toEqual({
      channelId: CHANNEL_ID,
      rootActivityId: null,
    });
  });

  it('rejects an empty replyChain id instead of treating it as a root', () => {
    expect(
      TeamsActivitySchema.safeParse({
        type: 'message',
        serviceUrl: SERVICE_URL,
        conversation: { id: CHANNEL_ID },
        channelData: { replyChain: { id: '' } },
      }).success,
    ).toBe(false);
  });
});
