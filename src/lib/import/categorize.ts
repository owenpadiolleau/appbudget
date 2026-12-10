import { REFUND_CATEGORY, canReceiveSaving, type Account, type TxType } from '../finance';
import type { Direction, RawOp, Rule } from './types';
import { normalize } from './text';

/** Mots sans intérêt pour reconnaître un commerçant ou une personne. */
const NOISE = new Set([
  'CARTE', 'CB', 'PAIEMENT', 'PAR', 'PRLV', 'PRELEVEMENT', 'PRELEVMT', 'SEPA', 'VIREMENT', 'VIR', 'INST', 'INSTANTANE',
  'RECU', 'EMIS', 'WEB', 'DE', 'DU', 'DES', 'LA', 'LE', 'VERS', 'A', 'FAVEUR', 'M', 'MME', 'MLLE', 'MLE', 'MR', 'MONSIEUR', 'MADAME',
  'PENDING', 'FACTURE', 'ACHAT', 'CHEZ', 'SAS', 'SARL', 'SA', 'EURL', 'ECH', 'PERMANENT', 'ORDRE', 'TRANSFERT', 'REF',
]);

/** Clé stable d'un libellé : « Carte X9901 Carrefour City Marse 01/11 » → « CARREFOUR CITY MARSE ». */
export function merchantKey(label: string): string {
  const words = normalize(label)
    .split(' ')
    .filter((w) => w && !NOISE.has(w))
    .filter((w) => !/^X\d{4}$/.test(w) && !/XXXX/.test(w) && !/^\d{1,2}H\d{2}$/.test(w));
  // Les petits nombres (dates « 28 10 », numéros de magasin) ne disent rien du commerçant.
  const meaningful = words.filter((w) => !/^\d{1,4}$/.test(w));
  const noLongNumbers = meaningful.filter((w) => !/\d{5,}/.test(w));
  const kept = noLongNumbers.length ? noLongNumbers : meaningful;
  return kept.slice(0, 3).join(' ') || normalize(label);
}

/** Nom lisible pour l'opération : « Carrefour City Marse ». */
export function displayName(label: string): string {
  const key = merchantKey(label);
  return key
    .toLowerCase()
    .replace(/(^|\s)(\p{L})/gu, (_, s: string, c: string) => s + c.toUpperCase());
}

export const directionOf = (amount: number): Direction => (amount < 0 ? 'out' : 'in');

