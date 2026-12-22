import type { Every } from "./types";

/** Lower case and without accents, so that "zoe" finds "Zoë". */
export const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replaceAll("’", "'").replaceAll("ı", "i").replaceAll("ß", "ss");

/**
 * The few words the quick line understands besides names, amounts and days. English knows the most. The other
 * languages have what is needed for "for all but Tom"; everything else falls back to amount, names and the rest.
 */
export type QuickWords = {
  /** "for Ana and Tom" */
  for: string[];
  /** "with Tom": shared with him, and the one who paid takes part. */
  with: string[];
  all: string[];
  /** "all but Tom" */
  but: string[];
  /** Stands behind the name: "Tom hariç". */
  butAfter?: string[];
  /** "paid by Ana" */
  by: string[];
  /** "Ana paid" */
  paid: string[];
  /** "Tom gave Ana 20" */
  gave?: string[];
  /** "Tom owes Ana 20" */
  owes?: string[];
  /** Behind names: "Ana, Tom and Jo split". */
  split?: string[];
  /** The one who paid, in a list of names. */
  me?: string[];
  and: string[];
  refund: string[];
  today: string[];
  yesterday: string[];
  /** Before a day of the week or a date. */
  on?: string[];
  every?: Partial<Record<Every, string[]>>;
  /** Left out at the beginning: "the taxi". */
  articles?: string[];
  /** A sentence for the empty field. Everything in it is understood: see the tests. */
  example: string;
};

const english: QuickWords = {
  for: ["for", "only", "only for", "for only", "just", "just for", "for just", "between", "among", "split between", "split by", "split for", "shared by", "shared between"],
  with: ["with", "together with", "shared with", "split with"],
  all: ["all", "all of us", "everyone", "everybody", "us all", "the whole group", "the group"],
  but: ["but", "but not", "except", "except for", "without", "not", "not for", "minus", "excluding"],
  by: ["by", "paid by"],
  paid: ["paid", "pays", "paid for", "bought"],
  gave: ["paid", "pays", "paid back", "pays back", "gave", "gives", "sent", "sends", "transferred", "repaid", "returned", "lent", "lends"],
  owes: ["owes"],
  split: ["split", "split it", "shared", "shared it", "share"],
  me: ["me", "myself"],
  and: ["and", "&", "+", ","],
  refund: ["refund", "refunded", "got back", "money back", "cashback", "deposit back"],
  today: ["today", "tonight"],
  yesterday: ["yesterday", "last night"],
  on: ["on", "last", "on last"],
  every: {
    week: ["every week", "each week", "weekly", "per week"],
    fortnight: ["every two weeks", "every other week", "every fortnight", "fortnightly"],
    month: ["every month", "each month", "monthly", "per month"],
    year: ["every year", "each year", "yearly", "per year"],
  },
  articles: ["the", "a", "an", "some"],
  example: "pizza 24 Ana for all but Tom",
};

const list = ["&", "+", ","];

