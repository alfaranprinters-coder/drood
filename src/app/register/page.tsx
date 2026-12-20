import { RegisterClient } from "@/components/RegisterClient";

export const metadata = {
  title: "شمولیت — درود شریف مشن",
};

export default function RegisterPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f6f9f7] px-4 py-10">
      <RegisterClient />
    </main>
  );
}
