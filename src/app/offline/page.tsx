import Link from "next/link";
import { WifiOff } from "lucide-react";

export const metadata = {
  title: "آف لائن — درود شریف مشن",
};

export default function OfflinePage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f6f9f7] px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-[#dfe8e2] bg-white p-8 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-50 text-amber-800">
          <WifiOff className="h-7 w-7" />
        </div>
        <h1 className="mt-4 text-xl font-bold text-[#0f2419]">آپ اس وقت آف لائن ہیں</h1>
        <p className="mt-2 text-sm leading-7 text-[#41594c]">
          انٹرنیٹ دستیاب نہیں ہے، لیکن آپ ڈیش بورڈ پر جا کر درود شریف کا اندراج محفوظ کر
          سکتے ہیں۔ انٹرنیٹ بحال ہوتے ہی خودکار ہم آہنگی مکمل ہو جائے گی۔
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Link
            href="/dashboard"
            className="rounded-xl bg-[#0f5132] px-5 py-2.5 text-sm font-bold text-white"
          >
            ڈیش بورڈ کھولیں
          </Link>
          <Link
            href="/"
            className="rounded-xl border border-[#dfe8e2] px-5 py-2.5 text-sm font-semibold text-[#0f5132]"
          >
            مرکزی صفحہ
          </Link>
        </div>
      </div>
    </main>
  );
}
