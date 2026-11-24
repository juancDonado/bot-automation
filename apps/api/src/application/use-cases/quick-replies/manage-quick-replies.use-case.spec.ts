import type { QuickReply, QuickReplyRepositoryPort } from '../../../domain';
import { DomainError, MAX_QUICK_REPLIES_PER_TENANT, QUICK_REPLY_TITLE_MAX } from '../../../domain';
import { QuickReplyNotFoundError } from '../../errors/portal.errors';
import { ManageQuickRepliesUseCase } from './manage-quick-replies.use-case';

const REPLY: QuickReply = { id: 'qr_1', title: 'Horarios', body: 'Abrimos de 9 a 18.', updatedAt: new Date() };

describe('ManageQuickRepliesUseCase', () => {
  let repository: jest.Mocked<QuickReplyRepositoryPort>;
  let useCase: ManageQuickRepliesUseCase;

  beforeEach(() => {
    repository = {
      list: jest.fn().mockResolvedValue([REPLY]),
      count: jest.fn().mockResolvedValue(1),
      create: jest.fn().mockResolvedValue(REPLY),
      update: jest.fn().mockResolvedValue(REPLY),
      remove: jest.fn().mockResolvedValue(true),
    };
    useCase = new ManageQuickRepliesUseCase(repository);
  });

  it('lists the company quick replies', async () => {
    await expect(useCase.list('tenant_1')).resolves.toEqual([REPLY]);
    expect(repository.list).toHaveBeenCalledWith('tenant_1');
  });

  it('creates one with the title and text trimmed', async () => {
    await useCase.create('tenant_1', { title: '  Horarios ', body: '\nAbrimos de 9 a 18.  ' });

    expect(repository.create).toHaveBeenCalledWith('tenant_1', { title: 'Horarios', body: 'Abrimos de 9 a 18.' });
  });

  it.each([
    ['an empty title', { title: '   ', body: 'Hola' }],
    ['an empty text', { title: 'Saludo', body: '  ' }],
    ['a title that is too long', { title: 'x'.repeat(QUICK_REPLY_TITLE_MAX + 1), body: 'Hola' }],
  ])('rejects %s', async (_case, input) => {
    await expect(useCase.create('tenant_1', input)).rejects.toThrow(DomainError);
    expect(repository.create).not.toHaveBeenCalled();
  });

  it('stops at the per-company limit', async () => {
    repository.count.mockResolvedValue(MAX_QUICK_REPLIES_PER_TENANT);

    await expect(useCase.create('tenant_1', { title: 'Otra', body: 'Hola' })).rejects.toThrow(DomainError);
    expect(repository.create).not.toHaveBeenCalled();
  });

  it('edits and deletes only quick replies of the company', async () => {
    await useCase.update('tenant_1', 'qr_1', { title: 'Horario', body: 'De 9 a 18.' });
    expect(repository.update).toHaveBeenCalledWith('tenant_1', 'qr_1', { title: 'Horario', body: 'De 9 a 18.' });

    repository.update.mockResolvedValue(null);
    await expect(useCase.update('tenant_1', 'qr_x', { title: 'A', body: 'B' })).rejects.toThrow(
      QuickReplyNotFoundError,
    );

    await useCase.remove('tenant_1', 'qr_1');
    expect(repository.remove).toHaveBeenCalledWith('tenant_1', 'qr_1');
    repository.remove.mockResolvedValue(false);
    await expect(useCase.remove('tenant_1', 'qr_x')).rejects.toThrow(QuickReplyNotFoundError);
  });
});