/** [mots-clés, catégorie] : premier trouvé gagne, l'ordre compte (Pharmacie Auchan → santé). */
const BASE_OUT_DICTIONARY: [string[], string][] = [
  [['PHARMACIE', 'PHARMA', 'MEDECIN', 'DOCTEUR', 'DR', 'DOCTOLIB', 'DENTISTE', 'DENTAIRE', 'OPTIC', 'OPTICIEN', 'OPTIQUE', 'LABORATOIRE', 'LABO', 'HOPITAL', 'CLINIQUE', 'KINE', 'OSTEO', 'MUTUELLE', 'ORTHODONTISTE'], 'sante'],
  [['MAXI ZOO', 'ANIMALIS', 'VETERINAIRE', 'VETO', 'ZOOPLUS', 'TRUFFAUT', 'JARDILAND', 'MEDOR', 'ANIMALERIE', 'WANIMO'], 'animaux'],
  [['UBER EATS', 'DELIVEROO', 'JUST EAT', 'MCDONALD', 'MCDONALDS', 'MC DONALDS', 'MCDO', 'BURGER KING', 'KFC', 'QUICK', 'DOMINOS', 'PIZZA', 'SUSHI', 'STARBUCKS', 'BRIOCHE DOREE', 'COLUMBUS', 'RESTAURANT', 'RESTO', 'BRASSERIE', 'BOULANGERIE', 'PATISSERIE', 'BISTRO', 'BISTROT', 'CAFE', 'KEBAB', 'TACOS', 'O TACOS', 'FIVE GUYS', 'LUNCH', 'SNACK', 'TRAITEUR', 'CREPERIE'], 'restaurants'],
  [['CARREFOUR', 'LECLERC', 'E LECLERC', 'AUCHAN', 'LIDL', 'ALDI', 'INTERMARCHE', 'MONOPRIX', 'FRANPRIX', 'CASINO', 'SUPER U', 'HYPER U', 'SYSTEME U', 'U EXPRESS', 'CORA', 'NETTO', 'GRAND FRAIS', 'PICARD', 'BIOCOOP', 'NATURALIA', 'SPAR', 'PROXI', 'VIVAL', 'LEADER PRICE', 'SUPERMARCHE', 'EPICERIE', 'PRIMEUR', 'BOUCHERIE', 'G20', 'COCCINELLE', 'LA VIE CLAIRE', 'MAXIMARCHE'], 'supermarche'],
  [['LOYER', 'IMMOBILIER', 'IMMOBILIERE', 'FONCIA', 'NEXITY', 'CITYA', 'ORPI', 'CENTURY 21', 'LAFORET', 'GUY HOQUET', 'SQUARE HABITAT', 'HLM', 'HABITAT', 'OPAC', 'BAILLEUR', 'PRET IMMO', 'ECHEANCE PRET'], 'loyer'],
  [['EDF', 'ENGIE', 'TOTALENERGIES ELEC', 'VEOLIA', 'SUEZ', 'EAU', 'SAUR', 'ELECTRICITE', 'GAZ', 'ENI', 'OHM ENERGIE', 'EKWATEUR', 'MINT ENERGIE', 'SYNDIC', 'TAXE HABITATION', 'TAXE FONCIERE'], 'charges'],
  [['FREE MOBILE', 'FREE TELECOM', 'FREE', 'ORANGE', 'SFR', 'BOUYGUES', 'SOSH', 'RED BY SFR', 'B YOU', 'LA POSTE MOBILE', 'PRIXTEL', 'YOUPRICE', 'CORIOLIS'], 'internet'],
  [['NETFLIX', 'SPOTIFY', 'DEEZER', 'DISNEY', 'CANAL', 'PRIME VIDEO', 'AMAZON PRIME', 'APPLE COM', 'APPLE COM BILL', 'ICLOUD', 'GOOGLE STORAGE', 'YOUTUBE', 'GOOGLE ONE', 'OPENAI', 'CHATGPT', 'ANTHROPIC', 'CLAUDE AI', 'ADOBE', 'MICROSOFT', 'PLAYSTATION', 'XBOX', 'NINTENDO', 'AUDIBLE', 'DAZN', 'MOLOTOV', 'PARAMOUNT', 'CRUNCHYROLL', 'TWITCH', 'PATREON'], 'abonnements'],
  [['DECATHLON', 'PISCINE', 'BASIC FIT', 'BASICFIT', 'FITNESS', 'KEEP COOL', 'NEONESS', 'ON AIR', 'L ORANGE BLEUE', 'GO SPORT', 'INTERSPORT', 'SPORT 2000', 'CLUB', 'STADE', 'ESCALADE', 'CLIMBING', 'BLOCK OUT', 'PADEL', 'GOLF', 'TENNIS', 'YOGA', 'CROSSFIT'], 'sport'],
  [['FDJ', 'PMU', 'BETCLIC', 'WINAMAX', 'UNIBET', 'CINEMA', 'PATHE', 'GAUMONT', 'UGC', 'MK2', 'CGR', 'TICKETMASTER', 'FNAC SPECTACLES', 'SEETICKETS', 'SHOTGUN', 'BAR', 'PUB', 'CONCERT', 'DISCOTHEQUE', 'BOWLING', 'MUSEE', 'THEATRE', 'LASER GAME', 'ESCAPE'], 'sorties'],
  [['AIRBNB', 'BOOKING', 'HOTEL', 'HOTELS', 'IBIS', 'EASYJET', 'RYANAIR', 'AIR FRANCE', 'TRANSAVIA', 'VOLOTEA', 'VUELING', 'CAMPING', 'ABRITEL', 'CLUB MED', 'EXPEDIA', 'LASTMINUTE', 'AIRPORT', 'AEROPORT'], 'vacances'],
  [['SEPHORA', 'NOCIBE', 'MARIONNAUD', 'YVES ROCHER', 'COIFFURE', 'COIFFEUR', 'BARBIER', 'BARBER', 'INSTITUT', 'ESTHETIQUE', 'LUSH', 'KIKO', 'RITUALS', 'L OCCITANE'], 'cosmetiques'],
  [['TOTALENERGIES', 'TOTAL ACCESS', 'ESSO', 'SHELL', 'AVIA', 'STATION', 'CARBURANT', 'BP', 'DYNEFF', 'AGIP', 'RELAIS'], 'carburant'],
  [['ASSURANCE', 'ASSURANCES', 'MAIF', 'MACIF', 'MATMUT', 'AXA', 'ALLIANZ', 'GMF', 'MAAF', 'PACIFICA', 'GROUPAMA', 'MMA', 'GENERALI', 'DIRECT ASSURANCE', 'LEOCARE', 'LUKO', 'ALAN'], 'assurances'],
  [['GARAGE', 'NORAUTO', 'FEU VERT', 'SPEEDY', 'MIDAS', 'POINT S', 'CONTROLE TECHNIQUE', 'CARROSSERIE', 'PNEU', 'DEPANNAGE'], 'reparations'],
  [['SNCF', 'OUIGO', 'TER', 'TGV', 'RATP', 'RTM', 'TCL', 'TAN', 'TISSEO', 'NAVIGO', 'UBER', 'BOLT', 'HEETCH', 'FREENOW', 'G7', 'TAXI', 'BLABLACAR', 'FLIXBUS', 'LIME', 'DOTT', 'TIER', 'VOI', 'PARKING', 'INDIGO', 'EFFIA', 'ONEPARK', 'ZENPARK', 'PEAGE', 'VINCI AUTOROUTES', 'SANEF', 'APRR', 'ASF', 'ESCOTA', 'AREA', 'TRANSDEV', 'KEOLIS', 'LE VELO', 'VELIB', 'CITYSCOOT', 'GETAROUND'], 'transports'],
  [['AMAZON', 'AMZN', 'LEROY MERLIN', 'IKEA', 'ZARA', 'H M', 'PRIMARK', 'FNAC', 'DARTY', 'BOULANGER', 'CDISCOUNT', 'CASTORAMA', 'BRICO', 'BRICOMARCHE', 'ACTION', 'GIFI', 'KIABI', 'CELIO', 'JULES', 'UNIQLO', 'SHEIN', 'VINTED', 'LA REDOUTE', 'MAISONS DU MONDE', 'CULTURA', 'NIKE', 'ADIDAS', 'ALIEXPRESS', 'TEMU', 'ZALANDO', 'APPLE STORE', 'BUT', 'CONFORAMA', 'HEMA', 'TIGER', 'FLYING TIGER', 'NORMAL', 'B M', 'BERSHKA', 'PULL BEAR', 'MANGO', 'SNIPES', 'FOOT LOCKER', 'COURIR', 'LEBONCOIN', 'BACK MARKET', 'ETSY', 'EBAY', 'YATOU', 'ADOPT', 'GOODBRO', 'SOSTRENE', 'CASA', 'BOCAGE', 'DECIMAS'], 'achats'],
  [['CADEAU', 'FLEURISTE', 'INTERFLORA', 'NATURE DECOUVERTES', 'SMARTBOX', 'WONDERBOX', 'KDO'], 'cadeaux'],
  [['RET DAB', 'RETRAIT DAB', 'RETRAIT', 'DAB'], 'especes'],
  [['COTISATION', 'FRAIS', 'COMMISSION', 'AGIOS', 'INTERETS DEBITEURS', 'TENUE DE COMPTE', 'OPTION', 'OFFRE GROUPEE', 'COMPTE A COMPOSER', 'ASSURANCE MOYENS'], 'frais-bancaires'],
  [['NOTE DE FRAIS'], 'frais'],
];

