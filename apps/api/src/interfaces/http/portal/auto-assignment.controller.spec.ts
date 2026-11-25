import { BadRequestException } from '@nestjs/common';
import type { ManageAutoAssignmentUseCase } from '../../../application';
import { AutoAssignmentController } from './auto-assignment.controller';

describe('AutoAssignmentController', () => {
  const settings = { enabled: true, availableNow: ['Ana'] };
  const useCase = { get: jest.fn().mockResolvedValue(settings), set: jest.fn().mockResolvedValue(settings) };
  const controller = new AutoAssignmentController(useCase as unknown as ManageAutoAssignmentUseCase);

  beforeEach(() => useCase.set.mockClear());

  it('serves and saves the switch of the company', async () => {
    await expect(controller.get('tenant_1')).resolves.toEqual({ autoAssignment: settings });
    await expect(controller.save('tenant_1', { enabled: true })).resolves.toEqual({ autoAssignment: settings });
    expect(useCase.set).toHaveBeenCalledWith('tenant_1', true);
  });

  it.each([{}, { enabled: 'yes' }, { enabled: true, extra: 1 }])('rejects %p', async (body) => {
    await expect(controller.save('tenant_1', body)).rejects.toThrow(BadRequestException);
    expect(useCase.set).not.toHaveBeenCalled();
  });
});
