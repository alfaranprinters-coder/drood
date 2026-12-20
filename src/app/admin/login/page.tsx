import { AdminLoginClient } from "@/components/AdminLoginClient";

export const metadata = {
  title: "منتظم لاگ ان — درود شریف مشن",
};

export default function AdminLoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f6f9f7] px-4 py-10">
      <AdminLoginClient />
    </main>
  );
}
