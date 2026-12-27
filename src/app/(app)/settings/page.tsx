import { signOut } from "@/app/actions";
import { TimezoneForm } from "@/components/timezone-form";
import { requireAuth } from "@/lib/auth";
import { getTimezone } from "@/lib/data";

export default async function SettingsPage() {
  await requireAuth();
  const current = await getTimezone();
  const zones = [...new Set([current, ...Intl.supportedValuesOf("timeZone"), "UTC"])].sort();
  return (
    <>
      <h1 className="mb-3 text-2xl font-bold">Settings</h1>
      <TimezoneForm current={current} zones={zones} />
      <form action={signOut} className="mt-4">
        <button className="btn-quiet w-full">Sign out</button>
      </form>
    </>
  );
}
