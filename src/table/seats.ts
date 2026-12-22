/** More people than this do not fit around a round table. They get a long one. */
export const MOST_AROUND = 8;
/** The bill in the middle has room for this many dishes. */
export const MOST_IN_THE_MIDDLE = 8;

/** Degrees above (−) and below (+) the middle of one side. Nobody sits at the top or the bottom, where the bill lies. */
const SIDE: readonly (readonly number[])[] = [[], [0], [-35, 35], [-46, 0, 46], [-54, -18, 18, 54]];

/** The angle of every seat, clockwise from the top left. Zero degrees is on the right. */
export function seats(count: number): number[] {
  const right = SIDE[Math.ceil(count / 2)] ?? [];
  const left = (SIDE[Math.floor(count / 2)] ?? []).map((angle) => 180 - angle);
  const [first, ...others] = left;
  return first === undefined ? [...right] : [first, ...right, ...others.reverse()];
}

/** Plates in one row of a long table. */
export const plateColumns = (count: number): number => (count <= 4 ? Math.max(2, count) : Math.min(4, Math.ceil(count / 2)));
