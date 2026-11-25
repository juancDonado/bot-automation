import { pickAssignee } from './auto-assignment';

const at = (iso: string) => new Date(iso);

describe('pickAssignee', () => {
  it('picks nobody when nobody is available', () => {
    expect(pickAssignee([])).toBeNull();
  });

  it('picks whoever has the fewest open conversations', () => {
    expect(
      pickAssignee([
        { userId: 'ana', name: 'Ana', openConversations: 3, lastAssignedAt: null },
        { userId: 'juan', name: 'Juan', openConversations: 1, lastAssignedAt: at('2026-11-25T10:00:00Z') },
      ])?.userId,
    ).toBe('juan');
  });

  it('on a tie, picks whoever got one longest ago, someone who never got one first', () => {
    const tie = [
      { userId: 'ana', name: 'Ana', openConversations: 1, lastAssignedAt: at('2026-11-25T10:00:00Z') },
      { userId: 'juan', name: 'Juan', openConversations: 1, lastAssignedAt: at('2026-11-25T09:00:00Z') },
    ];
    expect(pickAssignee(tie)?.userId).toBe('juan');
    expect(
      pickAssignee([...tie, { userId: 'eva', name: 'Eva', openConversations: 1, lastAssignedAt: null }])?.userId,
    ).toBe('eva');
  });

  it('breaks a full tie by name, so the choice never depends on the order of the list', () => {
    const ana = { userId: 'ana', name: 'Ana', openConversations: 0, lastAssignedAt: null };
    const juan = { userId: 'juan', name: 'Juan', openConversations: 0, lastAssignedAt: null };
    expect(pickAssignee([juan, ana])?.userId).toBe('ana');
    expect(pickAssignee([ana, juan])?.userId).toBe('ana');
  });
});
