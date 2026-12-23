import { allocate, CURRENCIES, currencyDecimals, normalizeNumberInput, parseAmount } from "./money";
import { plain } from "./quick-words";
import type { ItemLine } from "./types";

/**
 * The text of a receipt, as the camera of a phone or a mail gives it. Most lines are a dish with its price. The others
 * are sums, tax, a tip, a discount, how it was paid, the table and the time. None of those may become a dish, or the
 * bill costs more than the paper says. Whatever sums stand on the paper tell whether it was read right.
 */
export type Receipt = {
  dishes: Pick<ItemLine, "name" | "amount">[];
  /** What comes on top of the dishes. A tax that the prices contain already is not part of it. */
  tax: number;
  tip: number;
  /** What was taken off. The prices of the dishes are lower by it already, each in proportion. */
  discount: number;
  /** Whether it all comes to a sum on the paper. Null when there is no sum on it. */
  fits: boolean | null;
  /** The total on the paper. */
  total: number;
  /** The words of other lines with money, which were left out. */
  others: string[];
};

/** Words of receipts, in the languages of the app. */
const listOf = (words: string) => words.split("|").map(wordsOf);
const SUMS = listOf(
  "total|subtotal|sub total|grand total|net total|amount due|balance due|to pay|summe|gesamt|gesamtbetrag|gesamtsumme|zwischensumme|endbetrag|endsumme|rechnungsbetrag|zu zahlen|sous total|montant|net à payer|à payer|reste à payer|importe|suma|a pagar|base imponible|totale|subtotale|importo|imponibile|da pagare|valor total|valor a pagar|totaal|subtotaal|te betalen|razem|do zapłaty|итого|всего|итог|к оплате|подытог|всього|усього|разом|до сплати|підсумок|toplam|ara toplam|genel toplam|jumlah|tổng cộng|tổng tiền|thành tiền|المجموع|الإجمالي|إجمالي|कुल|उप योग|মোট|সর্বমোট|ٹوٹل|合計|小計|総計|総合計|お会計|税込|対象|合计|小计|总计|總計|应付|應付|实付|實付|합계|소계|총액|총계|총합계|결제금액",
);
const SUMS_ALONE = listOf("sum|amount|balance|net|gross|due|betrag|netto|brutto|bedrag|valor|tutar|сумма|сума|tổng|cộng|योग|کل");
const TAXES = listOf("tax|taxes|vat|gst|cgst|sgst|igst|hst|pst|qst|mwst|mehrwertsteuer|umsatzsteuer|steuer|tva|taxe|iva|igic|btw|ptu|podatek|ндс|пдв|kdv|ppn|pajak|thuế|ضريبة|الضريبة|ٹیکس|消費税|内税|外税|税额|稅額|增值税|부가세|부가가치세|세금");
const TAXES_ALONE = listOf("ust|u st|total tax|total taxes|total vat|tax total");
/** Where these are on the paper, prices usually come without them. Any other tax is usually in the prices. */
const TAXES_ON_TOP = listOf("tax|taxes|gst|cgst|sgst|igst|hst|pst|qst|ppn|pajak|外税");
const INCLUDED = listOf("incl|includes|including|included|inkl|enthalten|enthaltene|enth|inclus|incluse|compris|comprise|dont|incluido|incluida|incluso|inclusa|di cui|inbegrepen|waarvan|w tym|в том числе|в т ч|включая|у тому числі|dahil|termasuk|شامل|税込|内税");
const TIPS = listOf(
  "gratuity|service charge|service fee|trinkgeld|bedienungsgeld|pourboire|propina|mancia|gorjeta|taxa de serviço|fooi|napiwek|opłata serwisowa|чаевые|сервисный сбор|обслуживание|чайові|обслуговування|bahşiş|servis ücreti|biaya layanan|phí dịch vụ|phí phục vụ|بقشيش|إكرامية|رسوم الخدمة|सेवा शुल्क|সার্ভিস চার্জ|سروس چارج|サービス料|小费|小費|服务费|服務費|봉사료",
);
const TIPS_ALONE = listOf("tip|tips|tip amount|service|servizio|servicio|serviço|servis|serwis|bedienung|bediening|layanan|خدمة|الخدمة|टिप|টিপস|チップ|팁");
const DISCOUNTS = listOf(
  "discount|discounts|coupon|voucher|rabatt|gutschein|nachlass|skonto|remise|réduction|rabais|descuento|dto|cupón|sconto|desconto|cupom|korting|rabat|zniżka|kupon|upust|скидка|купон|знижка|indirim|iskonto|diskon|potongan|giảm giá|chiết khấu|خصم|الخصم|تخفيض|छूट|ছাড়|رعایت|ڈسکاؤنٹ|割引|値引|クーポン|折扣|优惠|優惠|할인|쿠폰",
);
const PAID = listOf(
  "visa|mastercard|master card|maestro|amex|american express|paypal|apple pay|google pay|girocard|ec karte|ec cash|credit card|debit card|card payment|kreditkarte|kartenzahlung|barzahlung|amount paid|amount tendered|tendered|contactless|cash|change due|gift card|rückgeld|wechselgeld|gegeben|bezahlt|bar gegeben|carte bancaire|carte bleue|espèces|rendu|monnaie rendue|efectivo|tarjeta|contanti|bancomat|dinheiro|troco|cartão|multibanco|contant|wisselgeld|gotówka|reszta|karta płatnicza|наличные|наличными|сдача|безналичными|банковская карта|готівка|готівкою|решта|nakit|para üstü|kredi kartı|tunai|kembali|kembalian|kartu kredit|kartu debit|tiền mặt|tiền thừa|khách đưa|trả lại|نقدا|الباقي|المدفوع|नकद|নগদ|ফেরত|نقد|بقایا|現金|お預り|お預かり|お釣り|おつり|釣銭|クレジット|现金|找零|刷卡|信用卡|微信|支付宝|支付寶|현금|거스름돈|신용카드|받은금액|받은 금액",
);
/** With more words behind them these can be dishes, such as "Bar snacks". */
const PAID_ALONE = listOf("change|card|credit|debit|paid|payment|bar|karte|zurück|carte|cb|carta|resto|cambio|pago|pagado|entregado|recibido|reçu|pin|pinnen|betaald|karta|карта|картой|картка|карткою|kart|kartu|bayar|dibayar|ödenen|thẻ|بطاقة|कार्ड|কার্ড|کارڈ|カード|카드");
/** With a number behind them, not with a price. */
const COUNTED = listOf(
  "table|tbl|guests|guest|covers|cover|persons|people|pax|server|check|order|receipt|invoice|bill|ticket|tel|phone|fax|terminal|station|seat|seats|items|cashier|register|tisch|gäste|personen|rechnung|beleg|bon|kasse|kellner|bediener|posten|couverts|facture|serveur|commande|caisse|mesa|comensales|factura|camarero|caja|pedido|tavolo|coperti|scontrino|cassa|ordine|pessoas|fatura|tafel|gasten|stolik|paragon|rachunek|kelner|стол|столик|гостей|гости|чек|заказ|касса|стіл|замовлення|каса|masa|kişi|fiş|adisyon|garson|meja|tamu|nota|kasir|pesanan|bàn|hóa đơn|طاولة|فاتورة|मेज|टेबल|টেবিল|میز|テーブル|名様|伝票|桌号|桌號|人数|人數|单号|單號|테이블|인원|번호",
);

