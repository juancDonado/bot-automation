import type { ConversationTag } from '../../../domain';
import { parseTagAnswer } from './parse-tag-answer';

const CREDITO: ConversationTag = { id: 't_credito', name: 'Crédito', color: 'blue', aiDescription: 'Cuotas' };
const VIP: ConversationTag = { id: 't_vip', name: 'Cliente VIP', color: 'purple', aiDescription: 'Compra seguido' };
const TAGS = [CREDITO, VIP];

describe('parseTagAnswer', () => {
  it('maps the names in the JSON answer to the tag ids', () => {
    expect(parseTagAnswer('{"tags":["Crédito","Cliente VIP"]}', TAGS)).toEqual(['t_credito', 't_vip']);
  });

  it('reads JSON wrapped in a code fence', () => {
    expect(parseTagAnswer('```json\n{"tags": ["Crédito"]}\n```', TAGS)).toEqual(['t_credito']);
  });

  it('reads JSON with text around it', () => {
    expect(parseTagAnswer('Claro: {"tags": ["Crédito"]} listo.', TAGS)).toEqual(['t_credito']);
  });

  it('matches names regardless of case and surrounding spaces', () => {
    expect(parseTagAnswer('{"tags":[" crédito ","CLIENTE   VIP"]}', TAGS)).toEqual(['t_credito', 't_vip']);
  });

  it('ignores names that are not tags of the company and repeated ones', () => {
    expect(parseTagAnswer('{"tags":["Inventada","Crédito","crédito"]}', TAGS)).toEqual(['t_credito']);
  });

  it.each([
    ['text that is not JSON', 'no sé'],
    ['broken JSON', '{"tags": ["Crédito"'],
    ['tags that are not a list', '{"tags":"Crédito"}'],
    ['a list with something other than names', '{"tags":[1, null]}'],
    ['an empty answer', ''],
  ])('answers no tags for %s', (_label, answer) => {
    expect(parseTagAnswer(answer, TAGS)).toEqual([]);
  });
});
