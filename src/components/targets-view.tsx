"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { saveOverride, saveWeek } from "@/app/actions";
import { type Day, formatDay } from "@/lib/dates";
import { number } from "@/lib/format";
import type { Targets } from "@/lib/targets";
import { Choice, FormError, NutritionFields, type NutritionText, nutritionText, readNutrition, useError } from "./fields";
import { useAction, useToast } from "./toast";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

type Props = { today: Day; week: Targets[] | null; chosen: { day: Day; targets: Targets | null; overridden: boolean } | null };

export function TargetsView({ today, week, chosen }: Props) {
  const oneDay = <OneDay key={`${chosen?.day}-${chosen?.overridden}`} today={today} chosen={chosen} />;
  const daily = <Week key="week" week={week} />;
  return (
    <>
      <h1 className="mb-3 text-2xl font-bold">Targets</h1>
      <div className="flex flex-col gap-4">{chosen ? [oneDay, daily] : [daily, oneDay]}</div>
    </>
  );
}

function Week({ week }: { week: Targets[] | null }) {
  const toast = useToast();
  const { run, pending } = useAction();
  const [error, setError] = useError();
  const [texts, setTexts] = useState<NutritionText[]>(() => WEEKDAYS.map((_, i) => nutritionText(week?.[i] ?? null)));
  const [mode, setMode] = useState<"same" | "each">(week && week.some((d) => JSON.stringify(d) !== JSON.stringify(week[0])) ? "each" : "same");
  const [weekday, setWeekday] = useState(1);
  const shown = mode === "same" ? 0 : weekday;

  function edit(value: NutritionText) {
    setTexts(texts.map((t, i) => (mode === "same" || i === weekday ? value : t)));
  }

  function changeMode(next: "same" | "each") {
    // The day on screen becomes every day's target.
    if (next === "same") setTexts(texts.map(() => texts[weekday]));
    setMode(next);
  }

  function save(e: React.FormEvent) {
    e.preventDefault();
    const days: Targets[] = [];
    for (const [i, text] of texts.entries()) {
      const read = readNutrition(text);
      const problem = "error" in read ? read.error : text.calories.trim() === "" ? "Enter a calorie target." : null;
      if (problem) {
        if (mode === "each") setWeekday(i);
        return setError(mode === "each" ? `${WEEKDAYS[i]}: ${problem}` : problem);
      }
      if ("values" in read) days.push(read.values as Targets);
    }
    run(() => saveWeek(days), () => {
      setError(null);
      toast({ message: "Targets saved, starting today" });
    }, setError);
  }

  return (
    <form onSubmit={save} className="card flex flex-col gap-4 p-4">
      <div>
        <h2 className="text-lg font-bold">Daily targets</h2>
        <p className="text-sm text-muted">Changes start today. Past days keep the targets they had.</p>
      </div>
      <Choice label="Days" value={mode} onChange={changeMode} options={[{ value: "same", label: "Same every day" }, { value: "each", label: "By weekday" }]} />
      {mode === "each" && (
        <div role="radiogroup" aria-label="Weekday" className="grid grid-cols-7 gap-1">
          {WEEKDAYS.map((name, i) => (
            <button key={name} type="button" role="radio" aria-checked={i === weekday} aria-label={name} onClick={() => setWeekday(i)} className="flex min-h-14 flex-col items-center justify-center rounded-xl border border-line text-sm font-semibold aria-checked:border-accent aria-checked:bg-accent aria-checked:text-on-accent">
              {name.slice(0, 3)}
              <span className="text-xs font-normal tabular-nums">{texts[i].calories || "–"}</span>
            </button>
          ))}
        </div>
      )}
      <NutritionFields value={texts[shown]} onChange={edit} />
      <p className="-mt-2 text-sm text-muted">Leave a macro blank if you don&apos;t want a target for it.</p>
      <MacroCalories text={texts[shown]} />
      <FormError>{error}</FormError>
      <button className="btn-primary" disabled={pending}>
        {pending ? "Saving…" : "Save targets"}
      </button>
    </form>
  );
}

/** Sugar is left out on purpose: its calories are already in carbs. */
function MacroCalories({ text }: { text: NutritionText }) {
  const read = readNutrition(text);
  if ("error" in read) return null;
  const { proteinG, carbsG, fatG } = read.values;
  if (proteinG === null || carbsG === null || fatG === null) return null;
  return <p className="-mt-2 text-sm text-muted">These macros add up to about {number(proteinG * 4 + carbsG * 4 + fatG * 9)} kcal.</p>;
}

function OneDay({ today, chosen }: { today: Day; chosen: Props["chosen"] }) {
  const router = useRouter();
  const toast = useToast();
  const { run, pending } = useAction();
  const [error, setError] = useError();
  const [text, setText] = useState(() => nutritionText(chosen?.targets ?? null));
  const pick = (day: string) => router.replace(day ? `/targets?day=${day}` : "/targets", { scroll: false });

  function save(e: React.FormEvent) {
    e.preventDefault();
    const read = readNutrition(text);
    if ("error" in read) return setError(read.error);
    run(() => saveOverride({ day: chosen!.day, targets: read.values }), () => {
      setError(null);
      toast({ message: `Targets saved for ${formatDay(chosen!.day, { month: "short", day: "numeric" })} only` });
    }, setError);
  }
  const clear = () => run(() => saveOverride({ day: chosen!.day, targets: null }), () => toast({ message: "Back to your usual targets" }), setError);

  return (
    <form onSubmit={save} className="card flex flex-col gap-4 p-4">
      <div>
        <h2 className="text-lg font-bold">One day only</h2>
        <p className="text-sm text-muted">Use different targets for a single date.</p>
      </div>
      {chosen ? (
        <>
          <input type="date" aria-label="Date" min={today} value={chosen.day} onChange={(e) => pick(e.target.value)} className="field" />
          <NutritionFields value={text} onChange={setText} />
          <FormError>{error}</FormError>
          <button className="btn-primary" disabled={pending}>
            {pending ? "Saving…" : `Save for ${formatDay(chosen.day, { weekday: "short", month: "short", day: "numeric" })}`}
          </button>
          {chosen.overridden && (
            <button type="button" className="btn text-over" disabled={pending} onClick={clear}>
              Use my usual targets instead
            </button>
          )}
        </>
      ) : (
        <button type="button" className="btn-quiet" onClick={() => pick(today)}>
          Choose a date
        </button>
      )}
    </form>
  );
}