/** Only the words of a line, in lower case and without accents: "inkl. 19% MwSt.:" is "inkl mwst". */
function wordsOf(text: string): string {
  return plain(text)
    .replace(/[^\p{L}]+/gu, " ")
    .trim();
}
/** Chinese and Japanese put no space between words, and Korean only some. */
const joined = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
const starts = (words: string, phrases: readonly string[]) => phrases.some((phrase) => words === phrase || words.startsWith(joined.test(phrase) ? phrase : `${phrase} `));
const has = (words: string, phrases: readonly string[]) => phrases.some((phrase) => (joined.test(phrase) ? words.includes(phrase) : ` ${words} `.includes(` ${phrase} `)));

const UNIT = String.raw`(?:[a-z]{0,2}\p{Sc}|${CURRENCIES.map(({ code }) => code).join("|")}|kr\.?|zł|kč|ft|lei|rs\.?|rm|rp\.?|руб\.?|р\.|грн\.?|tl|元|円|원)`;
/** The last number of a line, with a minus or in brackets where something was taken off. A letter behind it is the tax. */
const PRICE = new RegExp(String.raw`^(.*?)(\()?(?:([-−–])\s?)?(?:(?<![\p{L}\p{M}])${UNIT}\s?)?([-−–])?(\d[\d.,'’\u00a0\u202f]*)(?:\s?([-−–]))?(?:\s?${UNIT})?(?:\s?(\)|[-−–]))?(?:\s[a-z*]{1,2})?$`, "iu");