/** Enseignes et mots-clés en plus, rangés dans la catégorie de la même famille (l'ordre des catégories ne change pas). */
const MORE_OUT: Record<string, string[]> = {
  sante: ['PHIE', 'PHAR', 'PHARMA', 'LUNETTES', 'KRYS', 'AFFLELOU', 'OPTIC 2000', 'ATOL', 'GENERALE D OPTIQUE', 'AUDIKA', 'AMPLIFON', 'RADIOLOGIE', 'CABINET MEDICAL', 'INFIRMIER', 'PODOLOGUE', 'PSYCHOLOGUE', 'SANTE'],
  restaurants: [
    'BUFFALO GRILL', 'HIPPOPOTAMUS', 'COURTEPAILLE', 'FLUNCH', 'LA PATAT', 'POMME DE PAIN', 'PAUL', 'MARIE BLACHERE', 'LA MIE CALINE', 'FEUILLETTE',
    'EXKI', 'PRET A MANGER', 'BAGELSTEIN', 'COJEAN', 'TACO BELL', 'POPEYES', 'PIZZA HUT', 'DEL ARTE', 'VAPIANO', 'BIG FERNAND', 'BCHEF', 'CHIPOTLE',
    'JOE THE JUICE', 'COSTA', 'TIM HORTONS', 'CROUS', 'SODEXO', 'NEWREST', 'ELIOR', 'BISTRO', 'PIZZERIA', 'BURGER', 'BURGERS', 'GRILL', 'TRATTORIA',
    'CANTINE', 'RAMEN', 'POKE', 'BOWL', 'JUICE', 'COFFEE', 'TEA', 'BAGEL', 'CREPES', 'GLACIER', 'GLACES', 'ENTRECOTE', 'L ENTRECOTE', 'BOUCHON',
    'PAINS', 'FOURNIL', 'BOULANGER PATISSIER', 'SUBWAY', 'O TACOS', 'BRIOCHE', 'FOOD', 'FOODS', 'BURRITO', 'NOODLES', 'WOK', 'THAI', 'INDIEN',
  ],
  supermarche: ['INTER', 'UEP', 'MONOP', 'ATAC', 'SIMPLY', 'THIRIET', 'O MARCHE FRAIS', 'MARCHE', 'HALLES', 'FROMAGERIE', 'CAVISTE', 'DRIVE', 'CARREFOUR MARKET', 'BIO C BON', 'LA GRANDE EPICERIE'],
  internet: ['SOSH MOBILE', 'FREE PRO'],
  abonnements: ['UBER ONE', 'CANVA', 'NOTION', 'SUNO', 'MIDJOURNEY', 'DROPBOX', 'LINKEDIN', 'TINDER', 'BUMBLE', 'HINGE', 'STRAVA', 'DUOLINGO', 'BLINKIST', 'KINDLE', 'SPOTIFY AB'],
  sport: ['SPORT', 'SPORTS', 'RUN', 'I RUN', 'RUNNING', 'NJUKO', 'FINISHERS', 'DOSSARD', 'MARATHON', 'TRAIL', 'FITNESS PARK', 'CLUB MED GYM', 'SALLE DE SPORT', 'SURF', 'SKI', 'FORFAIT'],
  sorties: ['CAVE', 'VINS', 'BIERES', 'BIERE', 'KARTING', 'LASER', 'KINEPOLIS', 'MEGA CGR', 'FESTIVAL', 'BILLETTERIE', 'BILLETREDUC', 'FNAC BILLETTERIE', 'WEEZEVENT', 'HELLOASSO', 'LOUNGE', 'NIGHT', 'SPECTACLE', 'PARC', 'ZOO', 'AQUARIUM', 'JEUX'],
  vacances: ['TRAINLINE', 'OPODO', 'KAYAK', 'LODGIFY', 'GITES', 'GITE', 'RESIDENCE', 'VACANCES', 'MOTEL', 'HOSTEL', 'AUBERGE'],
  cosmetiques: ['ONGLES', 'NAILS', 'SPA', 'MASSAGE', 'BEAUTE', 'PARFUMERIE'],
  carburant: ['TOTAL', 'INTERMARCHE CARBURANT', 'ESSENCE', 'GAZOLE', 'DAC PETRO', 'PETRO', 'IZIVIA', 'IONITY', 'TESLA SUPERCHARGER'],
  transports: ['AUTOROUTE', 'AUTOROUTES', 'TUNNEL', 'TUNNELS', 'STATIONNEMENT', 'STATIONNEM', 'PKG', 'MOBILIT', 'MOBILITE', 'PONY', 'BIRD', 'TRAM', 'BUS', 'METRO', 'NAVETTE', 'BATEAU', 'FERRY', 'CORSICA', 'BRITTANY FERRIES', 'SMTPC', 'PREFECTURE', 'ANTS'],
  achats: [
    'PRINTEMPS', 'GALERIES LAFAYETTE', 'BHV', 'STOKOMANI', 'NOZ', 'CENTRAKOR', 'LA FOIR FOUILLE', 'MAXI BAZAR', 'B M', 'BAZARLAND', 'MICROMANIA', 'JOUECLUB',
    'KING JOUET', 'LA GRANDE RECRE', 'LIBRAIRIE', 'PAPETERIE', 'TISSUS', 'MERCERIE', 'BIZZBEE', 'BZB', 'JACK JONES', 'SUPERDRY', 'DEVRED', 'PIMKIE', 'PROMOD',
    'CAMAIEU', 'SANDRO', 'MAJE', 'THE KOOPLES', 'LEVIS', 'LACOSTE', 'TOMMY HILFIGER', 'RALPH LAUREN', 'CARHARTT', 'VANS', 'CONVERSE', 'NEW BALANCE',
    'ASICS', 'PUMA', 'BRICE', 'GAP', 'ETAM', 'UNDIZ', 'OYSHO', 'STRADIVARIUS', 'MASSIMO DUTTI', 'COS', 'ARKET', 'AMERICAN VINTAGE', 'SEZANE', 'KIABI',
    'GEMO', 'LA HALLE', 'CHAUSSEA', 'ELOGE', 'MONDIAL RELAY', 'RELAY', 'COLISSIMO', 'LA POSTE', 'CHRONOPOST', 'PAYPAL', 'SHOP', 'STORE', 'BOUTIQUE',
    'MAGASIN', 'BAZAR', 'DECO', 'MAISON', 'JARDIN', 'BRICOLAGE', 'MR BRICOLAGE', 'WELDOM', 'POINT P', 'MESPLAQUES', 'DARTY', 'APPLE STORE', 'SAMSUNG',
    'OUTLET', 'VETEMENTS', 'CHAUSSURES', 'MODE', 'BIJOUX', 'BIJOUTERIE', 'HORLOGERIE', 'PANDORA', 'SWAROVSKI',
  ],
  cadeaux: ['LEETCHI', 'FLEURS', 'FLEUR', 'FLORA', 'FLORISTE', 'CAGNOTTE', 'LYDIA CAGNOTTE'],
  'frais-bancaires': ['FORFAITISATION', 'INTERETS', 'DEBITEURS', 'ASSURANCE CARTE'],
};

