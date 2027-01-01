// Words that describe a product, read from its name. They are only ever about the product, never about the person:
// "for curly hair" says what a cream is made for, not who saved it. Used by the page and by Cura's server.
// Every label comes from the fixed lists below, so nothing somebody typed can end up in a total.

export const asWord = value => String(value ?? '').normalize('NFKD').replace(/\p{M}/gu, '').replace(/[’'®™©]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');
const plain = value => String(value ?? '').normalize('NFKD').replace(/\p{M}/gu, '').replace(/[’']/g, '').replace(/[®™©]/g, ' ').toLowerCase().replace(/&[a-z]+;/g, ' ').replace(/[\s_/|,()–—-]+/g, ' ').trim();

// A product like this says something private about whoever wants it, so it is left out of every group total.
const PRIVATE = new RegExp('\\b(?:' + [
  // Health and treatment
  'acne', 'eczema', 'psoriasis', 'rosacea', 'dermatitis', 'vitiligo', 'alopecia', 'hair loss', 'hair thinning', 'thinning hair', 'hair regrowth', 'minoxidil', 'rogaine', 'finasteride', 'tretinoin', 'hydrocortisone', 'antifungal', 'fungal', 'fungus', 'anti dandruff', 'dandruff', 'lice', 'wart', 'warts', 'cold sore', 'herpes', 'hiv', 'std', 'sti', 'diabetic', 'diabetes', 'arthritis', 'cancer', 'chemo', 'chemotherapy', 'mastectomy', 'post surgery', 'ostomy', 'incontinence', 'bladder', 'hemorrhoids?', 'laxatives?', 'migraine', 'insomnia', 'melatonin', 'antidepressants?', 'anxiety', 'depression', 'adhd', 'autism', 'glucose', 'insulin', 'cpap', 'hearing aids?', 'wheelchairs?', 'walker for seniors', 'prescription', 'medication', 'medicine', 'medicated', 'painkillers?', 'ibuprofen', 'acetaminophen', 'wound', 'scar treatment', 'urinary', 'uti', 'menopause', 'perimenopause',
  // Pregnancy, periods and babies
  'pregnan\\w*', 'prenatal', 'postnatal', 'postpartum', 'maternity', 'nursing (?:bra|pad|top|dress|pillow)s?', 'breast ?feeding', 'breast ?pumps?', 'nipple (?:cream|balm)', 'fertility', 'ovulation', 'contracept\\w*', 'birth control', 'morning after', 'newborns?', 'infants?', 'diapers?', 'strollers?', 'baby (?:bottles?|monitors?|food|formula|shower|wipes?|clothes|carriers?|cribs?|onesies?)', 'tampons?', 'menstrual', 'period (?:underwear|panties|pads?|cups?|pants)', 'sanitary (?:pads?|napkins?)', 'stretch mark\\w*',
  // Sex
  'condoms?', 'personal lubricants?', 'lube', 'vibrators?', 'dildos?', 'sex\\w*(?= (?:toy|doll|game|pill|aid|swing)s?)', 'sexual\\w*', 'erotic\\w*', 'bondage', 'fetish', 'kink', 'arousal', 'libido', 'erectile', 'viagra', 'aphrodisiac',
  // Gender and orientation
  'chest binders?', 'transgender', 'trans tape', 'lgbt\\w*', 'pride (?:flag|shirt|tee|pin)s?', 'lesbian', 'gay', 'bisexual',
  // Faith
  'hijabs?', 'niqabs?', 'burqas?', 'abayas?', 'bibles?', 'bible study', 'quran', 'koran', 'torah', 'rosary', 'rosaries', 'crucifix\\w*', 'cross (?:necklace|pendant|earrings|chain)s?', 'star of david', 'menorahs?', 'mezuzahs?', 'kippahs?', 'yarmulkes?', 'tallit', 'prayer (?:mat|rug|beads|book|shawl)s?', 'communion', 'baptism\\w*', 'christening', 'bar mitzvah', 'bat mitzvah', 'ramadan', 'eid', 'church', 'christian(?! (?:dior|louboutin|siriano|lacroix))', 'catholic', 'muslim', 'islamic', 'jewish', 'hindu', 'sikh', 'buddhist',
  // Politics
  'maga', 'democrats?', 'republicans?', 'pro life', 'pro choice', 'political', 'election', 'campaign (?:shirt|hat|button)s?',
  // Weight, drugs and weapons
  'weight loss', 'weight management', 'slimming', 'appetite', 'fat burn\\w*', 'diet pills?', 'detox tea', 'plus size', 'cbd', 'thc', 'cannabis', 'marijuana', 'bongs?', 'vapes?', 'vaping', 'nicotine', 'cigarettes?', 'tobacco pipes?', 'rehab', 'sobriety', 'guns?', 'rifles?', 'ammo', 'ammunition', 'firearms?', 'holsters?',
].join('|') + ')\\b');
export const isPrivate = (title, brand = '') => PRIVATE.test(plain(title)) || PRIVATE.test(plain(brand));

const KINDS = [['haircare', /shampoo|conditioner|hair|scalp|curl/], ['fragrance', /perfume|parfum|fragrance|cologne|eau de|body mist/], ['makeup', /lipstick|lip ?(?:gloss|oil|liner|balm|stain)|mascara|foundation|concealer|blush|bronzer|highlighter|eyeshadow|eyeliner|brow|palette|primer|setting (?:spray|powder)|makeup/],
  ['nails', /nail|manicure/], ['skincare', /serum|moisturi[sz]er|cleanser|toner|sunscreen|spf|retinol|face (?:cream|mask|wash|oil)|eye cream|exfoliant|skin/], ['body', /body (?:wash|lotion|cream|scrub|butter|oil)|deodorant|soap|bath|hand cream/],
  ['bags', /\b(?:bag|tote|purse|backpack|clutch|wallet|handbag)s?\b/], ['shoes', /\b(?:shoe|sneaker|boot|heel|sandal|loafer|slipper|trainer)s?\b/], ['jewellery', /necklace|earring|bracelet|\brings?\b|jewel|watch/],
  ['clothing', /dress|shirt|\btops?\b|jeans|trouser|\bpants?\b|legging|skirt|sweater|hoodie|jacket|coat|blazer|\bbra\b|swim|short|cardigan|\btee\b/], ['home', /candle|pillow|blanket|lamp|rug|vase|mug|kitchen|bedding|towel|chair|table|decor/], ['tech', /phone|laptop|headphone|charger|camera|speaker|tablet|keyboard/]];

// The most exact word first: a leave-in conditioner is not counted as a conditioner.
const TYPES = [
  ['setting-spray', /\b(?:setting|fixing) (?:spray|mist)/], ['setting-powder', /\b(?:setting|loose|pressed|finishing) powder/], ['makeup-remover', /makeup remov|micellar|cleansing (?:balm|oil|water)/],
  ['leave-in-conditioner', /leave in/], ['edge-control', /\bedges?\b.*(?:control|gel|hold|tamer)|edge control/], ['hair-dryer', /hair ?dryer|blow ?dryer|hairdryer|supersonic/], ['hair-styler', /airwrap|flexstyle|multi styler|hot (?:brush|comb|tool)|straighten(?:er|ing (?:iron|brush))|flat iron|curling (?:iron|wand|tong)|curl(?:er|ers)\b/], ['diffuser-attachment', /hair diffuser|diffuser attachment/],
  ['dry-shampoo', /dry shampoo/], ['shampoo', /shampoo/], ['hair-mask', /hair (?:mask|masque|treatment)|deep condition|bond (?:build|repair|maintenance|perfect)|bond building|repair mask|(?:mask|masque|treatment).*\bhair\b/], ['conditioner', /conditioner|co ?wash/], ['heat-protectant', /heat protect|thermal (?:spray|protect)/], ['curl-cream', /curl\w* (?:\w+ ){0,2}(?:cream|creme|custard|butter|milk|smoothie)|twist\w* (?:cream|butter)|(?:cream|creme).*\bcurls?\b/],
  ['styling-gel', /(?:hair|styling|curl\w*|curling|defining|hold) (?:\w+ )?(?:gel|jelly)|\bgel\b.*\b(?:hair|curls?)\b/], ['hair-mousse', /(?:hair|styling|curl\w*) (?:\w+ )?(?:mousse|foam)|\bmousse\b.*\b(?:hair|curls?)\b/], ['hair-oil', /hair (?:\w+ )?oil|oil.*\bhair\b|scalp oil/], ['hair-spray', /hair ?spray|texturi[sz]ing spray/], ['hair-serum', /hair (?:\w+ )?serum|scalp (?:serum|treatment|scrub)/], ['hair-colour', /hair (?:colou?r|dye|gloss|toner)|toning/], ['hair-brush', /hair ?brush|detangl\w* (?:brush|comb)|paddle brush|bristle|wide tooth|\bcomb\b/], ['hair-extensions', /\b(?:wigs?|weave|hair extensions?|clip ins?|braiding hair|crochet hair|bundles)\b/], ['hair-accessory', /hair (?:clip|claw|tie|band|pin|bow)s?|scrunchies?|claw clip|headband|bonnet|satin scarf|durag/],
  ['lip-gloss', /lip ?(?:gloss|lacquer|luminizer|glaze)|gloss bomb/], ['lip-oil', /lip (?:\w+ )?oil/], ['lip-liner', /lip ?(?:liner|pencil)/], ['lip-balm', /lip (?:\w+ )?(?:balm|butter|treatment|mask)/], ['lipstick', /lip ?stick|lip (?:stain|tint|colou?r|cream)|liquid lip|matte revolution/],
  ['tubing-mascara', /tubing mascara/], ['mascara', /mascara/], ['false-lashes', /(?:false|strip|fake|cluster) (?:eye ?)?lash|lash (?:cluster|extension)/], ['lash-serum', /lash (?:serum|growth)/], ['brow', /\bbrows?\b|eyebrow/], ['eyeliner', /eye ?liner|eye pencil|kohl/], ['eyeshadow', /eye ?shadow|shadow (?:palette|stick)|eye palette/],
  ['skin-tint', /skin tint|tinted moistur|bb cream|cc cream/], ['foundation', /foundation/], ['concealer', /concealer/], ['blush', /\bblush\b/], ['bronzer', /bronzer|bronzing|contour/], ['highlighter', /highlighter|illuminator|luminizer/], ['primer', /primer/], ['makeup-brush', /makeup (?:brush|sponge)|beauty ?blender|(?:powder|foundation|blush) brush/],
  ['sunscreen', /sunscreen|sun (?:cream|screen|stick|serum|milk|fluid)|\bspf\b|relief sun/], ['eye-cream', /eye (?:cream|gel|serum|patch|mask)/], ['exfoliant', /exfoliant|exfoliat|peel(?:ing)?\b|\b(?:aha|bha|pha)\b/], ['face-mask', /(?:sheet|face|facial|sleeping|clay|overnight) (?:\w+ )?mask/], ['cleanser', /cleanser|face wash|facial wash|cleansing/], ['toner', /\btoner\b|essence/], ['serum', /\bserum\b|ampoule|niacinamide|hyaluronic acid|retinol/],
  ['body-mist', /body (?:\w+ )?(?:mist|spray)|fragrance mist|hair and body mist/], ['solid-perfume', /solid (?:perfume|fragrance)/], ['perfume', /perfume|\bparfum\b|eau de|cologne|\bedp\b|\bedt\b|fragrance oil/],
  ['body-wash', /body wash|shower (?:gel|oil|cream)|bar soap|hand ?(?:wash|soap)/], ['body-scrub', /(?:body|sugar|salt) scrub/], ['body-oil', /body (?:\w+ )?oil/], ['hand-cream', /hand (?:cream|lotion|balm)/], ['body-cream', /body (?:\w+ )?(?:cream|lotion|butter|milk)|\blotion\b|shea butter/], ['deodorant', /deodorant|antiperspirant/], ['self-tan', /self tan|tanning/],
  ['moisturizer', /moisturi[sz]|face (?:cream|lotion|oil)|(?:day|night|gel|water) cream|hydrating cream/], ['nail-polish', /nail (?:polish|lacquer|varnish|colou?r)/], ['press-on-nails', /press ons?|false nails/], ['nail-care', /\bnails?\b|cuticle/],
  ['gua-sha-and-tools', /gua sha|face roller|microcurrent|led mask|derma ?roller/], ['gift-set', /gift set|\b(?:starter|discovery|travel) (?:kit|set)\b/],
  // Outside beauty a word or two is enough
  ['dress', /\bdress(?:es)?\b|gown/], ['jeans', /\bjeans\b|denim pant/], ['leggings', /legging|yoga pant|align/], ['trousers', /trouser|\bpants?\b/], ['skirt', /\bskirt/], ['coat-or-jacket', /jacket|\bcoat\b|blazer|parka/], ['knitwear', /sweater|cardigan|knit/], ['hoodie', /hoodie|sweatshirt/], ['top', /\btops?\b|t ?shirt|\btee\b|blouse|\bshirt|bodysuit|camisole/], ['swimwear', /swim|bikini/], ['sneakers', /sneaker|running shoe|trainers/], ['boots', /\bboots?\b/], ['heels', /\bheels?\b|pumps\b/], ['sandals', /sandal/], ['backpack', /backpack/], ['handbag', /handbag|\b(?:tote|purse|clutch|crossbody|shoulder bag)\b/], ['necklace', /necklace/], ['earrings', /earring/], ['bracelet', /bracelet/], ['ring', /\brings?\b(?! light)/], ['watch', /\bwatch\b/], ['sunglasses', /sunglasses/],
  ['candle', /candle/], ['bedding', /bedding|duvet|pillow ?case|comforter/], ['headphones', /headphone|earbud|airpod/], ['laptop', /laptop|macbook/], ['phone-case', /phone case|iphone .*case/],
];
export const typeOf = title => { const words = plain(title); return TYPES.find(([, test]) => test.test(words))?.[0] ?? ''; };
// A known type says more than a stray word: a pillow-talk lipstick is makeup, not something for the home.
const TYPE_KINDS = [['haircare', /^(?:leave-in|edge|hair-|diffuser|dry-shampoo|shampoo|conditioner|heat-|curl-|styling-)/], ['makeup', /^(?:setting|makeup|lip(?!-balm)|tubing|mascara|false|brow|eyeliner|eyeshadow|skin-tint|foundation|concealer|blush|bronzer|highlighter|primer)/], ['skincare', /^(?:sunscreen|eye-cream|exfoliant|face-mask|cleanser|toner|serum|moisturizer|gua|lip-balm|lash-serum)/], ['fragrance', /^(?:perfume|solid-perfume|body-mist)/], ['body', /^(?:body-|hand-|deodorant|self-tan)/], ['nails', /^(?:nail|press-on)/]];
export const kindOf = title => { const type = typeOf(title); return (type && TYPE_KINDS.find(([, test]) => test.test(type))?.[0]) || (KINDS.find(([, words]) => words.test(String(title ?? '').toLowerCase()))?.[0] ?? 'other'); };

const HAIR_TYPES = [['coily', /\bcoil(?:y|s)?\b|\bkinky\b|\btype 4\b|\b4[abc]\b|textured hair|\bafro\b|natural hair/], ['curly', /\bcurl(?:y|s)?\b|\btype 3\b|\b3[abc]\b|ringlet/], ['wavy', /\bwav(?:y|es)\b|\btype 2\b|\b2[abc]\b/], ['straight', /straight hair/], ['fine', /\bfine hair|\bfine to/], ['thick', /thick hair|coarse/], ['colour-treated', /colou?r (?:treated|protect|safe|care|wow)|bleached|\bblondes?\b.*hair|purple shampoo/], ['damaged', /damaged|bond (?:build|repair|maintenance)|\brepair/], ['dry', /dry hair|for dry/], ['low-porosity', /low porosity/], ['high-porosity', /high porosity/]];
const HAIR_STYLES = [['braids', /\bbraid/], ['twists', /\btwist/], ['locs', /\blocs?\b|dreadlock/], ['wash-and-go', /wash (?:and|n) go/], ['blowout', /blow ?out/], ['slick-back', /slick|edge control/]];
const FORMATS = [['cream', /\bcre(?:am|me)\b/], ['gel', /\bgel\b|\bjelly\b/], ['oil', /\boil\b/], ['serum', /\bserum\b/], ['foam', /\bfoam(?:ing)?\b|\bmousse\b/], ['spray', /\bspray\b|\bmist\b/], ['powder', /\bpowder\b/], ['stick', /\bstick\b/], ['butter', /\bbutter\b/], ['balm', /\bbalm\b/], ['lotion', /\blotion\b|\bmilk\b/], ['liquid', /\bliquid\b/], ['bar', /\bbar\b/], ['mask', /\bmas(?:k|que)\b/]];
const SCENTS = ['vanilla', 'rose', 'oud', 'musk', 'sandalwood', 'jasmine', 'amber', 'coconut', 'cherry', 'lavender', 'pistachio', 'caramel', 'coffee', 'bergamot', 'citrus', 'lemon', 'orange', 'grapefruit', 'peach', 'pear', 'apple', 'fig', 'mango', 'strawberry', 'berry', 'almond', 'honey', 'marshmallow', 'chocolate', 'tobacco', 'leather', 'cedar', 'patchouli', 'vetiver', 'neroli', 'tuberose', 'gardenia', 'peony', 'lily', 'iris', 'violet', 'mint', 'eucalyptus', 'tea', 'rum', 'santal', 'tonka'].map(name => [name, new RegExp(`\\b${name}s?\\b`)]);
const INGREDIENTS = [['niacinamide', /niacinamide/], ['retinol', /retinol|retinal\b/], ['vitamin-c', /vitamin c\b|ascorbic/], ['hyaluronic-acid', /hyaluronic/], ['salicylic-acid', /salicylic/], ['glycolic-acid', /glycolic/], ['lactic-acid', /lactic/], ['peptides', /peptide/], ['ceramides', /ceramide/], ['collagen', /collagen/], ['keratin', /keratin/], ['biotin', /biotin/], ['snail-mucin', /snail/], ['centella', /centella|\bcica\b/], ['shea', /\bshea\b/], ['argan', /\bargan\b/], ['rosemary', /rosemary/], ['castor-oil', /castor/], ['coconut-oil', /coconut oil/], ['jojoba', /jojoba/], ['rice', /\brice\b/], ['aloe', /\baloe\b/], ['tea-tree', /tea tree/], ['squalane', /squalane/], ['protein', /protein/], ['honey', /\bhoney\b/], ['oat', /\boats?\b|oatmeal/], ['heartleaf', /heartleaf/]];
const CLAIMS = [['silicone-free', /silicone free|no silicones?/], ['sulfate-free', /sul(?:f|ph)ate free/], ['paraben-free', /paraben free/], ['fragrance-free', /fragrance free|unscented/], ['alcohol-free', /alcohol free/], ['oil-free', /oil free/], ['vegan', /\bvegan\b/], ['cruelty-free', /cruelty free/], ['clean', /\bclean (?:beauty|formula)/], ['organic', /\borganic\b/], ['non-comedogenic', /non comedogenic/], ['waterproof', /waterproof|water resistant/], ['long-wear', /long ?(?:wear|lasting)|24 ?h(?:r|our)?/], ['hydrating', /hydrat/], ['lightweight', /light ?weight/], ['volume', /volumi[sz]|\bvolume\b/], ['travel-size', /travel size|\bmini\b/], ['refill', /refill/], ['set', /\b(?:gift )?set\b|\bkit\b|\bduo\b|\btrio\b/]];
const FINISHES = [['matte', /\bmatte\b/], ['dewy', /\bdewy\b|\bglowy?\b/], ['glossy', /\bgloss/], ['satin', /\bsatin\b/], ['shimmer', /shimmer|glitter|metallic/], ['natural', /natural finish|skin like/], ['blurring', /blurr/]];
const BEAUTY = new Set(['haircare', 'fragrance', 'makeup', 'nails', 'skincare', 'body']);
const found = (list, words, most = 3) => list.filter(([, test]) => test.test(words)).slice(0, most).map(([name]) => name);
const HAIR_TYPES_OF = /^(?:hair-|leave-in|edge-|diffuser|dry-shampoo|shampoo|conditioner|heat-protectant|curl-cream|styling-gel)/;
const MAKEUP_TYPES = /^(?:setting-|lip|mascara|tubing|brow|eye(?:liner|shadow)|skin-tint|foundation|concealer|blush|bronzer|highlighter|primer)/;

/** Everything one product adds to the group totals, as [total, word] pairs. Empty when the product is private. */
export function labelsOf(title, brand = '') {
  if (!title || isPrivate(title, brand)) return [];
  const words = plain(title), type = typeOf(title), kind = kindOf(title), entries = type ? [['type', type]] : [];
  const hair = HAIR_TYPES_OF.test(type) || (!type && kind === 'haircare');
  if (!hair && !(type && BEAUTY.has(kind))) return entries;
  const add = (name, list, most) => { for (const word of found(list, words, most)) entries.push([name, word]); };
  if (hair) { add('hair_type', HAIR_TYPES); add('hair_style', HAIR_STYLES, 2); }
  add('format', FORMATS, 2);
  if (kind === 'fragrance' || /perfume|body-|hand-cream|candle/.test(type)) add('scent', SCENTS);
  add('ingredient', INGREDIENTS);
  add('claim', CLAIMS);
  if (MAKEUP_TYPES.test(type)) add('finish', FINISHES, 2);
  return entries;
}

/** What goes together: two types in alphabetical order, so either way round is the same pair. */
export const pairOf = (one, other) => one && other && one !== other ? [one, other].sort().join('.') : '';
const TYPE_NAMES = new Set(TYPES.map(([name]) => name));
export const isType = word => TYPE_NAMES.has(word);
export const isPair = word => { const parts = String(word).split('.'); return parts.length === 2 && parts.every(isType) && pairOf(...parts) === word; };
