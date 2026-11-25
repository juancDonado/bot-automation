import { ApiError } from '@/application/errors';
import { i18n } from '@/ui/i18n/i18n';
import { apiErrorMessage, applyApiError } from './form-errors';

describe('applyApiError', () => {
  const setError = vi.fn();
  beforeEach(() => setError.mockClear());

  it('puts each field error of a 400 on its field, in the language on screen', () => {
    const error = new ApiError(400, 'Invalid input.', 'INVALID_INPUT', {
      email: { code: 'INVALID_EMAIL', params: {} },
      password: { code: 'TOO_SHORT', params: { minimum: 12 } },
    });

    const message = applyApiError(error, setError, { fields: ['email', 'password'] });

    expect(setError).toHaveBeenCalledWith('email', { message: 'Escribe un email válido' });
    expect(setError).toHaveBeenCalledWith('password', { message: 'Debe tener al menos 12 caracteres' });
    expect(message).toBeNull();
  });

  it('keeps an error of a field the form does not have in the general message', () => {
    const error = new ApiError(400, 'Invalid input.', 'INVALID_INPUT', {
      'secrets.appSecret': { code: 'TOO_LONG', params: { maximum: 200 } },
    });

    const message = applyApiError(error, setError, { fields: ['email'] });

    expect(setError).not.toHaveBeenCalled();
    expect(message).toBe('secrets.appSecret: Debe tener como máximo 200 caracteres');
  });

  it('explains a field error it does not know as an invalid value', () => {
    const error = new ApiError(400, 'Invalid input.', 'INVALID_INPUT', { name: { code: 'SOMETHING_NEW', params: {} } });

    applyApiError(error, setError, { fields: ['name'] });

    expect(setError).toHaveBeenCalledWith('name', { message: 'Valor no válido' });
  });

  it('translates the code of the API with its values', () => {
    const error = new ApiError(409, 'The email is already in use.', 'EMAIL_TAKEN', {}, { email: 'ana@x.com' });

    expect(applyApiError(error, setError)).toBe('Ya existe un usuario con el email ana@x.com');
  });

  it('translates a 400 without fields by its code', () => {
    const error = new ApiError(
      400,
      'Missing WHATSAPP credentials.',
      'CHANNEL_CREDENTIALS_MISSING',
      {},
      {
        fields: 'appSecret, token',
      },
    );

    expect(applyApiError(error, setError)).toBe('Faltan credenciales: appSecret, token');
  });

  it('follows the language on screen', async () => {
    await i18n.changeLanguage('en');
    const error = new ApiError(409, 'The email is already in use.', 'EMAIL_TAKEN', {}, { email: 'ana@x.com' });

    expect(applyApiError(error, setError)).toBe('A user with the email ana@x.com already exists');
  });

  it('says the server could not be reached', () => {
    expect(applyApiError(new ApiError(0, 'No se pudo conectar con el servidor.', 'NETWORK'), setError)).toBe(
      'No se pudo conectar con el servidor.',
    );
  });

  it('explains an unknown code by its status, never with the text of the API', () => {
    const error = new ApiError(409, 'Something new happened.', 'SOMETHING_NEW');

    expect(applyApiError(error, setError)).toBe(
      'Otra persona cambió estos datos o ya existen. Recarga e intenta de nuevo.',
    );
  });

  it.each([new ApiError(500, 'boom'), new ApiError(418, 'teapot', 'SOMETHING_NEW'), new Error('bug')])(
    'falls back to a generic message for anything else',
    (error) => {
      expect(applyApiError(error, setError)).toBe('No se pudo guardar, intenta de nuevo');
    },
  );
});

describe('apiErrorMessage', () => {
  it('says who holds the conversation, or that someone else does', () => {
    const named = new ApiError(409, 'Taken.', 'CONVERSATION_ASSIGNED_TO_OTHER', {}, { assignee: 'Ana' });
    const unnamed = new ApiError(409, 'Taken.', 'CONVERSATION_ASSIGNED_TO_OTHER');

    expect(apiErrorMessage(named, 'x')).toBe('La atiende Ana: tómala para responder.');
    expect(apiErrorMessage(unnamed, 'x')).toBe('La atiende otra persona: tómala para responder.');
  });

  it('uses the fallback of the screen when neither the code nor the status says more', () => {
    expect(apiErrorMessage(new ApiError(500, 'boom'), 'No pudimos resumir la conversación.')).toBe(
      'No pudimos resumir la conversación.',
    );
    expect(apiErrorMessage(new Error('bug'), 'No pudimos resumir la conversación.')).toBe(
      'No pudimos resumir la conversación.',
    );
  });

  it('explains an AI engine failure', () => {
    expect(apiErrorMessage(new ApiError(502, 'Failed.', 'AI_ENGINE_UNAVAILABLE'), 'x')).toBe(
      'El motor de IA no está disponible. Intenta en unos minutos.',
    );
  });
});
