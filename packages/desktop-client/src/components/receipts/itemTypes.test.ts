import { getItemType, getProductKey, guessItemType } from './itemTypes';

describe('guessItemType', () => {
  it.each([
    ['LURPAK SMØR 200G', 'Føtex', 'dairy-eggs'],
    ['PRINGLES PAPRIKA', 'Netto', 'sweets-snacks'],
    ['TUBORG SQUASH', 'Netto', 'drinks'],
    ['ØKO SQUASH', 'Netto', 'fruit-vegetables'],
    ['GRØN TUBORG', 'Netto', 'alcohol'],
    ['PROTINO RABARBER/VAN', 'Føtex', 'dairy-eggs'],
    ['WHISKAS KYLLING', 'Netto', 'pets'],
    ['STRYHNS FRANSK POSTE', 'Netto', 'meat-fish'],
    ['PANT A, 1 STK', 'Netto', 'bags-deposits'],
    ['Rabat', 'BAUHAUS', 'discounts'],
    // The store decides when the name says nothing, or something else
    ['ÆDELTRÆSOLIE TEAK 1L', 'jem & fix', 'home-garden'],
    ['VASKEMIDDEL 1,5L UNIVERSAL', 'jem & fix', 'household'],
    ['Hurtig', 'Uno-X', 'transport'],
    ['MEDITERRANEAN', 'Netto', 'other'],
  ])('%s from %s is %s', (name, store, type) => {
    expect(guessItemType(name, [store])).toBe(type);
  });
});

describe('getItemType', () => {
  const item = { name: 'MØRK  Plade', stores: ['Netto'] };

  it('prefers the type chosen by hand, whatever the case', () => {
    expect(getItemType(item, { 'mørk plade': 'sweets-snacks' })).toBe(
      'sweets-snacks',
    );
  });

  it('ignores types it does not know', () => {
    expect(getItemType(item, { 'mørk plade': 'from-the-future' })).toBe(
      'other',
    );
  });
});

describe('getProductKey', () => {
  it.each([
    [['DK AGURK', 'ØKO AGURK', 'UDL. AGURK']],
    [['BANANER,LØSE', 'ØKO BANANER, LØSE', 'ØKO BANAN 4STK']],
    [['LURPAK SMØR', 'LURPAK SMØR 200G']],
    [['COCA-COLA ZERO 1,5 L', 'COCA COLA ZERO', 'Coca Cola Zero 24x0,33l']],
  ])('is the same for %j', names => {
    expect(new Set(names.map(getProductKey)).size).toBe(1);
  });

  it('keeps different products apart', () => {
    expect(getProductKey('ØKO MÆLK')).not.toBe(getProductKey('ØKO SMØR'));
    expect(getProductKey('1 STK')).toBe('1 stk');
  });
});
