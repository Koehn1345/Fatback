"use client";

import { unstable_rethrow } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useTransition } from "react";
import type { Result } from "@/app/actions";

type Toast = { message: string; undo?: () => Promise<Result<unknown>> };
const ToastContext = createContext<(toast: Toast) => void>(() => {});

const OFFLINE = "Couldn't save that. Check your connection and try again.";

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const { run, pending } = useRunner(setToast);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), toast.undo ? 7000 : 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  return (
    <ToastContext value={setToast}>
      {children}
      <div role="status" className="pointer-events-none fixed inset-x-0 bottom-[calc(8.75rem+env(safe-area-inset-bottom))] z-20 px-4">
        {toast && (
          <div className="pointer-events-auto mx-auto flex min-h-14 max-w-md items-center gap-3 rounded-xl bg-ink px-4 text-bg shadow-lg">
            <p className="line-clamp-2 flex-1 py-2">{toast.message}</p>
            {toast.undo && (
              <button
                className="min-h-12 px-2 font-bold underline underline-offset-4"
                disabled={pending}
                onClick={() => run(toast.undo!, () => setToast(null))}
              >
                Undo
              </button>
            )}
          </div>
        )}
      </div>
    </ToastContext>
  );
}

function useRunner(show: (toast: Toast) => void) {
  const [pending, start] = useTransition();
  const run = useCallback(
    <T,>(action: () => Promise<Result<T>>, onDone?: (data: T) => void, onError?: (message: string) => void) =>
      start(async () => {
        const fail = onError ?? ((message: string) => show({ message }));
        try {
          const result = await action();
          if (result.ok) onDone?.(result.data);
          else fail(result.error);
        } catch (error) {
          unstable_rethrow(error); // lets the sign-in redirect through
          fail(OFFLINE);
        }
      }),
    [show],
  );
  return useMemo(() => ({ run, pending }), [run, pending]);
}

export const useToast = () => useContext(ToastContext);

/** Runs a server action and reports problems in a toast unless `onError` is given. */
export const useAction = () => useRunner(useToast());
