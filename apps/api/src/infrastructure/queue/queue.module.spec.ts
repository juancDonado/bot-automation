import { HandoffModule } from '../handoff/handoff.module';
import { PersistenceModule } from '../persistence/persistence.module';
import { QueueModule } from './queue.module';

describe('QueueModule', () => {
  it('imports what the summary worker injects (hand-off notifier, conversation repository)', () => {
    const imports = Reflect.getMetadata('imports', QueueModule) as unknown[];

    expect(imports).toEqual(expect.arrayContaining([HandoffModule, PersistenceModule]));
  });
});
