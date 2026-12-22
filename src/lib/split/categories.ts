export type Category = { id: string; label: string; /** CSS colour used in charts and on plates. */ color: string };

/** Fixed list so that totals from different devices line up after an import or a merge. */
export const CATEGORIES: Category[] = [
  { id: "food", label: "Food & drink", color: "var(--dish-1)" },
  { id: "groceries", label: "Groceries", color: "var(--dish-2)" },
  { id: "transport", label: "Transport", color: "var(--dish-3)" },
  { id: "lodging", label: "Accommodation", color: "var(--dish-4)" },
  { id: "rent", label: "Rent", color: "var(--dish-5)" },
  { id: "utilities", label: "Bills & utilities", color: "var(--dish-6)" },
  { id: "fun", label: "Entertainment", color: "var(--dish-7)" },
  { id: "shopping", label: "Shopping", color: "var(--dish-8)" },
  { id: "health", label: "Health", color: "var(--dish-9)" },
  { id: "other", label: "Other", color: "var(--dish-10)" },
];

const BY_ID = new Map(CATEGORIES.map((c) => [c.id, c]));

export function categoryOf(id: string): Category {
  return BY_ID.get(id) ?? BY_ID.get("other")!;
}

/** Words that give a category away. English first, then the commonest ones of the other languages of the app. */
const KEYWORDS: [string, RegExp][] = [
  ["groceries", /grocer|supermark|supermerc|supermarch|\bmarket\b|weekly shop|aldi|lidl|tesco|costco|rewe|carrefour|mercadona|biedronka|einkauf|lebensmittel|\bcourses\b|\bspesa\b|boodschap|zakupy|продукт|\bsembako\b/iu],
  ["utilities", /electric|water bill|internet|wifi|wi-fi|broadband|phone bill|mobile bill|heating|utilit|council tax|gas bill|energy bill|cleaning|trash|\bstrom\b|heizung|électricit|electricidad|bolletta|\bprąd\b|интернет|інтернет|listrik/iu],
  ["food", /dinner|lunch|breakfast|brunch|restaurant|ristorante|pizza|coffee|caf[eé]|\bbar\b|\bpub\b|drinks?\b|beers?\b|\bwine|snack|takeaway|take-away|sushi|burger|ramen|kebab|ice cream|\bmeal|\bfood|dining|liquor|abendessen|mittagessen|frühstück|\bessen\b|\bbier\b|\bwein\b|\brepas\b|dîner|déjeuner|petit-déj|\bcena\b|almuerzo|desayuno|comida|cerveza|pranzo|colazione|\bbirra\b|jantar|almoço|\betenc?\b|ontbijt|obiad|kolacja|śniadanie|\bpiwo\b|ужин|обед|завтрак|кафе|ресторан|пицц|пиво|вечеря|обід|сніданок|піца|yemek|kahvaltı|\bkahve|makan|\bkopi\b|bữa|(?<!\p{L})ăn(?!\p{L})|cà phê/iu],
  ["transport", /taxi|\bcab\b|uber|lyft|\bbolt\b|\btrains?\b|\bbus(?:es)?\b|metro|\btram\b|subway|fuel|petrol|\bgas\b|diesel|parking|\btoll|flight|plane|ferry|hire car|rental car|\bcar\b|benzin|tanken|\bbahn\b|\bzug\b|\bflug|mietwagen|essence|\bvol\b|péage|\btren\b|gasolina|vuelo|\btreno\b|benzina|\bvolo\b|comboio|gasolina|\btrein\b|\bvlucht\b|pociąg|paliwo|\blot\b|такси|поезд|бензин|таксі|потяг|пальне|uçak|bensin|xăng/iu],
  ["lodging", /hotel|hostel|airbnb|apartment|\bcabin\b|cottage|villa|accommodation|lodging|camp ?site|camping|unterkunft|ferienwohnung|hébergement|alojamiento|alloggio|alojamento|verblijf|nocleg|жиль|отель|готель|\botel\b|penginapan|khách sạn/iu],
  ["rent", /\brent\b|mortgage|deposit|landlord|\bmiete\b|\bloyer\b|alquiler|\baffitto\b|\baluguel\b|\bhuur\b|\bczynsz\b|аренда|оренда|\bkira\b|\bsewa\b|tiền nhà/iu],
  ["fun", /ticket|cinema|movie|concert|museum|\bshow\b|theat|festival|\bclub\b|\bgames?\b|bowling|\btour\b|lesson|surf|\bski(?:ing|s|pass)?\b|sport|music|\bkino|konzert|eintritt|cinéma|musée|\bcine\b|entradas|museo|biglietti|ingressos|bilety|muzeum|билет|кино|музей|квитк|кіно|sinema|\bbilet|bioskop|tiket|(?<!\p{L})vé(?!\p{L})/iu],
  ["shopping", /shopping|gift|present\b|clothes|clothing|furniture|ikea|amazon|geschenk|kleidung|cadeau|vêtements|regalo|ropa|vestiti|presente|\bkado\b|prezent|подар|hediye|hadiah|quà/iu],
  ["health", /pharmacy|chemist|doctor|medicine|medical|dentist|health|apotheke|\barzt\b|pharmacie|médecin|farmacia|farmácia|apotheek|apteka|lekarz|аптек|врач|лікар|eczane|apotek|thuốc/iu],
];

/** A first guess at the category from the words in the description. */
export function guessCategory(description: string): string {
  for (const [id, pattern] of KEYWORDS) if (pattern.test(description)) return id;
  return "other";
}
