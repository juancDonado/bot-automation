import { ApiError } from '@/application/errors';
import { applyApiError } from './form-errors';

describe('applyApiError', () => {
  const setError = vi.fn();
  beforeEach(() => setError.mockClear());

  it('puts each field error of a 400 on its field and needs no general message', () => {
    const error = new ApiError(400, 'Invalid input.', null, { email: 'Invalid email', name: 'Required' });

    const message = applyApiError(error, setError, { fields: ['email', 'name'] });

    expect(setError).toHaveBeenCalledWith('email', { message: 'Invalid email' });
    expect(setError).toHaveBeenCalledWith('name', { message: 'Required' });
    expect(message).toBeNull();
  });

  it('keeps an error of a field the form does not have in the general message', () => {
    const error = new ApiError(400, 'Invalid input.', null, { 'secrets.appSecret': 'Too long' });

    const message = applyApiError(error, setError, { fields: ['email'] });

    expect(setError).not.toHaveBeenCalled();
    expect(message).toBe('secrets.appSecret: Too long');
  });

  it('uses the reason the API gave for a 400 without fields', () => {
    const error = new ApiError(400, 'Missing WHATSAPP credentials: appSecret.');

    expect(applyApiError(error, setError)).toBe('Missing WHATSAPP credentials: appSecret.');
  });

  it('explains a duplicate (409) with the text of the form, or the one of the API', () => {
    const error = new ApiError(409, 'The email "ana@x.com" is already in use.');

    expect(applyApiError(error, setError, { conflict: 'Ya existe un usuario con ese email' })).toBe(
      'Ya existe un usuario con ese email',
    );
    expect(applyApiError(error, setError)).toBe('The email "ana@x.com" is already in use.');
  });

  it('says the server could not be reached', () => {
    expect(applyApiError(new ApiError(0, 'No se pudo conectar con el servidor.', 'NETWORK'), setError)).toBe(
      'No se pudo conectar con el servidor.',
    );
  });

  it.each([new ApiError(500, 'boom'), new ApiError(403, 'Forbidden'), new Error('bug')])(
    'falls back to a generic message for anything else',
    (error) => {
      expect(applyApiError(error, setError)).toBe('No se pudo guardar, intenta de nuevo');
    },
  );
});