const OUT_DICTIONARY: [string[], string][] = BASE_OUT_DICTIONARY.map(([words, cat]) => [[...words, ...(MORE_OUT[cat] ?? [])], cat]);

const IN_DICTIONARY: [string[], string][] = [
  [['SALAIRE', 'SALAIRES', 'PAIE', 'PAYE', 'REMUNERATION', 'TRAITEMENT', 'DRFIP PAYE', 'SOLDE MILITAIRE'], 'salaire'],
  [['CAF', 'ACTION LOGEMENT', 'ALLOCATION', 'ALLOCATIONS', 'FRANCE TRAVAIL', 'POLE EMPLOI', 'PRIME ACTIVITE', 'APL', 'MSA', 'BOURSE', 'CROUS', 'DEPARTEMENT', 'CARSAT', 'RETRAITE', 'PENSION'], 'aides'],
  [['CPAM', 'AMELI', 'ASSURANCE MALADIE', 'MUTUELLE', 'HARMONIE', 'MGEN', 'REMBOURSEMENT', 'REMB', 'RBT', 'AVOIR', 'REFUND', 'REGUL', 'REGULARISATION', 'DGFIP', 'IMPOT', 'TRESOR PUBLIC'], REFUND_CATEGORY],
  [['INTERETS', 'DIVIDENDE', 'DIVIDENDES', 'COUPON', 'VINTED', 'LEBONCOIN', 'PRIME', 'GAIN', 'GAINS', 'FDJ', 'PMU'], 'autres-revenus'],
];

