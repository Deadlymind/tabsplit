"use client";

import { useId, useState } from "react";
import { t } from "@/i18n";
import { draftFromQuick } from "@/lib/split/draft";
import { today } from "@/lib/split/ids";
import { decimalMark } from "@/lib/split/money";
import { readQuick } from "@/lib/split/quick-entry";
import { quickWords } from "@/lib/split/quick-words";
import type { Group } from "@/lib/split/types";
import { useLocale } from "@/use-locale";
import { Understood } from "@/work/Understood";
import { SAMPLE_BILL } from "./sample-bill";

const TABLE: Group = { id: "sentence", name: "", currency: SAMPLE_BILL.currency, emoji: "🍕", color: "coral", members: SAMPLE_BILL.people, entries: [], deleted: {}, createdAt: 0, updatedAt: 0 };

/** Sentences that show what the line understands, in the language of the page. */
function examplesFor(lang: string): string[] {
  const words = quickWords(lang);
  const month = words.every?.month?.[0];
  return [
    words.example,
    `Taxi 18${decimalMark()}50 Tom ${words.yesterday[0] ?? ""}`.trim(),
    ...(month ? [`${t("Rent")} 900 Mira ${month}`] : []),
    ...(lang === "en" ? ["Jo lent Ana 20"] : []),
  ];
}

export function Sentence() {
  const lang = useLocale();
  const id = useId();
  // Until somebody writes, the example follows the language.
  const [written, setWritten] = useState<string | null>(null);
  const examples = examplesFor(lang);
  const line = written ?? examples[0];
  const quick = readQuick(line, TABLE, { today: today(), lang });
  const nothing = !line.trim();
  return (
    <section className="wrap sentence" aria-labelledby="sentence-title">
      <div className="sentence-text">
        <h2 id="sentence-title">One sentence is enough</h2>
        <p>Write it the way you would say it. What was understood is shown before anything is saved, and whatever you leave out is guessed from last time.</p>
        <p id={`${id}-try`} className="sentence-try">
          Try one of these
        </p>
        <ul aria-labelledby={`${id}-try`}>
          {examples.map((example) => (
            <li key={example}>
              <button type="button" className="btn btn-small" translate="no" aria-pressed={line === example} onClick={() => setWritten(example)}>
                {example}
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="pad">
        <label htmlFor={id}>What did you share?</label>
        <input id={id} className="pad-line" value={line} maxLength={200} autoComplete="off" spellCheck={false} onChange={(event) => setWritten(event.target.value)} />
        <div className="pad-read" aria-live="polite">
          {nothing ? <p className="muted">Write what it was, how much, and who paid.</p> : <Understood quick={quick} draft={draftFromQuick(quick, TABLE)} group={TABLE} />}
        </div>
      </div>
    </section>
  );
}
