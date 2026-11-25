import type { AutoAssignmentQueryPort } from '../../../domain';
import { ManageAutoAssignmentUseCase } from './manage-auto-assignment.use-case';

describe('ManageAutoAssignmentUseCase', () => {
  let port: jest.Mocked<AutoAssignmentQueryPort>;
  let useCase: ManageAutoAssignmentUseCase;

  beforeEach(() => {
    port = {
      isEnabled: jest.fn().mockResolvedValue(true),
      setEnabled: jest.fn().mockResolvedValue(undefined),
      candidates: jest.fn().mockResolvedValue([
        { userId: 'u_juan', name: 'Juan', openConversations: 1, lastAssignedAt: null },
        { userId: 'u_ana', name: 'Ana', openConversations: 0, lastAssignedAt: null },
      ]),
    };
    useCase = new ManageAutoAssignmentUseCase(port);
  });

  it('says whether it is on and who would get conversations now, by name', async () => {
    await expect(useCase.get('tenant_1')).resolves.toEqual({ enabled: true, availableNow: ['Ana', 'Juan'] });
  });

  it('turns it on or off and answers with the new state', async () => {
    port.isEnabled.mockResolvedValue(false);

    await expect(useCase.set('tenant_1', false)).resolves.toMatchObject({ enabled: false });
    expect(port.setEnabled).toHaveBeenCalledWith('tenant_1', false);
  });
});