/** Paiements entre particuliers : impossible de savoir seul de quoi il s'agit. */
const PEER_TO_PEER = ['WERO', 'LYDIA', 'PAYLIB', 'PAYPAL', 'SUMERIA', 'REVOLUT', 'VIR INST DE', 'VIREMENT DE', 'VIR DE'];

const containsWord = (haystack: string, phrase: string) => ` ${haystack} `.includes(` ${phrase} `);
const lookup = (dict: [string[], string][], text: string): string | undefined =>
  dict.find(([words]) => words.some((w) => containsWord(text, w)))?.[1];

export type Confidence = 'rule' | 'auto' | 'ask';

export interface Suggestion {
  type: TxType;
  category: string;
  targetAccountId?: string;
  ignore?: boolean;
  /** rule = règle apprise ; auto = reconnu ; ask = à confirmer par l'utilisateur. */
  confidence: Confidence;
  /** Ce qu'il faut demander : la catégorie, ou le compte d'un virement vers soi-même. */
  question?: 'category' | 'target';
  /** Pourquoi ce classement (affiché dans la revue). */
  reason?: string;
}

export interface CategorizeContext {
  rules: readonly Rule[];
  /** Comptes d'épargne de l'utilisateur (avec leur numéro s'il est connu). */
  accounts: readonly Account[];
  /** Mots du nom du titulaire du relevé (« PADIOLLEAU », « OWEN »…). */
  holder: readonly string[];
}

