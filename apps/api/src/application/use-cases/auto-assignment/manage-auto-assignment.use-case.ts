import { Inject, Injectable } from '@nestjs/common';
import type { AutoAssignmentQueryPort } from '../../../domain';
import { AUTO_ASSIGNMENT_QUERY_PORT } from '../../ports/injection-tokens';

export interface AutoAssignmentSettings {
  readonly enabled: boolean;
  /** Names of the members on shift right now, alphabetically: who could get the next conversation. */
  readonly availableNow: readonly string[];
}

/** The owner turns automatic assignment on or off, and sees who is on shift. */
@Injectable()
export class ManageAutoAssignmentUseCase {
  constructor(@Inject(AUTO_ASSIGNMENT_QUERY_PORT) private readonly autoAssignment: AutoAssignmentQueryPort) {}

  async get(tenantId: string): Promise<AutoAssignmentSettings> {
    const [enabled, candidates] = await Promise.all([
      this.autoAssignment.isEnabled(tenantId),
      this.autoAssignment.candidates(tenantId),
    ]);
    const availableNow = candidates.map((candidate) => candidate.name).sort((a, b) => a.localeCompare(b, 'es'));
    return { enabled, availableNow };
  }

  async set(tenantId: string, enabled: boolean): Promise<AutoAssignmentSettings> {
    await this.autoAssignment.setEnabled(tenantId, enabled);
    return this.get(tenantId);
  }
}
