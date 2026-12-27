import { getNormalisedString } from '@actual-app/core/shared/normalisation';

export const ITEM_TYPES = [
  'fruit-vegetables',
  'dairy-eggs',
  'meat-fish',
  'bread-bakery',
  'pantry',
  'ready-meals',
  'sweets-snacks',
  'drinks',
  'alcohol',
  'baby',
  'personal-care',
  'household',
  'pets',
  'home-garden',
  'clothing-toys',
  'transport',
  'bags-deposits',
  'discounts',
  'other',
] as const;

export type ItemType = (typeof ITEM_TYPES)[number];

// Receipts have no types, only names that are often cut short ("STRYHNS FRANSK
// POSTE"). The first rule that fits wins, so the order matters: chocolate milk
// is a sweet, and cat food with chicken is not meat. Names are compared in
// plain letters: æ is written ae, ø o and å a.

const DEPOSITS_AND_DISCOUNTS: Array<[ItemType, RegExp]> = [
  [
    'bags-deposits',
    /\bpant\b|pantflaske|dasepant|flaskepant|baerepose|\bpose\b(?! ?m\/?snor)|\bmulepose/,
  ],
  ['discounts', /\brabat|discount|\bkupon|\bvoucher|\btilgode/],
];

const TYPE_BY_NAME: Array<[ItemType, RegExp]> = [
  [
    'baby',
    /\bnan\b|\bble\b|bleer\b|\bfri str\b|organix|huggies|libero|va(a|e)?de?servietter|\bbaby|semper|\bella.?s\b|modermaelk|\bsut(ter)?\b/,
  ],
  [
    'pets',
    /kattegrus|kattemad|hundemad|hundefoder|pedigree|whiskas|perfect fit|dentastix|purina|fuglefro|\bsheba|raakraft|\bbf (3|calcium)|tyggerulle|\bkat\b|\bhund\b/,
  ],
  ['transport', /\bblyfri|\bdiesel|\bbenzin|\be10\b|bilvask|sprinklerv/],
  [
    'household',
    /vaskemiddel|skyllemiddel|toiletpap|papir toilet|kokkenrul|affalds|opvask|maskinopv|neophos|bagepapir|laundry|rengor|rodalon|\bajax|\bfilm\b|poser \d|skrald|eddikesyre|serviet|frysepose|\blys\b|stearinlys|batteri|neutral flyd|plastservice|candle|(duft|blok|olie|fyrfads)lys|duftolie|\blambi|\blotus|biotex|\btoilet|maskinrens|\bcr2032|\baaa?\b|sugeror/,
  ],
  [
    'personal-care',
    /shampoo|balsam|\btand|colgate|\bjordan\b|body ?wash|\bdeo|handcreme|\bcreme (dag|nat)|panodil|\bipren|garnier|nivea|\bbarber(?!a\b)|revox|nutrisse|niacinam|ansigts|\bpamol|gillette|moistur|makeup|mascara|\bplaster|vitamin|saebe(?!bob)|\bmask\b|\bsolcreme|\bbind\b|tampon/,
  ],
  [
    'sweets-snacks',
    /chok|marabou|\bkinder\b|slik\b|\boreo|snickers|\btwix|toffifee|dumle|lakrids|peanut|chips|flaeske?svaer|\bkims\b|pringles|\blay.?s\b|\btaffel|haribo|marcipan|brownie|vingummi|wine gums|\blindt|ritter|m&m|\bskum|\bkiks|popcorn|tyrkisk|proteinbar|\bbar\b|kage\b|tiramisu|\bis\b|\bisvaf|\bmars\b|bounty|\bpick up\b|cookie|choc|shortbread|ferrero|smarties|katjes|vampyrer|trofler|bugles|\btuc\b|cantuccini|stimorol|\bv6\b|nutella|caramel|\bkettle|biscuit|cherryblom|crackers|barebells|\bknas\b|\bkex\b|\btoms\b|cashew salt/,
  ],
  [
    'dairy-eggs',
    /smorbar|\bsmor\b|lurpak|protein ?dri|bold protein|\bkaergarden|minimaelk|letmaelk|sodmaelk|skummetmaelk/,
  ],
  [
    'drinks',
    /\bcola\b|monster|red bull|energy|fever.?tr|tonic|pepsi|\bfanta|\bsprite|faxe kondi|juice|saft\b|smooth|\bvand\b|\baqua|pellegrino|kaffe|coffee|lavazza|\bte\b|aebledrik|sodavand|danskvand|harboe|crush|tuborg squash|\bstarb|kung fu|\bcocio|valsolille|matilde|indian to\b|\bt.?shot\b|zero sugar|ice tea|schweppes|ramlosa|apollin|\binnoc|\bfenti|kildevand|cappuccino|latte\b|espresso|helbonner|\bsirup|nordic well/,
  ],
  [
    'alcohol',
    /\bol\b|carlsberg|tuborg|pilsner|\bpils\b|\bipa\b|sipa\b|\bipl\b|brookl|\blager\b|weissbier|\bstella\b|san miguel|goudale|\bgin\b|vodka|\brom\b|whisk|chardon|prosecco|vin\b|\bwine\b|beefeater|singha|\bkirin|anarkist|erdinger|jacobsen|\bcava\b|champagne|cabernet|merlot|pinot|riesling|sauvignon|shiraz|aperol|\bpale\b|ginja ninja|breezyipa|gordons|tanq|\bbeer|likor|snaps|noir\b|ripass|campari|nebbiolo|rodv\b|\bsauv\b|moscat|piccini|retsina|birra|feuillien|mikkel|1664|\bbiere|crabbies|brewdog|doing zero|\bale\b|\bdamm\b|asahi|somersby|nikka|\bron\b|johnnie|don papa|odense classic|jack daniel|cognac|bourbon|bombay|grouse|spritz|seedlip|barbera/,
  ],
  [
    'ready-meals',
    /pizza|sandw|hot ?dog|\bburger|kebab|nuggets|chili con|lasagne|\bsushi|\bmenu\b|risalamande|flodekartof|indbagt|\bgrod\b|faerdigret|bbq|\bsuppe|samosa|tikka|bolognese|schnitzel|chiliconc|forarsrul/,
  ],
  [
    'dairy-eggs',
    /maelk|skyr|yog(h|o|u)|yougurt|yopro|activia|actimel|cultura|cheasy|danonino|\bost\b|ost\b|mozz|cheddar|grana pad|parmesan|parmigi|\bfeta|comte|\bbrie\b|klovborg|flode|fraiche|\baeg\b|skrabeaeg|protein|protino|\barla|\ba38|rondele|karolines|kvark|kulturdrik|oatly|havredrik|danbo|havarti|frilandsaeg|\bskrabe \d|ricotta|pecorino|port salut|\bathena|\balpro|burrata|spidsbrie|\bparm\b|castello|piskefl/,
  ],
  [
    'meat-fish',
    /kylling|\bkyll\b|\bokse|hakket (okse|svin|gris|kalv)|bacon|skinke|hamburgerryg|pepperoni|salami|polse(?!horn)|\bkyl\b|kyl\.|pulled pork|panch?etta|saltimbocca|\bkam\b|shashlik|lammet|medister|poste|\bleverp|stryhn|spegepol|mortadella|\blaks|\btun\b|rejer|\bfisk|\bsild|torsk|karbonad|steak|\bkod(?!ak)|kalkun|\bgris|svine|frikadel|\bflaesk|chorizo|makrel|\bbof(?!tom)|and?ebryst|kalve/,
  ],
  [
    'bread-bakery',
    /brod|\bbolle|toast|bagel|croissant|brioche|muffins|horn\b|snegl|tortilla|baguette|\bpagen|surdej|birkes|\bbasse|wienerbr|\bpita|rugb|signaturbr|\bkohberg|olandshvede|focaccia/,
  ],
  [
    'pantry',
    /pasta|spaghet|\bris\b|\bmel\b|hvedemel|sukker|olivenol|rapsol|olivenolie|\bmutti|hakkede tom|ketchup|sennep|\bmayo|dressing|pesto|hummus|oliven|kidney|linser|kikaert|bonner|\btofu|krydderi|\bsalt\b|bouillon|\bgaer\b|havregryn|musli|granola|cornflak|honning|marmelade|kerner|mandler|nodder|cashew|karry|sauce|\bsovs|nudler|eddike|vegesnit|falafel|halsans|gojibaer|rosiner|bagepulver|hellmann|\btaco|\bdaal|gnocchi|tortelloni|cornichon|passata|\bjozo|jalape|tipo 00|ratatouille|\bdip\b|vanilles|\bmajs\b/,
  ],
  [
    'fruit-vegetables',
    /agurk|banan|tomat|avocado|broccoli|aeble|\baebl|pink lady|gulerod|\bkartof|squash|salat|citron|\blime|melon|druer|baer\b|\bpeber|rodpeber|log\b|kal\b|spinat|champignon|svampe|aubergin|persille|\bdild|basilikum|ingefaer|paere|appelsin|clementin|mango|ananas|aerter|radise|porre|selleri|rodbede|gront|\bwok|coleslaw|asparges|\bnektarin|fersken|\bfrugt|purlog|koriander|rucola|orangerod|grapefru|champig|\bslaw|marzano/,
  ],
  [
    'clothing-toys',
    /\blego|slips|jumpsuit|hjemmesko|cykelhjelm|badekabe|bamse|\bplys|paw patrol|tiles/,
  ],
  [
    'home-garden',
    /stovsuger|mikroovn|airfryer|deskjet|\bpande\b|\bvase\b|udendorslys|skrue|\bmaling|spartel|\bled\b|kabel|\bhylde|silikone|\blim\b|\btape\b|blomst|\bplante|stikkont|lampe|\bvaerktoj|krukke|buket|\bgod?ning/,
  ],
];

