import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import type {
  SaveThrellSetupBodyT,
  ThrellSetupDto,
  ThrellSetupStatusDto,
  ThrellToolsDto,
} from '@getmunin/types';
import { ApiError } from '../../../api';
import { renderWithProviders } from '../../../test/render';

const nora: ThrellSetupDto = {
  id: 'wrk_nora',
  name: 'Nora',
  accountName: 'Acme',
  phone: { channelId: 'cch_1', active: true },
  chatEmail: {
    connectionId: 'cnc_1',
    tools: ['cases__find_mine', 'identity__confirm_code'],
    lastTestError: null,
  },
};

const live: ThrellToolsDto = {
  tools: [
    { name: 'cases__find_mine', title: 'Find my cases', description: null, readOnly: true, needsVerification: true },
    { name: 'calendar__book', title: 'Book a time', description: null, readOnly: false, needsVerification: false },
    { name: 'identity__confirm_code', title: 'Confirm verification code', description: null, readOnly: false, needsVerification: false },
  ],
  vipps: {
    connected: true,
    birthDate: 'off',
    callbackUrl: 'https://threll.example.com/verify/callback',
    lastLoginAt: null,
  },
  links: {
    integrations: 'https://threll.example.com/integrations',
    vipps: 'https://threll.example.com/integrations/vipps',
  },
};

const server = {
  status: (): ThrellSetupStatusDto => ({ ok: true, setup: live }),
  tools: (_workerId: string): ThrellToolsDto => live,
  save: (id: string, body: SaveThrellSetupBodyT): ThrellSetupDto => ({
    ...nora,
    id,
    phone: body.phone ? nora.phone : null,
    chatEmail: body.tools ? { ...nora.chatEmail!, tools: body.tools } : null,
  }),
};
const defaults = { ...server };
const saves: Array<{ id: string; body: SaveThrellSetupBodyT }> = [];

vi.mock('../../../api', async (original) => ({
  ...(await original<object>()),
  api: vi.fn(async (path: string, init?: RequestInit) => {
    await Promise.resolve();
    const body: unknown = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    if (path.endsWith('/status')) return server.status();
    if (path === '/v1/threll/tools') return server.tools((body as { workerId: string }).workerId);
    if (path === '/v1/threll/workers') {
      return {
        accountName: 'Acme',
        workers: [
          { id: 'wrk_nora', name: 'Nora', phoneNumber: null },
          { id: 'wrk_jonas', name: 'Jonas', phoneNumber: null },
        ],
      };
    }
    if (init?.method === 'PUT') {
      const id = path.split('/').pop()!;
      saves.push({ id, body: body as SaveThrellSetupBodyT });
      return server.save(id, body as SaveThrellSetupBodyT);
    }
    throw new Error(`unexpected request to ${path}`);
  }),
}));

const { ThrellCards } = await import('./threll-cards');

function failure(code: string): ApiError {
  return new ApiError({
    status: 400,
    statusText: '',
    endpoint: '',
    method: '',
    requestId: null,
    message: code,
    code,
  });
}

const button = (name: string) => screen.findByRole('button', { name });
const click = async (name: string) => fireEvent.click(await button(name));
const box = (name: RegExp) => screen.findByRole<HTMLInputElement>('checkbox', { name });

async function connectUntilChoice() {
  renderWithProviders(<ThrellCards setups={[]} onChanged={() => undefined} />);
  await click('Connect');
  fireEvent.change(await screen.findByLabelText('API key'), { target: { value: 'key-acme' } });
  await click('Continue');
  await screen.findByRole('heading', { name: 'Choose a threll' });
}

async function openEdit(setup: ThrellSetupDto = nora, item = 'Change threll or channels') {
  renderWithProviders(<ThrellCards setups={[setup]} onChanged={() => undefined} />);
  await click('More actions');
  await click(item);
  await screen.findByRole('heading', { name: 'Edit Threll' });
}

