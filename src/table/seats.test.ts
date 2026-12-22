import { describe, expect, it } from "vitest";
import { MOST_AROUND, plateColumns, seats } from "./seats";

const at = (angle: number, reach: number) => ({ x: Math.cos((angle * Math.PI) / 180) * reach, y: Math.sin((angle * Math.PI) / 180) * reach });

describe("seats around the table", () => {
  it("starts at the top left and goes clockwise", () => {
    const [ana, tom, mira, jo] = seats(4).map((angle) => at(angle, 100));
    expect([ana.x < 0, ana.y < 0]).toEqual([true, true]);
    expect([tom.x > 0, tom.y < 0]).toEqual([true, true]);
    expect([mira.x > 0, mira.y > 0]).toEqual([true, true]);
    expect([jo.x < 0, jo.y > 0]).toEqual([true, true]);
  });
  it("has a place for everyone, with room between the plates and beside the bill", () => {
    for (let count = 1; count <= MOST_AROUND; count += 1) {
      // The measures of table.css, in hundredths of the table.
      const size = count <= 5 ? 20 : count === 6 ? 17.2 : 15.2;
      const reach = 50 - size / 2 - 2.2;
      const places = seats(count).map((angle) => at(angle, reach));
      expect(places).toHaveLength(count);
      for (const [i, one] of places.entries()) {
        // The bill is 31 wide. A plate may touch it, never lie on it.
        expect(Math.abs(one.x) - size / 2, `${count} people, seat ${i + 1}`).toBeGreaterThan(15.5);
        for (const other of places.slice(i + 1)) expect(Math.hypot(one.x - other.x, one.y - other.y)).toBeGreaterThan(size);
      }
    }
  });
  it("puts no more than four plates in a row of a long table", () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 12].map(plateColumns)).toEqual([2, 2, 3, 4, 3, 3, 4, 4, 4]);
  });
});