// The few groceries that these stores do sell
const DIY_STORE_HOUSEHOLD =
  /vaskemiddel|skyllemiddel|affaldspos|neophos|opvask|toiletpap/;
const DIY_STORES =
  /bauhaus|jem ?& ?fix|biltema|harald nyborg|silvan|stark|xl.?byg|plantorama|elgiganten|\bpower\b|ikea|thansen/;

const TYPE_BY_STORE: Array<[ItemType, RegExp]> = [
  ['bread-bakery', /lagkagehus|bageri|ole & steen|emmerys/],
  ['personal-care', /matas|apotek|normal\b/],
  ['clothing-toys', /^br\b|legekaed|h&m|zara|sport|\btoj/],
  [
    'transport',
    /uno-?x|\boil!|circle k|\bq8\b|shell|ingo|taxi|parkering|\bdsb\b/,
  ],
  ['pets', /petworld|maxi ?zoo|dyre/],
  ['ready-meals', /restaurant|cafe|starbucks|mcdonald|burger king|sushi/],
];

function toPlainLetters(value: string) {
  return getNormalisedString(value).replace(/æ/g, 'ae');
}

function findType(rules: Array<[ItemType, RegExp]>, value: string) {
  return rules.find(([, pattern]) => pattern.test(value))?.[0];
}

