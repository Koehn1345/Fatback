import Link from "next/link";
import type { Day } from "@/lib/dates";
import { number, NUTRIENT_LABEL } from "@/lib/format";
import type { Nutrient, Total } from "@/lib/nutrition";
import type { Targets } from "@/lib/targets";

const COLOR = { proteinG: "bg-protein", carbsG: "bg-carbs", fatG: "bg-fat", sugarG: "bg-carbs opacity-60" };

export function Summary({ totals, targets, day, canSetTargets }: { totals: Record<Nutrient, Total>; targets: Targets | null; day: Day; canSetTargets: boolean }) {
  const eaten = totals.calories;
  const left = targets && Math.round(targets.calories - eaten.value);
  const incomplete = Object.values(totals).some((t) => t.unknown > 0);

  return (
    <section aria-label="Daily totals" className="card p-4">
      <p className="flex items-baseline gap-2">
        <span className={`text-5xl font-bold tracking-tight tabular-nums ${left !== null && left < 0 ? "text-over" : ""}`}>
          {number(Math.abs(left ?? eaten.value))}
        </span>
        <span className="text-lg text-muted">{left === null ? "kcal eaten" : left < 0 ? "kcal over" : "kcal left"}</span>
      </p>
      {targets ? (
        <>
          <Bar value={eaten.value} target={targets.calories} color="bg-accent" className="mt-3 h-3" />
          <p className="mt-1 text-sm text-muted tabular-nums">
            {number(eaten.value)}
            {eaten.unknown > 0 && "+"} of {number(targets.calories)} kcal eaten
          </p>
        </>
      ) : (
        <p className="mt-1 text-muted">
          {canSetTargets ? (
            <Link href="/targets" className="inline-flex min-h-11 items-center font-semibold text-accent underline underline-offset-4">
              Set your daily targets
            </Link>
          ) : (
            "No targets were set for this day."
          )}
        </p>
      )}

      <div className="mt-4 flex flex-col gap-3">
        <Macro n="proteinG" {...{ totals, targets }} />
        <div className="flex flex-col gap-2">
          <Macro n="carbsG" {...{ totals, targets }} />
          <div className="ml-4 border-l-2 border-line pl-3">
            <Macro n="sugarG" {...{ totals, targets }} />
          </div>
        </div>
        <Macro n="fatG" {...{ totals, targets }} />
      </div>

      {incomplete && <p className="mt-3 text-sm text-muted">A + means some entries have unknown values, so the real total could be higher.</p>}
      {targets && canSetTargets && (
        <Link href={`/targets?day=${day}`} className="mt-2 -mb-2 inline-flex min-h-11 items-center text-sm font-medium text-muted underline underline-offset-4">
          Change targets for this day only
        </Link>
      )}
    </section>
  );
}

function Macro({ n, totals, targets }: { n: Exclude<Nutrient, "calories">; totals: Record<Nutrient, Total>; targets: Targets | null }) {
  const { value, unknown } = totals[n];
  const target = targets?.[n] ?? null;
  return (
    <div>
      <p className="flex justify-between text-sm">
        <span className="font-medium">{NUTRIENT_LABEL[n]}</span>
        <span className="tabular-nums">
          {number(value)}
          {unknown > 0 && "+"}
          <span className="text-muted">{target === null ? " g" : ` / ${number(target)} g`}</span>
          {target !== null && Math.round(value) > target && <span className="font-medium text-over"> · {number(Math.round(value) - target)} over</span>}
        </span>
      </p>
      {target !== null && <Bar value={value} target={target} color={COLOR[n]} className="mt-1 h-2" />}
    </div>
  );
}

/** Decorative: the numbers beside it say the same thing. */
function Bar({ value, target, color, className }: { value: number; target: number; color: string; className: string }) {
  const percent = target > 0 ? Math.min(100, (value / target) * 100) : value > 0 ? 100 : 0;
  return (
    <div aria-hidden className={`overflow-hidden rounded-full bg-track ${className}`}>
      <div className={`h-full rounded-full transition-[width] ${color}`} style={{ width: `${percent}%` }} />
    </div>
  );
}
