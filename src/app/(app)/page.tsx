import { DayView } from "@/components/day-view";
import { requireAuth } from "@/lib/auth";
import { getEntries, getFoods, getRecents, getSavedMeals, getTargets, getTimezone } from "@/lib/data";
import { addDays, isDay, localDay } from "@/lib/dates";

export default async function TodayPage({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  await requireAuth();
  const { day: asked } = await searchParams;
  const timezone = await getTimezone();
  const today = localDay(timezone);
  const day = isDay(asked) ? asked : today;
  const [entries, previous, targets, foods, recents, meals] = await Promise.all([
    getEntries(day),
    getEntries(addDays(day, -1)),
    getTargets(day),
    getFoods(),
    getRecents(),
    getSavedMeals(),
  ]);
  return <DayView key={day} {...{ day, today, timezone, entries, previous, targets, foods, recents, meals }} followsToday={day === today && !isDay(asked)} />;
}
