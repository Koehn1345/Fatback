import { TargetsView } from "@/components/targets-view";
import { requireAuth } from "@/lib/auth";
import { getOverride, getPlan, getToday } from "@/lib/data";
import { isDay } from "@/lib/dates";
import { targetsFor } from "@/lib/targets";

export default async function TargetsPage({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  await requireAuth();
  const today = await getToday();
  const { day: asked } = await searchParams;
  const day = isDay(asked) && asked >= today ? asked : null;
  const [plan, override] = await Promise.all([getPlan(today), day ? getOverride(day) : null]);
  const week = plan?.days.map(({ calories, proteinG, carbsG, fatG, sugarG }) => ({ calories, proteinG, carbsG, fatG, sugarG })) ?? null;
  return (
    <TargetsView
      today={today}
      week={week}
      chosen={day === null ? null : { day, targets: targetsFor(day, plan ? [plan] : [], override), overridden: override !== null }}
    />
  );
}
