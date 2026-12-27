"use client";

import { saveTimezone } from "@/app/actions";
import { useAction, useToast } from "./toast";

export function TimezoneForm({ current, zones }: { current: string; zones: string[] }) {
  const toast = useToast();
  const { run, pending } = useAction();
  return (
    <div className="card p-4">
      <label htmlFor="timezone" className="font-bold">
        Timezone
      </label>
      <p className="mb-2 text-sm text-muted">Decides when a new day starts. Food you already logged stays on its day.</p>
      <select id="timezone" value={current} disabled={pending} onChange={(e) => run(() => saveTimezone(e.target.value), () => toast({ message: "Timezone saved" }))} className="field">
        {zones.map((zone) => (
          <option key={zone} value={zone}>
            {zone.replaceAll("_", " ")}
          </option>
        ))}
      </select>
    </div>
  );
}
