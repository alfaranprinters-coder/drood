import Link from "next/link";
import { WifiOff } from "lucide-react";

export const metadata = {
  title: "آف لائن",
};

export default function OfflinePage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f6f9f7] px-4 py-10">
      <div className="surface-card w-full max-w-sm rounded-3xl p-8 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-800">
          <WifiOff className="h-7 w-7" />
        </div>
        <h1 className="mt-4 text-xl font-bold text-[#0f2419]">آف لائن</h1>
        <div className="mt-6 flex flex-col gap-2.5">
          <Link
            href="/dashboard"
            className="inline-flex min-h-[48px] items-center justify-center rounded-2xl bg-[#0f5132] px-5 py-2.5 text-sm font-bold text-white"
          >
            ڈیش بورڈ
          </Link>
          <Link
            href="/"
            className="inline-flex min-h-[48px] items-center justify-center rounded-2xl border border-[#dde7e0] px-5 py-2.5 text-sm font-semibold text-[#0f5132]"
          >
            مرکزی صفحہ
          </Link>
        </div>
      </div>
    </main>
  );
}