export const QUICK_WORDS: Record<string, QuickWords> = {
  en: english,
  fr: {
    for: ["pour", "entre"], with: ["avec"], all: ["tous", "toutes", "tout le monde"], but: ["sauf", "sans", "excepté"], by: ["par", "payé par", "payée par"], paid: ["a payé", "paie", "payé"], me: ["moi"],
    and: ["et", ...list], refund: ["remboursement", "remboursé"], today: ["aujourd'hui", "aujourd’hui"], yesterday: ["hier"], every: { week: ["chaque semaine", "toutes les semaines"], month: ["chaque mois", "tous les mois"] }, example: "pizza 24 Ana pour tous sauf Tom",
  },
  es: {
    for: ["para", "entre"], with: ["con"], all: ["todos", "todas", "todo el mundo"], but: ["menos", "excepto", "salvo", "sin"], by: ["por", "pagado por"], paid: ["pagó", "paga", "ha pagado"],
    and: ["y", "e", ...list], refund: ["reembolso", "devolución"], today: ["hoy"], yesterday: ["ayer"], every: { week: ["cada semana", "todas las semanas"], month: ["cada mes", "todos los meses"] }, example: "pizza 24 Ana para todos menos Tom",
  },
  de: {
    for: ["für", "zwischen"], with: ["mit"], all: ["alle", "jeden", "alle zusammen"], but: ["außer", "ausser", "ohne", "bis auf"], by: ["von", "bezahlt von"], paid: ["hat bezahlt", "bezahlt", "zahlt", "zahlte"], me: ["mich", "mir"],
    and: ["und", "u.", ...list], refund: ["erstattung", "rückerstattung"], today: ["heute"], yesterday: ["gestern"], on: ["am", "letzten"], every: { week: ["jede woche", "wöchentlich"], month: ["jeden monat", "monatlich"] }, example: "Pizza 24 Ana für alle außer Tom",
  },
  it: {
    for: ["per", "tra", "fra"], with: ["con"], all: ["tutti", "tutte"], but: ["tranne", "meno", "senza", "eccetto"], by: ["da", "pagato da"], paid: ["ha pagato", "paga"], me: ["me"],
    and: ["e", "ed", ...list], refund: ["rimborso"], today: ["oggi"], yesterday: ["ieri"], every: { week: ["ogni settimana", "tutte le settimane"], month: ["ogni mese", "tutti i mesi"] }, example: "pizza 24 Ana per tutti tranne Tom",
  },
  pt: {
    for: ["para", "entre"], with: ["com"], all: ["todos", "todas", "toda a gente"], but: ["menos", "exceto", "exceto o", "sem"], by: ["por", "pago por"], paid: ["pagou", "paga"], me: ["mim"],
    and: ["e", ...list], refund: ["reembolso", "estorno"], today: ["hoje"], yesterday: ["ontem"], every: { week: ["toda semana", "todas as semanas"], month: ["todo mês", "todos os meses"] }, example: "pizza 24 Ana para todos menos Tom",
  },
  nl: {
    for: ["voor", "tussen"], with: ["met"], all: ["iedereen", "allemaal", "allen"], but: ["behalve", "zonder", "op"], by: ["door", "betaald door"], paid: ["heeft betaald", "betaalde", "betaalt", "betaald"], me: ["mij", "me"],
    and: ["en", ...list], refund: ["terugbetaling"], today: ["vandaag"], yesterday: ["gisteren"], every: { week: ["elke week", "wekelijks"], month: ["elke maand", "maandelijks"] }, example: "pizza 24 Ana voor iedereen behalve Tom",
  },
  pl: {
    for: ["dla", "między"], with: ["z", "ze"], all: ["wszystkich", "wszyscy"], but: ["oprócz", "bez", "poza"], by: ["przez", "zapłacone przez"], paid: ["zapłacił", "zapłaciła", "płaci"], me: ["mnie"],
    and: ["i", "oraz", ...list], refund: ["zwrot"], today: ["dzisiaj", "dziś"], yesterday: ["wczoraj"], every: { week: ["co tydzień", "co tydzien"], month: ["co miesiąc", "miesięcznie"] }, example: "pizza 24 Ana",
  },
  ru: {
    for: ["для", "на", "за"], with: ["с", "со"], all: ["всех", "все"], but: ["кроме", "без"], by: [], paid: ["заплатил", "заплатила", "платит"], me: ["меня"],
    and: ["и", ...list], refund: ["возврат"], today: ["сегодня"], yesterday: ["вчера"], every: { week: ["каждую неделю", "еженедельно"], month: ["каждый месяц", "ежемесячно"] }, example: "пицца 24 Ana",
  },
  uk: {
    for: ["для", "на", "за"], with: ["з", "із"], all: ["всіх", "усіх", "всі", "усі"], but: ["крім", "окрім", "без"], by: [], paid: ["заплатив", "заплатила", "платить"], me: ["мене"],
    and: ["і", "й", "та", ...list], refund: ["повернення"], today: ["сьогодні"], yesterday: ["вчора", "учора"], every: { week: ["щотижня", "кожного тижня"], month: ["щомісяця", "кожного місяця"] }, example: "піца 24 Ana",
  },
  tr: {
    for: [], with: [], all: ["herkes", "herkese", "hepimiz"], but: [], butAfter: ["hariç", "dışında"], by: [], paid: ["ödedi", "öder"],
    and: ["ve", "ile", ...list], refund: ["iade"], today: ["bugün"], yesterday: ["dün"], every: { week: ["her hafta", "haftalık"], month: ["her ay", "aylık"] }, example: "pizza 24 Ana, Tom hariç",
  },
  id: {
    for: ["untuk", "buat", "antara"], with: ["dengan", "bersama"], all: ["semua", "semuanya"], but: ["kecuali", "tanpa"], by: ["oleh", "dibayar oleh"], paid: ["bayar", "membayar"],
    and: ["dan", ...list], refund: ["pengembalian"], today: ["hari ini"], yesterday: ["kemarin"], every: { week: ["setiap minggu", "tiap minggu"], month: ["setiap bulan", "tiap bulan"] }, example: "pizza 24 Ana untuk semua kecuali Tom",
  },
  vi: {
    for: ["cho", "giữa"], with: ["với", "cùng"], all: ["mọi người", "tất cả", "cả nhóm"], but: ["trừ", "ngoại trừ"], by: ["bởi"], paid: ["trả", "đã trả"],
    and: ["và", ...list], refund: ["hoàn tiền"], today: ["hôm nay"], yesterday: ["hôm qua"], every: { week: ["hàng tuần", "mỗi tuần"], month: ["hàng tháng", "mỗi tháng"] }, example: "pizza 24 Ana cho mọi người trừ Tom",
  },
  ar: { for: [], with: [], all: ["الجميع", "للجميع"], but: ["ما عدا", "باستثناء"], by: [], paid: ["دفع", "دفعت"], and: ["و", "،", ...list], refund: [], today: ["اليوم"], yesterday: ["أمس"], example: "بيتزا 24 Ana" },
  ur: { for: [], with: [], all: ["سب"], but: [], by: [], paid: [], and: ["اور", "،", ...list], refund: [], today: ["آج"], yesterday: [], example: "پیزا 24 Ana" },
  hi: { for: [], with: [], all: ["सब", "सभी"], but: [], by: [], paid: [], and: ["और", ...list], refund: [], today: ["आज"], yesterday: [], example: "पिज़्ज़ा 24 Ana" },
  bn: { for: [], with: [], all: ["সবাই", "সবার"], but: [], by: [], paid: [], and: ["আর", "এবং", ...list], refund: [], today: ["আজ"], yesterday: ["গতকাল"], example: "পিৎজা 24 Ana" },
  ja: { for: [], with: [], all: ["全員", "みんな"], but: [], by: [], paid: [], and: ["と", "、", ...list], refund: [], today: ["今日"], yesterday: ["昨日"], example: "ピザ 24 Ana" },
  ko: { for: [], with: [], all: ["모두", "전원"], but: [], by: [], paid: [], and: ["와", "과", ...list], refund: [], today: ["오늘"], yesterday: ["어제"], example: "피자 24 Ana" },
  zh: { for: [], with: [], all: ["所有人", "大家"], but: [], by: [], paid: [], and: ["和", "、", ...list], refund: [], today: ["今天"], yesterday: ["昨天"], example: "披萨 24 Ana" },
};

export const quickWords = (lang: string): QuickWords => QUICK_WORDS[lang] ?? english;
