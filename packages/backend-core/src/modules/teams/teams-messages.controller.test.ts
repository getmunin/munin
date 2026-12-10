import { describe, expect, it } from 'vitest';
import { PATH_METADATA } from '@nestjs/common/constants.js';
import { ALLOW_ANONYMOUS } from '../../common/auth/auth.guard.ts';
import { invokeMessage, type InvokeResponse } from './teams-projection.ts';
import {
  INVOKE_STILL_WORKING,
  TeamsMessagesController,
  withInvokeDeadline,
  type TeamsActivityReceiver,
  type TeamsInvokeHandler,
} from './teams-messages.controller.ts';

function fakeResponse() {
  const res = {
    statusCode: 0,
    body: undefined as unknown,
    status(code: number) {
      res.statusCode = code;
      return res;
    },
    json(body: unknown) {
      res.body = body;
      return res;
    },
  };
  return res;
}

describe('TeamsMessagesController', () => {
  it('stays callable without a Munin credential, since Teams authenticates with its own JWT', () => {
    expect(Reflect.getMetadata(ALLOW_ANONYMOUS, TeamsMessagesController)).toBe(true);
    expect(Reflect.getMetadata(PATH_METADATA, TeamsMessagesController)).toBe('v1/teams');
  });

  it('answers 401 and never touches the inbound pipeline when the Bot Connector token is missing', async () => {
    let touched = false;
    const inbound: TeamsActivityReceiver = {
      integrationForApp: () => {
        touched = true;
        return Promise.resolve(null);
      },
      tenantMatches: () => true,
      processActivity: () => {
        touched = true;
        return Promise.resolve();
      },
    };
    const interactions: TeamsInvokeHandler = {
      handleInvoke: () => {
        touched = true;
        return Promise.resolve({ status: 200, body: {} });
      },
    };
    const controller = new TeamsMessagesController(inbound, interactions, {
      resolve: () => Promise.resolve(null),
    });
    const res = fakeResponse();
    await controller.handle(
      { type: 'message', serviceUrl: 'https://smba.trafficmanager.net/emea/' },
      { headers: {} },
      res,
    );
    expect(res.statusCode).toBe(401);
    expect(touched).toBe(false);
  });

  it('answers a card click before the Teams invoke deadline even when the action is slow', async () => {
    let finish: (value: InvokeResponse) => void = () => undefined;
    const slow = new Promise<InvokeResponse>((resolve) => {
      finish = resolve;
    });
    const response = await withInvokeDeadline(slow, 10, () => undefined);
    expect(response).toEqual(invokeMessage(INVOKE_STILL_WORKING));
    finish({ status: 200, body: {} });
  });

  it('returns the action result when it lands in time', async () => {
    const response = await withInvokeDeadline(Promise.resolve(invokeMessage('Done.')), 1_000, () => undefined);
    expect(response).toEqual(invokeMessage('Done.'));
  });

  it('logs a failure that arrives after the deadline instead of leaving it unhandled', async () => {
    let fail: (err: Error) => void = () => undefined;
    const slow = new Promise<InvokeResponse>((_resolve, reject) => {
      fail = reject;
    });
    const failures: unknown[] = [];
    await withInvokeDeadline(slow, 10, (err) => failures.push(err));
    fail(new Error('boom'));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(failures).toHaveLength(1);
  });
});
