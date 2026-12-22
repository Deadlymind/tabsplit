import { computeBalances } from "@/lib/split/compute";
import { rawDebts } from "@/lib/split/debts";
import { settle } from "@/lib/split/settle";
import type { Group, Transfer } from "@/lib/split/types";

/** Hundredths of the picture, so that it can have any shape. */
export type Point = readonly [x: number, y: number];
export type Seat = { id: string; name: string; balance: number; at: Point };
export type Strand = {
  id: string;
  /** Start, two pairs of handles around the middle, and the end: as the debt lies in the knot. */
  tangled: Point[];
  /** The same seven points on the straight line of the payment it ends up in. */
  loose: Point[];
  /** Debts that cancel each other out belong to no payment. */
  payment: number | null;
};
export type Payment = Transfer & { at: Point };
export type Knot = { seats: Seat[]; strands: Strand[]; payments: Payment[]; /** All small debts, also those that are not drawn. */ debts: number };

/** More strands than this only make a white ball. */
const MOST_STRANDS = 60;
/** More people than this do not find a place around it. */
export const MOST_SEATS = 10;

const round = (n: number) => Math.round(n * 10) / 10;

function seatAt(index: number, count: number): Point {
  const start = count === 2 ? 180 : -90 - 180 / count;
  const angle = ((start + (360 / count) * index) * Math.PI) / 180;
  return [round(50 + Math.cos(angle) * 40), round(50 + Math.sin(angle) * 37)];
}

/** Always the same numbers for the same strand, on the server and in every browser. */
function chance(strand: number, turn: number): number {
  let seed = (Math.imul(strand + 7, 73856093) ^ Math.imul(turn + 3, 19349663)) >>> 0;
  seed = (seed % 2147483646) + 1;
  for (let i = 0; i < 3; i += 1) seed = Number((BigInt(seed) * BigInt(48271)) % BigInt(2147483647));
  return seed / 2147483647;
}

const between = (a: Point, b: Point, t: number): Point => [round(a[0] + (b[0] - a[0]) * t), round(a[1] + (b[1] - a[1]) * t)];

/** From one person to the other by way of the middle, where it turns in some direction of its own. */
function tangle(from: Point, to: Point, index: number): Point[] {
  const off = (turn: number, size: number) => (chance(index, turn) - 0.5) * 2 * size;
  const middle: Point = [round(50 + off(1, 13)), round(50 + off(2, 15))];
  const direction = chance(index, 3) * Math.PI * 2;
  const reach = 16 + chance(index, 4) * 20;
  const turn: Point = [Math.cos(direction) * reach, Math.sin(direction) * reach];
  const near = (end: Point, first: number): Point => [round(end[0] + (50 - end[0]) * 0.55 + off(first, 16)), round(end[1] + (50 - end[1]) * 0.55 + off(first + 1, 18))];
  return [from, near(from, 5), [round(middle[0] - turn[0]), round(middle[1] - turn[1])], middle, [round(middle[0] + turn[0]), round(middle[1] + turn[1])], near(to, 7), to];
}

const straight = (from: Point, to: Point): Point[] => [0, 1 / 6, 2 / 6, 3 / 6, 4 / 6, 5 / 6, 1].map((t) => between(from, to, t));

export function knotOf(group: Group): Knot {
  const order = group.members.map((member) => member.id);
  const balances = computeBalances(group);
  const seats = group.members.map((member, i) => ({ id: member.id, name: member.name, balance: balances[member.id] ?? 0, at: seatAt(i, order.length) }));
  const at = new Map(seats.map((seat) => [seat.id, seat.at]));
  const place = (id: string): Point => at.get(id) ?? [50, 50];

  const payments: Payment[] = [];
  for (const payment of settle(balances, order)) {
    // Where two lines cross, their labels must not lie on each other.
    const spot = [0.5, 0.36, 0.64, 0.26, 0.74].map((t) => between(place(payment.from), place(payment.to), t)).find((one) => payments.every((other) => Math.hypot(other.at[0] - one[0], (other.at[1] - one[1]) * 1.4) > 17));
    payments.push({ ...payment, at: spot ?? between(place(payment.from), place(payment.to), 0.5) });
  }

  const debts = rawDebts(group);
  const drawn = [...debts].sort((a, b) => b.amount - a.amount).slice(0, MOST_STRANDS);
  const strands = drawn.map((debt, i): Strand => {
    const [from, to] = [place(debt.from), place(debt.to)];
    const end =
      payments.findIndex((payment) => payment.from === debt.from && payment.to === debt.to) + 1 ||
      payments.findIndex((payment) => payment.from === debt.to && payment.to === debt.from) + 1 ||
      payments.findIndex((payment) => payment.from === debt.from || payment.to === debt.to) + 1 ||
      (payments.length ? (i % payments.length) + 1 : 0);
    const payment = end ? payments[end - 1] : null;
    if (!payment) return { id: `${debt.entryId}-${i}`, tangled: tangle(from, to, i), loose: straight([50, 50], [50, 50]), payment: null };
    let [start, stop] = [place(payment.from), place(payment.to)];
    // It lies the way round that moves its ends the least.
    const travel = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (travel(from, stop) + travel(to, start) < travel(from, start) + travel(to, stop)) [start, stop] = [stop, start];
    return { id: `${debt.entryId}-${i}`, tangled: tangle(from, to, i), loose: straight(start, stop), payment: end - 1 };
  });
  return { seats, strands, payments, debts: debts.length };
}

/** The line of a strand on its way from the knot (0) to the payment (1). */
export function lineOf(strand: Strand, progress: number): string {
  const [start, ...rest] = strand.tangled.map((point, i) => between(point, strand.loose[i], progress));
  return `M${start.join(" ")}C${rest.map((point) => point.join(" ")).join(" ")}`;
}
