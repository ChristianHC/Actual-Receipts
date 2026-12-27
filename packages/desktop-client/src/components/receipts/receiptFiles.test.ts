import { getDetailsFromFileName, isComplete, parseTotal } from './receiptFiles';

describe('getDetailsFromFileName', () => {
  it.each([
    ['2026-12-24 Zalando 494,00.pdf', 'Zalando', '2026-12-24', '494,00'],
    [
      '2026-12-24_Joe_and_Co_-1.099,95.PDF',
      'Joe and Co',
      '2026-12-24',
      '-1.099,95',
    ],
    ['Zalando order 10203040506.pdf', 'Zalando order 10203040506', '', ''],
    ['IMG_1234.jpg', 'IMG 1234', '', ''],
  ])('reads %s', (fileName, store, date, total) => {
    expect(getDetailsFromFileName(fileName)).toEqual({ store, date, total });
  });
});

describe('parseTotal', () => {
  it('reads both ways of writing decimals', () => {
    expect(parseTotal('1.099,95')).toBe(109995);
    expect(parseTotal('1,099.95')).toBe(109995);
    expect(parseTotal('-494')).toBe(-49400);
    expect(parseTotal('kr')).toBeNull();
  });
});

describe('isComplete', () => {
  it('needs a store, a date and an amount', () => {
    const details = { store: 'Netto', date: '2026-12-24', total: '10' };
    expect(isComplete(details)).toBe(true);
    expect(isComplete({ ...details, store: ' ' })).toBe(false);
    expect(isComplete({ ...details, date: '' })).toBe(false);
    expect(isComplete({ ...details, total: '' })).toBe(false);
  });
});
