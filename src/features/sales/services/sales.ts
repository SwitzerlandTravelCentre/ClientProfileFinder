import "server-only";
import { requireStaff } from "@/lib/auth/session";
import type { SalesData } from "@/domain/models";
export async function getSalesData() {
  const db = await requireStaff();
  const { data, error } = await db.rpc("sales_data");
  if (error) throw new Error("Sales data could not be loaded.");
  return data as SalesData;
}