type Row = {
  text: string;
  name: string;
  amount: number | null;
  /** Something that was taken off. */
  minus: boolean;
  /** Written with a decimal sign, as prices are and the number of a table is not. */
  cents: boolean;
};

function readRow(line: string, decimals: number): Row {
  // Notes in the columns behind the price are none of our business.
  const text = (/^(.*\d.*?)\t\D*$/.exec(line)?.[1] ?? line).trim();
  const plainRow: Row = { text, name: text, amount: null, minus: false, cents: false };
  const found = PRICE.exec(normalizeNumberInput(text));
  if (!found) return plainRow;
  const [, before, open, ahead, inside, figures, behind, end] = found;
  // The end of a time, of a day or of a telephone number: "19:45", "12/08/2026", "12.08.2026", "12 Aug 2026".
  const goesOn = /\d[:/]$/.test(before) || (/\d$/.test(before) && Boolean(ahead));
  const isDay = /^\d{1,2}\.\d{1,2}\.\d{2,4}$/.test(figures) || (/^(?:19|20)\d\d$/.test(figures) && /(?:\d\S*\s+\p{L}{3,}\.?|\p{L}{3,}\.?\s+\d{1,2}),?\s*$/u.test(before));
  if (goesOn || isDay) return plainRow;
  // A dash with a space on either side stands between the name and the price: "Olives - 4.50".
  const dash = Boolean(ahead) && /\s$/.test(before) && /^\s/.test(text.slice(before.length + (open ? 1 : 0) + 1));
  // "5.-" and "5,-" are whole francs and euros.
  const after = Boolean(behind || (end && end !== ")")) && !/[.,]$/.test(figures);
  return {
    text,
    name: text.slice(0, before.length).replace(/^[\s•·*\-–—]+|[\s.…:\-−–—]+$/gu, ""),
    amount: parseAmount(figures, decimals),
    minus: Boolean(inside) || after || (Boolean(open) && end === ")") || (Boolean(ahead) && (!dash || has(wordsOf(before), DISCOUNTS))),
    cents: /[.,]\d{1,3}$/.test(figures),
  };
}

type Kind = "dish" | "sum" | "tax" | "tip" | "discount" | "paid" | "number";

function kindOf(row: Row): Kind {
  const words = wordsOf(row.name);
  if (has(words, DISCOUNTS) && (row.minus || !starts(words, SUMS))) return "discount";
  if (TAXES_ALONE.includes(words)) return "tax";
  if (starts(words, SUMS) || SUMS_ALONE.includes(words)) return "sum";
  if (has(words, TAXES)) return "tax";
  if (has(words, TIPS) || TIPS_ALONE.includes(words)) return "tip";
  if (has(words, PAID) || PAID_ALONE.includes(words)) return "paid";
  // Something that was cancelled.
  if (row.minus) return "discount";
  return !row.cents && COUNTED.includes(words.replace(/ (?:no|nr|num|number|nummer|numero|id|n)$/, "")) ? "number" : "dish";
}

