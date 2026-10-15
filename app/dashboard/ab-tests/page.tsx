import { redirect } from "next/navigation";

export default function DashboardABTestsPage() {
  redirect("/?view=ab-tests");
}
