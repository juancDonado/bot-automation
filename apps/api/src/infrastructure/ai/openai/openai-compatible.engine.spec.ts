import { NoRedirectOpenAI } from './openai-compatible.engine';

describe('NoRedirectOpenAI', () => {
  it('never follows a redirect the server answers (it could point at the internal network)', async () => {
    const fetch = jest.fn().mockResolvedValue(
      new Response(JSON.stringify({ id: 'x', object: 'list', data: [] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    );
    const client = new NoRedirectOpenAI({
      apiKey: 'k',
      baseURL: 'https://ollama.miempresa.com/v1',
      fetch,
      maxRetries: 0,
    });

    await client.models.list();

    expect(fetch).toHaveBeenCalledWith(
      'https://ollama.miempresa.com/v1/models',
      expect.objectContaining({ redirect: 'manual' }),
    );
  });
});
