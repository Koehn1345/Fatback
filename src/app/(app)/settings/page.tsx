import { signOut } from "@/app/actions";
import { TimezoneForm } from "@/components/timezone-form";
import { requireAuth } from "@/lib/auth";
import { HundredGramEntries } from "@/components/hundred-gram-entries";
import { getFoods, getHundredGramEntries, getTimezone } from "@/lib/data";

export default async function SettingsPage() {
  await requireAuth();
  const [current, entries, foods] = await Promise.all([getTimezone(), getHundredGramEntries(), getFoods()]);
  const zones = [...new Set([current, ...Intl.supportedValuesOf("timeZone"), "UTC"])].sort();
  return (
    <>
      <h1 className="mb-3 text-2xl font-bold">Settings</h1>
      <TimezoneForm current={current} zones={zones} />
      {entries.length > 0 && <HundredGramEntries entries={entries} foods={foods} />}
      <section className="card mt-4 p-4">
        <h2 className="font-bold">Food data</h2>
        <p className="mt-1 text-sm text-muted">
          Scanned products come from <Source href="https://world.openfoodfacts.org">Open Food Facts</Source>, available under the{" "}
          <Source href="https://opendatacommons.org/licenses/odbl/1-0/">Open Database License</Source>. Food search uses{" "}
          <Source href="https://fdc.nal.usda.gov">USDA FoodData Central</Source>.
        </p>
      </section>
      <form action={signOut} className="mt-4">
        <button className="btn-quiet w-full">Sign out</button>
      </form>
    </>
  );
}

const Source = ({ href, children }: { href: string; children: string }) => (
  <a href={href} target="_blank" rel="noreferrer" className="font-medium text-accent underline underline-offset-2">
    {children}
  </a>
);
