import { redirect } from "next/navigation";

export default function DashboardStoresPage() {
  redirect("/studio?view=stores");
}
