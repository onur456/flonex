import { redirect } from "next/navigation";

export default function DashboardABTestsPage() {
  redirect("/studio?view=ab-tests");
}
