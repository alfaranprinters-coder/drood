import { RecoverClient } from "@/components/RecoverClient";

export const metadata = {
  title: "اکاؤنٹ بحالی — درود شریف مشن",
};

export default function RecoverPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f6f9f7] px-4 py-10">
      <RecoverClient />
    </main>
  );
}
