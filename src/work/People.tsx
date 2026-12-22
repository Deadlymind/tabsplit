"use client";

import { Check } from "lucide-react";
import { type ReactNode, useId } from "react";
import type { Member } from "@/lib/split/types";
import { lettersOf } from "@/parts/labels";

type Props = {
  legend: string;
  people: readonly Member[];
  /** One of them, or any number. */
  many?: boolean;
  chosen: readonly string[];
  onChange: (chosen: string[]) => void;
  /** What stands under a name, such as a share. */
  under?: (id: string) => string | null;
  /** Beside the legend. */
  aside?: ReactNode;
  children?: ReactNode;
};

/** The people of the group as small plates on the cloth. A real group of radio buttons or tick boxes, so every key works. */
export function PeoplePicker({ legend, people, many = false, chosen, onChange, under, aside, children }: Props) {
  const id = useId();
  return (
    <fieldset className="picker">
      <legend>{legend}</legend>
      {aside && <div className="picker-aside">{aside}</div>}
      <div className="cloth picker-cloth">
        {people.map((person) => (
          <label key={person.id} className="pick lit">
            <input
              type={many ? "checkbox" : "radio"}
              name={many ? undefined : id}
              checked={chosen.includes(person.id)}
              onChange={(event) => onChange(!many ? [person.id] : event.target.checked ? people.filter((one) => one.id === person.id || chosen.includes(one.id)).map((one) => one.id) : chosen.filter((one) => one !== person.id))}
            />
            <span className="pick-plate">
              <span className="small-name" data-user-content="" dir="auto" title={person.name}>
                {person.name}
              </span>
              {under && (
                <span className="sum fit" style={lettersOf(under(person.id) ?? "")}>
                  {under(person.id)}
                </span>
              )}
            </span>
            <span className="pick-mark" aria-hidden="true">
              <Check size={16} strokeWidth={3.2} />
            </span>
          </label>
        ))}
      </div>
      {children}
    </fieldset>
  );
}
