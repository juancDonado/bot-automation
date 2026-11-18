import { ChannelType } from '../../../domain';
import { GraphApiConnectionTester } from './graph-api-connection-tester';
import { GRAPH_API_BASE_URL } from './graph-api.constant';

const TOKEN = 'EAAG-secret-token';

describe('GraphApiConnectionTester', () => {
  let fetchMock: jest.SpyInstance;

  beforeEach(() => {
    fetchMock = jest.spyOn(global, 'fetch');
  });

  afterEach(() => fetchMock.mockRestore());

  it('asks Graph for the WhatsApp phone number with the access token', async () => {
    fetchMock.mockResolvedValue(new Response('{"id":"123"}', { status: 200 }));

    const result = await new GraphApiConnectionTester().test(ChannelType.WHATSAPP, {
      phoneNumberId: '123',
      accessToken: TOKEN,
    });

    expect(result).toEqual({ ok: true });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${GRAPH_API_BASE_URL}/123?fields=id`);
    expect(init.headers).toEqual({ Authorization: `Bearer ${TOKEN}` });
  });

  it('asks Graph for the Instagram account behind the token', async () => {
    fetchMock.mockResolvedValue(new Response('{"id":"9"}', { status: 200 }));

    await new GraphApiConnectionTester().test(ChannelType.INSTAGRAM, { accessToken: TOKEN });

    expect((fetchMock.mock.calls[0] as [string])[0]).toBe(`${GRAPH_API_BASE_URL}/me?fields=id`);
  });

  it('returns Graph’s error message without the token', async () => {
    const body = `{"error":{"message":"Invalid OAuth access token - Cannot parse access token ${TOKEN}","code":190}}`;
    fetchMock.mockResolvedValue(new Response(body, { status: 401 }));

    const result = await new GraphApiConnectionTester().test(ChannelType.WHATSAPP, {
      phoneNumberId: '123',
      accessToken: TOKEN,
    });

    expect(result.ok).toBe(false);
    expect(result.ok === false && result.reason).toContain('Invalid OAuth access token');
    expect(JSON.stringify(result)).not.toContain(TOKEN);
  });

  it('reports a network failure as a failed test', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));

    const result = await new GraphApiConnectionTester().test(ChannelType.INSTAGRAM, { accessToken: TOKEN });

    expect(result).toEqual({ ok: false, reason: 'Could not reach Meta: fetch failed' });
  });
});
