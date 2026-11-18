import { BadGatewayException, BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { ConversationNotFoundError, ConversationNotWithHumanError, TenantNotFoundError } from '../../../application';
import { ChannelDeliveryError } from '../../../domain';
import { parseReplyText, toHttpError } from './human-agent.controller';

describe('parseReplyText', () => {
  it('returns the trimmed text', () => {
    expect(parseReplyText({ text: '  Hola  ' })).toBe('Hola');
  });

  it.each([[undefined], [null], [{}], [{ text: '' }], [{ text: '   ' }], [{ text: 42 }], [{ text: 'x'.repeat(4097) }]])(
    'rejects an invalid body (%j)',
    (body) => {
      expect(() => parseReplyText(body)).toThrow(BadRequestException);
    },
  );
});

describe('toHttpError', () => {
  it.each([
    [new TenantNotFoundError('t'), NotFoundException],
    [new ConversationNotFoundError('t', 'c'), NotFoundException],
    [new ConversationNotWithHumanError('c', 'OPEN'), ConflictException],
    [new ChannelDeliveryError('WhatsApp send failed: HTTP 401', false), BadGatewayException],
  ])('maps %p', (error, httpError) => {
    expect(toHttpError(error)).toBeInstanceOf(httpError);
  });

  it('leaves unexpected errors as they are (500)', () => {
    const error = new Error('boom');

    expect(toHttpError(error)).toBe(error);
  });
});
