import { Suspense } from "react";
import { FamilyTrackerApp } from "@/components/family-tracker-app";

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-dvh w-screen items-center justify-center bg-slate-100 dark:bg-slate-950">
          <div className="flex flex-col items-center gap-3">
            <div className="h-10 w-10 animate-spin rounded-full border-3 border-sky-600 border-t-transparent" />
            <span className="text-xs font-semibold text-slate-500">Starting KinMap…</span>
          </div>
        </div>
      }
    >
      <FamilyTrackerApp />
    </Suspense>
  );
}
