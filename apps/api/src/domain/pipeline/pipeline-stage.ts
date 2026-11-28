import { DomainError } from '../errors/domain.error';
import { isTagColor, type TagColor } from '../conversation/conversation-tag';

/** Still being worked, or closed as won or lost. Each company has exactly one WON and one LOST stage. */
export type PipelineStageKind = 'OPEN' | 'WON' | 'LOST';

/** Default stages: the portal names them in its language until the company renames them. */
export const STAGE_PRESETS = ['new', 'contacted', 'proposal', 'won', 'lost'] as const;
export type StagePreset = (typeof STAGE_PRESETS)[number];

export const STAGE_NAME_MAX = 30;
/** Open stages a company can have (WON and LOST come on top). */
export const MAX_OPEN_STAGES = 10;

/** A stage of a company's sales pipeline (CRM). */
export interface PipelineStage {
  readonly id: string;
  /** Null while a default stage keeps its preset name. */
  readonly name: string | null;
  readonly preset: StagePreset | null;
  readonly color: TagColor;
  readonly kind: PipelineStageKind;
  /** Order among the open stages. */
  readonly position: number;
}

export interface DefaultStage {
  readonly preset: StagePreset;
  readonly color: TagColor;
  readonly kind: PipelineStageKind;
  readonly position: number;
}

export const DEFAULT_STAGES: readonly DefaultStage[] = [
  { preset: 'new', color: 'blue', kind: 'OPEN', position: 0 },
  { preset: 'contacted', color: 'yellow', kind: 'OPEN', position: 1 },
  { preset: 'proposal', color: 'purple', kind: 'OPEN', position: 2 },
  { preset: 'won', color: 'green', kind: 'WON', position: 0 },
  { preset: 'lost', color: 'red', kind: 'LOST', position: 0 },
];

const KIND_ORDER: Readonly<Record<PipelineStageKind, number>> = { OPEN: 0, WON: 1, LOST: 2 };

/** Board order: the open stages by position, then WON, then LOST. */
export function sortStages(stages: readonly PipelineStage[]): PipelineStage[] {
  return [...stages].sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.position - b.position);
}

export function isStagePreset(value: string | null): value is StagePreset {
  return value !== null && (STAGE_PRESETS as readonly string[]).includes(value);
}

export function isStageKind(value: string): value is PipelineStageKind {
  return value === 'OPEN' || value === 'WON' || value === 'LOST';
}

export interface PipelineStageInput {
  readonly name: string;
  readonly color: string;
}

/** The name trimmed with single spaces, and a palette color; DomainError `INVALID_INPUT` otherwise. */
export function cleanStageInput(input: PipelineStageInput): { readonly name: string; readonly color: TagColor } {
  const name = input.name.trim().replace(/\s+/g, ' ');
  if (!name || name.length > STAGE_NAME_MAX) {
    throw new DomainError('INVALID_INPUT', `A stage name must have 1 to ${STAGE_NAME_MAX} characters.`);
  }
  if (!isTagColor(input.color)) {
    throw new DomainError('INVALID_INPUT', `Unknown stage color "${input.color}".`);
  }
  return { name, color: input.color };
}

/** Why a deal was lost: a fixed list, so the metrics can group them; the note says the rest. */
export const LOSS_REASONS = ['PRICE', 'COMPETITOR', 'NO_RESPONSE', 'NOT_NOW', 'OTHER'] as const;
export type LossReason = (typeof LOSS_REASONS)[number];
export const LOSS_NOTE_MAX = 500;

export interface Loss {
  readonly reason: LossReason;
  /** Null when there is nothing to add. */
  readonly note: string | null;
}

/**
 * The loss that goes with a move to a stage of `kind`: required (DomainError `LOSS_REASON_REQUIRED`)
 * when it is the LOST stage, refused (`INVALID_INPUT`) for any other stage, where it is null.
 */
export function cleanLoss(
  kind: PipelineStageKind | null,
  reason: LossReason | null | undefined,
  note: string | null | undefined,
): Loss | null {
  const text = note?.trim() ? note.trim() : null;
  if (kind !== 'LOST') {
    if (reason || text) throw new DomainError('INVALID_INPUT', 'A loss reason only goes with the lost stage.');
    return null;
  }
  if (!reason) throw new DomainError('LOSS_REASON_REQUIRED', 'Moving a deal to the lost stage needs a reason.');
  if (text && text.length > LOSS_NOTE_MAX) {
    throw new DomainError('INVALID_INPUT', `A loss note has at most ${LOSS_NOTE_MAX} characters.`);
  }
  return { reason, note: text };
}

/** Adds decimal-string amounts exactly, in cents ("10.50" + "0.75" = "11.25"); never through floats. */
export function sumMoney(amounts: readonly string[]): string {
  const cents = amounts.reduce((total, amount) => {
    const [units = '0', fraction = ''] = amount.split('.');
    return total + BigInt(units) * 100n + BigInt(fraction.padEnd(2, '0').slice(0, 2));
  }, 0n);
  const units = cents / 100n;
  const rest = (cents % 100n).toString().padStart(2, '0');
  return `${units}.${rest}`;
}

/** Up to 12 digits and 2 decimals, not negative (Decimal(14, 2) in the database). */
const DEAL_VALUE = /^\d{1,12}(\.\d{1,2})?$/;

/** The deal value as a decimal string with two decimals ("1200" → "1200.00"); null clears it. */
export function cleanDealValue(value: string | null): string | null {
  if (value === null) return null;
  const trimmed = value.trim();
  if (!DEAL_VALUE.test(trimmed)) {
    throw new DomainError('INVALID_INPUT', 'A deal value is a positive amount with up to 2 decimals.');
  }
  const [units = '0', cents = ''] = trimmed.split('.');
  return `${units.replace(/^0+(?=\d)/, '')}.${cents.padEnd(2, '0')}`;
}
