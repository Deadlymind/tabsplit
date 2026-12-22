"use client";

import Link from "next/link";
import { APP_PATH } from "@/lib/site";
import { toFieldText } from "@/lib/split/money";
import { useLocale } from "@/use-locale";
import { MENU } from "./menu";

export function MenuCard() {
  useLocale();
  return (
    <section id="features" className="cloth menu-cloth" aria-labelledby="menu-title">
      <div className="menu-card lit">
        <h2 id="menu-title">Everything here costs nothing</h2>
        <div className="menu-courses">
          {MENU.map(({ course, dishes }) => (
            <div key={course}>
              <h3>{course}</h3>
              <dl>
                {dishes.map(({ name, about }) => (
                  <div key={name}>
                    <dt>
                      <span>
                        <b>{name}</b>
                      </span>
                      <span aria-hidden="true">{toFieldText(0, 2)}</span>
                    </dt>
                    <dd>{about}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </div>
        <Link href={`${APP_PATH}?new=1`} className="btn btn-main btn-big">
          Start a group
        </Link>
      </div>
    </section>
  );
}
