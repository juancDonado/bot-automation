import { DomainError } from '../errors/domain.error';
import { cleanDealValue, cleanStageInput, DEFAULT_STAGES, type PipelineStage, sortStages } from './pipeline-stage';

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
