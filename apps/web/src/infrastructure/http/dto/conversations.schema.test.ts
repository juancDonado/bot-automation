import { conversationDetailSchema } from './conversations.schema';

describe('conversationDetailSchema', () => {
  it('reads the assignee, the reply window, who wrote each message and the assignment marks', () => {
    const detail = conversationDetailSchema.parse({
      conversation: {
        id: 'c1',
        channel: 'WHATSAPP',
        contact: { externalId: '52199', displayName: 'Laura' },
        status: 'WAITING_HUMAN',
        lastMessageAt: '2026-11-21T10:00:00.000Z',
        lastMessagePreview: 'hola',
        hasLead: false,
        hasHandoff: true,
        assignee: { id: 'u_ana', name: 'Ana' },
        replyWindowEndsAt: '2026-11-22T10:00:00.000Z',
      },
      timeline: [
        {
          kind: 'message',
          id: 'm1',
          direction: 'OUTBOUND',
          content: { type: 'TEXT', text: 'te ayudo' },
          deliveryStatus: 'SENT',
          sentBy: { name: 'Ana' },
          at: '2026-11-21T10:00:00.000Z',
        },
        {
          kind: 'assignment',
          type: 'TRANSFERRED',
          actorName: 'Juan',
          fromName: 'Ana',
          at: '2026-11-21T10:05:00.000Z',
        },
      ],
    });

    expect(detail.conversation.assignee).toEqual({ id: 'u_ana', name: 'Ana' });
    expect(detail.replyWindowEndsAt).toEqual(new Date('2026-11-22T10:00:00.000Z'));
    expect(detail.timeline[0]).toMatchObject({ kind: 'message', author: 'Ana' });
    expect(detail.timeline[1]).toEqual({
      kind: 'assignment',
      type: 'TRANSFERRED',
      actorName: 'Juan',
      fromName: 'Ana',
      at: new Date('2026-11-21T10:05:00.000Z'),
    });
  });
});
