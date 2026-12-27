import { AppEvents } from "@/components/app-events";
import { TabBar } from "@/components/tab-bar";
import { ToastProvider } from "@/components/toast";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <AppEvents />
      <main className="mx-auto min-h-dvh max-w-lg px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-[calc(10rem+env(safe-area-inset-bottom))]">
        {children}
      </main>
      <TabBar />
    </ToastProvider>
  );
}