const digits = (s: string) => s.replace(/\D/g, '');

/**
 * Deux clés qui désignent la même personne ou le même commerçant malgré un libellé coupé par la banque :
 * « WERO ALICE MARTI » et « WERO ALICE MARTINEZ ».
 */
export function similarKey(a: string, b: string): boolean {
  if (a === b) return true;
  const x = a.split(' ');
  const y = b.split(' ');
  if (x.length !== y.length || x.length < 2) return false;
  return x.every((w, i) => {
    const v = y[i]!;
    return w === v || (Math.min(w.length, v.length) >= 4 && (w.startsWith(v) || v.startsWith(w)));
  });
}

export function findRule(rules: readonly Rule[], key: string, direction: Direction): Rule | undefined {
  const candidates = rules.filter((r) => (r.direction ?? direction) === direction);
  return (
    candidates.find((r) => r.key === key) ??
    candidates.filter((r) => key.startsWith(`${r.key} `)).sort((a, b) => b.key.length - a.key.length)[0] ??
    candidates.find((r) => similarKey(r.key, key))
  );
}

const transferType = (direction: Direction): TxType => (direction === 'out' ? 'saving' : 'withdrawal');

/** Propose un classement pour une opération de compte courant. */
export function categorize(op: RawOp, ctx: CategorizeContext): Suggestion {
  const direction = directionOf(op.amount);
  const key = merchantKey(op.label);
  const text = normalize(op.label);
  const full = normalize([op.label, ...op.details].join(' '));

  // 1. Règle apprise.
  const rule = findRule(ctx.rules, key, direction);
  if (rule) {
    const target = rule.targetAccountId && ctx.accounts.some((a) => a.id === rule.targetAccountId) ? rule.targetAccountId : undefined;
    return { type: rule.type, category: rule.category, targetAccountId: target, ignore: rule.ignore, confidence: 'rule', reason: 'Comme la dernière fois' };
  }

  // 2. Virement vers / depuis un de tes comptes, reconnu par son numéro.
  const fullDigits = digits(`${op.label} ${op.details.join(' ')}`);
  const byNumber = ctx.accounts.find((a) => a.number && digits(a.number).length >= 5 && fullDigits.includes(digits(a.number)));
  if (byNumber && canReceiveSaving(byNumber)) {
    return {
      type: transferType(direction),
      category: 'epargne',
      targetAccountId: byNumber.id,
      confidence: 'auto',
      reason: `Numéro du compte ${byNumber.name}`,
    };
  }

  // 3. Virement à ton propre nom, ou vers un numéro de compte inconnu.
  const isTransfer = /\bVIR|VIREMENT|VERSEMENT|TRANSFERT/.test(text);
  // Le nom doit être dans le libellé lui-même : un salaire peut citer ton nom dans son motif.
  const toSelf = ctx.holder.length > 0 && ctx.holder.every((w) => containsWord(text, w));
  const bareAccountNumber = /^(VIREMENT|VIR|VIREMENT WEB)? ?\d{8,}$/.test(text);
  if (isTransfer && (toSelf || bareAccountNumber)) {
    // Le même mouvement, en sens inverse, figure dans l'historique d'un compte d'épargne déjà importé.
    const twinKind = direction === 'out' ? 'deposit' : 'withdrawal';
    const cents = Math.round(Math.abs(op.amount) * 100);
    const twin = ctx.accounts.find(
      (a) =>
        canReceiveSaving(a) &&
        (a.history ?? []).some(
          (h) => h.kind === twinKind && Math.round(h.amount * 100) === cents && Math.abs(Date.parse(h.date) - Date.parse(op.date)) <= 3 * 86_400_000,
        ),
    );
    if (twin) {
      return { type: transferType(direction), category: 'epargne', targetAccountId: twin.id, confidence: 'auto', reason: `Retrouvé dans le relevé de ${twin.name}` };
    }
    return {
      type: transferType(direction),
      category: 'epargne',
      confidence: 'ask',
      question: 'target',
      reason: toSelf ? 'Virement à ton nom' : 'Virement vers un numéro de compte',
    };
  }

  // Versement vers un compte nommé dans le libellé (« Versement sur PEA »).
  if (isTransfer) {
    const named = ctx.accounts.filter((a) => canReceiveSaving(a) && containsWord(text, normalize(a.name)));
    if (named.length === 1) {
      return { type: transferType(direction), category: 'epargne', targetAccountId: named[0]!.id, confidence: 'auto', reason: `Compte ${named[0]!.name}` };
    }
  }

  if (direction === 'out') {
    // Le complément de la banque (« … - Intermarché ») aide à reconnaître le commerçant.
    const category = lookup(OUT_DICTIONARY, text) ?? lookup(OUT_DICTIONARY, full);
    if (category) return { type: 'expense', category, confidence: 'auto' };
    // Paiement carte chez un commerçant inconnu : pas de question, on le range dans « Autres dépenses » (modifiable).
    if (/^(CARTE|CB|PAIEMENT CB|PAIEMENT CARTE)\b/.test(text)) {
      return { type: 'expense', category: 'autres', confidence: 'auto', reason: 'Commerçant inconnu' };
    }
    return { type: 'expense', category: 'autres', confidence: 'ask', question: 'category' };
  }

  // Entrées d'argent.
  if (/^(CARTE|CB|AVOIR)\b/.test(text)) {
    return { type: 'income', category: REFUND_CATEGORY, confidence: 'auto', reason: 'Remboursement sur ta carte' };
  }
  const peer = PEER_TO_PEER.some((p) => containsWord(text, p));
  const category = lookup(IN_DICTIONARY, text) ?? lookup(IN_DICTIONARY, full);
  // Entre particuliers, seul un motif clair suffit (« Salaire septembre », « Remboursement »).
  if (category && (!peer || category === 'salaire' || category === REFUND_CATEGORY)) return { type: 'income', category, confidence: 'auto' };
  // Argent reçu d'une enseigne où l'on dépense d'habitude (Engie, Amazon…) : un remboursement.
  if (!peer && lookup(OUT_DICTIONARY, text)) {
    return { type: 'income', category: REFUND_CATEGORY, confidence: 'auto', reason: 'Remboursement d’une enseigne' };
  }
  // Un gros virement d'une entreprise ressemble plus à un salaire qu'à un remboursement.
  const looksLikePay = !category && op.amount >= 400 && !/WERO|LYDIA|PAYLIB|PAYPAL/.test(text);
  return {
    type: 'income',
    category: looksLikePay ? 'salaire' : peer ? REFUND_CATEGORY : (category ?? 'autres-revenus'),
    confidence: 'ask',
    question: 'category',
  };
}
