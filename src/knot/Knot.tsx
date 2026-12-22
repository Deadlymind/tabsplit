"use client";

import { type CSSProperties, useEffect, useRef, useState } from "react";
import { t } from "@/i18n";
import { formatMoney, shortMoney } from "@/lib/split/money";
import { useLocale } from "@/use-locale";
import { type Knot as Shape, lineOf } from "./shape";
import "./knot.css";

const LONG = 1100;
/** Each strand begins a little after the one before it. */
const SPREAD = 0.35;
const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

/** Follows `target` in about a second, or at once for people who prefer no motion. */
function useProgress(target: 0 | 1): number {
  const [progress, setProgress] = useState<number>(target);
  const now = useRef<number>(target);
  useEffect(() => {
    if (now.current === target) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const from = now.current;
    const start = performance.now();
    let frame = requestAnimationFrame(function step(time) {
      const done = still ? 1 : Math.min(1, Math.max(0, (time - start) / (LONG * Math.abs(target - from))));
      now.current = from + (target - from) * done;
      setProgress(now.current);
      if (done < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [target]);
  return progress;
}

/** Every small debt as a piece of twine between two people. Untied, only the payments are left. */
export function Knot({ shape, loose, currency }: { shape: Shape; loose: boolean; currency: string }) {
  useLocale();
  const progress = useProgress(loose ? 1 : 0);
  const { seats, strands, payments } = shape;
  const name = (id: string) => seats.find((seat) => seat.id === id)?.name ?? "";
  return (
    <div className="knot" data-loose={loose || undefined} data-seats={seats.length}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        {strands.map((strand, i) => {
          const own = Math.min(1, Math.max(0, progress * (1 + SPREAD) - (i / strands.length) * SPREAD));
          const line = lineOf(strand, ease(own));
          return (
            <g key={strand.id} style={strand.payment === null ? { opacity: 1 - own } : undefined}>
              <path className="twine-gap" d={line} />
              <path className="twine" d={line} />
              <path className="twine-twist" d={line} />
            </g>
          );
        })}
      </svg>
      <ul className="knot-seats" aria-label={t("Balances")}>
        {seats.map((seat) => {
          const sum = `${seat.balance > 0 ? "+" : seat.balance < 0 ? "−" : ""}${shortMoney(Math.abs(seat.balance), currency)}`;
          return (
            <li key={seat.id} className="knot-seat lit" style={{ "--x": `${seat.at[0]}%`, "--y": `${seat.at[1]}%` } as CSSProperties}>
              <span data-user-content="" title={seat.name}>
                {seat.name}
              </span>
              <b className="sum fit" data-owed={seat.balance > 0 || undefined} data-owes={seat.balance < 0 || undefined} style={{ "--chars": sum.length } as CSSProperties}>
                {sum}
              </b>
            </li>
          );
        })}
      </ul>
      <ul className="knot-payments" aria-hidden={!loose || undefined}>
        {payments.map((payment) => (
          <li key={`${payment.from} ${payment.to}`} className="lit" style={{ "--x": `${payment.at[0]}%`, "--y": `${payment.at[1]}%` } as CSSProperties}>
            <span>{t("{from} pays {to}", { from: name(payment.from), to: name(payment.to) })}</span>
            <b className="sum">{formatMoney(payment.amount, currency)}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}
