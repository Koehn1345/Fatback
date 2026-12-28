"use client";

import { useEffect, useRef } from "react";

/** A bottom sheet. Mount it to open it; `onClose` should unmount it. */
export function Sheet({ title, onClose, onBack, action, children }: { title: string; onClose: () => void; onBack?: () => void; action?: React.ReactNode; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        (onBack ?? onClose)();
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="sheet overflow-y-auto rounded-t-3xl bg-card text-ink"
    >
      <div className="px-4">
        <header className="sticky top-0 z-10 -mx-4 flex items-center gap-1 bg-card px-2 pt-2 pb-1">
          {onBack ? (
            <IconButton label="Back" onClick={onBack} icon="M15 5l-7 7 7 7" />
          ) : (
            <span className="w-2" />
          )}
          <h2 className="flex-1 truncate text-lg font-bold">{title}</h2>
          {action}
          <IconButton label="Close" onClick={onClose} icon="M6 6l12 12M18 6L6 18" />
        </header>
        {children}
      </div>
    </dialog>
  );
}

export function IconButton({ label, icon, onClick, disabled, pressed }: { label: string; icon: string; onClick: () => void; disabled?: boolean; pressed?: boolean }) {
  return (
    <button type="button" aria-label={label} aria-pressed={pressed} onClick={onClick} disabled={disabled} className="group flex size-12 shrink-0 items-center justify-center rounded-full">
      <svg viewBox="0 0 24 24" className="size-6 fill-none stroke-current stroke-2 group-aria-pressed:fill-current group-aria-pressed:text-accent" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d={icon} />
      </svg>
    </button>
  );
}
