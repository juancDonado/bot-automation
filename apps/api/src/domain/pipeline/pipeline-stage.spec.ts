import { DomainError } from '../errors/domain.error';
import {
  cleanDealValue,
  cleanLoss,
  cleanStageInput,
  DEFAULT_STAGES,
  type PipelineStage,
  sortStages,
  sumMoney,
} from './pipeline-stage';

/** The `code` of the DomainError `run` throws (undefined when it does not throw one). */
function codeOf(run: () => unknown): string | undefined {
  try {
    run();
  } catch (error) {
    return error instanceof DomainError ? error.code : undefined;
  }
  return undefined;
}

function stage(id: string, kind: PipelineStage['kind'], position: number): PipelineStage {
  return { id, name: id, preset: null, color: 'gray', kind, position };
}

describe('pipeline stages', () => {
  it('orders the open stages by position, then won, then lost', () => {
    const sorted = sortStages([
      stage('lost', 'LOST', 0),
      stage('b', 'OPEN', 2),
      stage('won', 'WON', 0),
      stage('a', 'OPEN', 1),
    ]);

    expect(sorted.map((s) => s.id)).toEqual(['a', 'b', 'won', 'lost']);
  });

  it('starts every company with three open stages, one won and one lost', () => {
    expect(DEFAULT_STAGES.map((s) => s.kind)).toEqual(['OPEN', 'OPEN', 'OPEN', 'WON', 'LOST']);
  });

  it('cleans a stage name and rejects an empty, long or off-palette one', () => {
    expect(cleanStageInput({ name: '  Cotización   enviada ', color: 'blue' })).toEqual({
      name: 'Cotización enviada',
      color: 'blue',
    });
    expect(() => cleanStageInput({ name: '   ', color: 'blue' })).toThrow(DomainError);
    expect(() => cleanStageInput({ name: 'x'.repeat(31), color: 'blue' })).toThrow(DomainError);
    expect(() => cleanStageInput({ name: 'Nueva', color: 'chartreuse' })).toThrow(DomainError);
  });

  it('asks a reason to move a deal to the lost stage, with an optional trimmed note', () => {
    expect(cleanLoss('LOST', 'PRICE', '  Muy caro  ')).toEqual({ reason: 'PRICE', note: 'Muy caro' });
    expect(cleanLoss('LOST', 'NOT_NOW', '   ')).toEqual({ reason: 'NOT_NOW', note: null });
    expect(codeOf(() => cleanLoss('LOST', undefined, 'sin motivo'))).toBe('LOSS_REASON_REQUIRED');
    expect(codeOf(() => cleanLoss('LOST', 'OTHER', 'x'.repeat(501)))).toBe('INVALID_INPUT');
  });

  it('takes no loss for any other stage', () => {
    expect(cleanLoss('OPEN', undefined, undefined)).toBeNull();
    expect(cleanLoss(null, null, null)).toBeNull();
    expect(codeOf(() => cleanLoss('WON', 'PRICE', null))).toBe('INVALID_INPUT');
  });

  it('adds money exactly, in cents', () => {
    expect(sumMoney(['10.50', '0.75', '1200000.00'])).toBe('1200011.25');
    expect(sumMoney(['0.10', '0.20'])).toBe('0.30');
    expect(sumMoney([])).toBe('0.00');
  });

  it('normalizes a deal value to two decimals', () => {
    expect(cleanDealValue('1200')).toBe('1200.00');
    expect(cleanDealValue(' 0049.5 ')).toBe('49.50');
    expect(cleanDealValue('0')).toBe('0.00');
    expect(cleanDealValue(null)).toBeNull();
  });

  it('rejects a negative, too precise or too large deal value', () => {
    for (const value of ['-1', '1.234', '1,5', 'abc', '', '1234567890123']) {
      expect(() => cleanDealValue(value)).toThrow(DomainError);
    }
  });
});