describe('ThrellCards', () => {
  beforeEach(() => {
    Object.assign(server, defaults);
    saves.length = 0;
  });

  it('connects phone, chat and email with one key, and shows what is left in Vipps', async () => {
    await connectUntilChoice();

    expect((await box(/Find my cases/)).checked).toBe(true);
    expect((await box(/Book a time/)).checked).toBe(false);
    const code = await box(/Confirm verification code/);
    expect([code.checked, code.disabled]).toEqual([true, true]);
    await click('Connect');

    await screen.findByRole('heading', { name: 'Connected, with two things left' });
    expect(saves).toEqual([
      {
        id: 'wrk_nora',
        body: { apiKey: 'key-acme', phone: true, tools: ['cases__find_mine'] },
      },
    ]);
    screen.getByText('https://threll.example.com/verify/callback');
    const link = screen.getByRole('link', { name: 'Open Vipps settings in Threll' });
    expect(link.getAttribute('href')).toBe(live.links.vipps);
  });

  it('still connects the phone when the threll has nothing to look up', async () => {
    server.tools = () => ({ ...live, tools: [] });
    await connectUntilChoice();

    await screen.findByText(/Nora has nothing to look things up in yet/);
    expect((await box(/Chat and email/)).disabled).toBe(true);
    await click('Connect');

    await waitFor(() => expect(saves[0]?.body.tools).toBeNull());
  });

  it('asks before taking over calls that already go somewhere else', async () => {
    server.save = (id, body) => {
      if (!body.replaceWebhook) throw failure('webhook_conflict');
      return defaults.save(id, body);
    };
    await connectUntilChoice();
    await box(/Find my cases/);
    await click('Connect');
    await click('Replace');

    await screen.findByRole('heading', { name: /Connected/ });
    expect(saves.map(({ body }) => body.replaceWebhook)).toEqual([undefined, true]);
  });

  it('shows on the card what is left, and that calls already work', async () => {
    renderWithProviders(<ThrellCards setups={[nora]} onChanged={() => undefined} />);

    await screen.findByText('2 steps left');
    screen.getByText('Calls work. Customers can’t verify in chat and email yet.');
    await click('Finish setup');
    await screen.findByRole('heading', { name: 'Connected, with two things left' });
  });

  it('asks for a new key without touching the rest of the setup', async () => {
    server.status = () => ({ ok: false, code: 'threll_unauthorized', error: 'x' });
    server.tools = () => {
      throw failure('threll_unauthorized');
    };
    renderWithProviders(<ThrellCards setups={[nora]} onChanged={() => undefined} />);
    await screen.findByText('New key needed');
    await click('Enter a new key');
    const key = await screen.findByLabelText('API key');
    expect(screen.queryByRole('button', { name: 'Choose tools' })).toBeNull();
    fireEvent.change(key, { target: { value: 'key-2' } });
    await click('Save');

    await waitFor(() =>
      expect(saves).toEqual([
        { id: 'wrk_nora', body: { apiKey: 'key-2', phone: true, tools: ['cases__find_mine'] } },
      ]),
    );
  });

  it('keeps chat and email when Threll does not answer while the phone is turned off', async () => {
    server.tools = () => {
      throw failure('threll_setup_unreadable');
    };
    await openEdit();
    await screen.findByText(/Couldn’t get the list of tools/);
    fireEvent.click(await box(/Phone/));
    await click('Save');

    await waitFor(() =>
      expect(saves[0]?.body).toEqual({ phone: false, tools: ['cases__find_mine'] }),
    );
  });

  it('does not drop chat and email when the tools of a new threll cannot be read', async () => {
    server.tools = (workerId) => {
      if (workerId === 'wrk_jonas') throw failure('threll_setup_unreadable');
      return live;
    };
    await openEdit();
    await screen.findByRole('option', { name: 'Jonas' });
    fireEvent.change(screen.getByLabelText('Threll'), { target: { value: 'wrk_jonas' } });
    await screen.findByText(/Couldn’t get the list of tools/);

    expect((await button('Save')).hasAttribute('disabled')).toBe(true);
  });

  it('moves to another threll with the tools that one has', async () => {
    await openEdit();
    await screen.findByRole('option', { name: 'Jonas' });
    fireEvent.change(screen.getByLabelText('Threll'), { target: { value: 'wrk_jonas' } });
    await waitFor(async () => expect((await button('Save')).hasAttribute('disabled')).toBe(false));
    await click('Save');

    await waitFor(() =>
      expect(saves).toEqual([
        {
          id: 'wrk_jonas',
          body: { replaces: 'wrk_nora', phone: true, tools: ['cases__find_mine'] },
        },
      ]),
    );
  });

  it('opens the list of tools straight away from Choose tools', async () => {
    await openEdit(nora, 'Choose tools');
    fireEvent.click(await box(/Book a time/));
    await click('Save');

    await waitFor(() =>
      expect(saves[0]?.body.tools).toEqual(['cases__find_mine', 'calendar__book']),
    );
  });

  it('says what stops before removing', async () => {
    renderWithProviders(<ThrellCards setups={[nora]} onChanged={() => undefined} />);
    await click('More actions');
    await click('Remove');
    const dialog = (await screen.findByText('Remove Nora?')).closest<HTMLElement>('[role=dialog]')!;
    within(dialog).getByText(/Nora keeps answering the phone/);
  });
});
