import { AdminDashboardClient } from "@/components/AdminDashboardClient";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "منتظم پینل — اصلاح و ارشاد",
};

export default function AdminPage() {
  return <AdminDashboardClient />;
}