/** Items are the same when their names are, apart from case and spaces */
export function getItemKey(name: string) {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}

// Says something about the pack or the origin, but not about what it is
const VARIANT_WORDS =
  /\b(oko|ogo|dk|udl|los|lose|vores|princip|salling|gestus|gb|levevis|velsmag|s|m|l|stk|pak|ps|pk|rl|bk|x)\b/g;
const SIZES =
  /\b\d+([.,]\d+)?( ?x ?\d+([.,]\d+)?)?[ ,]*(kg|g|gr|ml|cl|l|stk|pak|pk|rl|cm|mm)?\b/g;

/**
 * The same for "DK AGURK", "ØKO AGURK" and "UDL. AGURK 1 STK", which are the
 * same product when it comes to how often it is needed.
 */
export function getProductKey(name: string) {
  const words = toPlainLetters(name)
    .replace(SIZES, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(VARIANT_WORDS, ' ')
    .split(' ')
    .filter(Boolean)
    // Singular and plural
    .map(word => (word.length > 5 ? word.replace(/er$/, '') : word));
  return words.join(' ') || getItemKey(name);
}

export function isItemType(value: string | undefined): value is ItemType {
  return ITEM_TYPES.some(type => type === value);
}

export function guessItemType(name: string, stores: string[]): ItemType {
  const plainName = toPlainLetters(name);
  const plainStores = stores.map(toPlainLetters);

  return (
    findType(DEPOSITS_AND_DISCOUNTS, plainName) ??
    (DIY_STORE_HOUSEHOLD.test(plainName) ? 'household' : undefined) ??
    // Wood oil and wall plugs would otherwise end up among the groceries
    (stores.length > 0 && plainStores.every(store => DIY_STORES.test(store))
      ? 'home-garden'
      : undefined) ??
    findType(TYPE_BY_NAME, plainName) ??
    plainStores.map(store => findType(TYPE_BY_STORE, store)).find(Boolean) ??
    'other'
  );
}

export function getItemType(
  item: { name: string; stores: string[] },
  chosenTypes: Record<string, string>,
): ItemType {
  const chosen = chosenTypes[getItemKey(item.name)];
  // A newer version may have saved a type that this one doesn't know
  return isItemType(chosen) ? chosen : guessItemType(item.name, item.stores);
}