/** Reads the text of a receipt, one dish a line: "2x Margherita  23,00". */
export function readReceipt(text: string, currency: string): Receipt {
  const decimals = currencyDecimals(currency);
  const rows = text
    .split(/\r?\n/)
    .map((line) => readRow(line, decimals))
    .filter((row) => row.text);
  const dishes: { name: string; amount: number; cents: boolean }[] = [];
  const sums = new Set<number>();
  const others: string[] = [];
  const found = { tax: 0, tip: 0, discount: 0 };
  const named = { tax: [] as string[], tip: [] as string[], discount: [] as string[] };
  let total = 0;
  let onTop = false;
  const inPrices = { tax: false, tip: false };

  rows.forEach((row, i) => {
    if (!row.amount) return;
    const { amount, name } = row;
    const cents = row.cents || decimals === 0;
    const words = wordsOf(name);
    // "A 19% 3,53 0,67 4,20" belongs to the table of taxes at the end.
    const isRate = /%/.test(name) && words.length < 3 && !joined.test(words) && !row.minus;
    if ((!words || words === "x") && !isRate && !row.minus) {
      // Only figures: the name stands above, or they say how many there were of the dish above.
      const above = rows[i - 1];
      const title = above && above.amount === null && wordsOf(above.text) ? above.text : "";
      const count = /^(\d+) ?[x×*@]$/i.exec(name);
      if (count && above?.amount) return;
      if (count) dishes.push({ name: title && `${count[1]}x ${title}`, amount: Number(count[1]) * amount, cents });
      else if (!name || cents) dishes.push({ name: title, amount, cents });
      return;
    }
    const kind = isRate ? "paid" : kindOf(row);
    if (kind === "dish") dishes.push({ name, amount, cents });
    else if (kind === "sum" || kind === "paid") {
      sums.add(amount);
      others.push(name);
      if (kind === "sum") total = Math.max(total, amount);
    } else if (kind !== "number") {
      found[kind] += amount;
      named[kind].push(name || row.text);
      if (kind === "tax") onTop ||= has(words, TAXES_ON_TOP);
      if (kind !== "discount") inPrices[kind] ||= has(words, INCLUDED);
    }
  });

  type Try = { list: typeof dishes; tax: boolean; tip: boolean; discount: boolean };
  const baseOf = (list: typeof dishes) => list.reduce((sum, dish) => sum + dish.amount, 0);
  const tries: Try[] = [dishes, dishes.filter((dish) => dish.cents)].flatMap((list) =>
    [true, false].flatMap((discount) => [true, false].flatMap((tip) => [true, false].map((tax) => ({ list, tax, tip, discount })))),
  );
  // With everything, without the tax, without the tip and so on: the first that comes to a sum on the paper is right.
  const right = tries.find(({ list, tax, tip, discount }) => list.length > 0 && sums.has(baseOf(list) + (tax ? found.tax : 0) + (tip ? found.tip : 0) - (discount ? found.discount : 0)));
  const use = right ?? { list: dishes, tax: onTop && !inPrices.tax, tip: false, discount: true };
  // A single tip counts even if it was written below the last sum. Several are suggestions.
  const tipped = use.tip || (named.tip.length === 1 && !inPrices.tip);
  const base = baseOf(use.list);
  const discounted = use.discount && found.discount <= base;
  const less = allocate(discounted ? found.discount : 0, use.list.map((dish) => dish.amount));
  if (!use.tax) others.push(...named.tax);
  if (!tipped) others.push(...named.tip);
  if (!discounted) others.push(...named.discount);
  if (use.list !== dishes) others.push(...dishes.filter((dish) => !dish.cents).map((dish) => dish.name));
  return {
    dishes: use.list.map((dish, i) => ({ name: dish.name.slice(0, 80), amount: dish.amount - less[i] })),
    tax: use.tax ? found.tax : 0,
    tip: tipped ? found.tip : 0,
    discount: discounted ? found.discount : 0,
    fits: right ? true : total ? false : null,
    total,
    others: [...new Set(others)].filter(Boolean),
  };
}
