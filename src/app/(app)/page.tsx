import { DayView } from "@/components/day-view";
import { requireAuth } from "@/lib/auth";
import { getEntries, getFoods, getTargets, getTimezone } from "@/lib/data";
import { isDay, localDay } from "@/lib/dates";

export default async function TodayPage({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  await requireAuth();
  const { day: asked } = await searchParams;
  const timezone = await getTimezone();
  const today = localDay(timezone);
  const day = isDay(asked) ? asked : today;
  const [entries, targets, foods] = await Promise.all([getEntries(day), getTargets(day), getFoods()]);
  return <DayView key={day} {...{ day, today, timezone, entries, targets, foods }} followsToday={day === today && !isDay(asked)} />;
}
