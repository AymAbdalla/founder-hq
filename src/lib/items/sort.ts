import "server-only";
import { cookies } from "next/headers";
import { SORT_COOKIE, type Sort } from "./views";

// The order chosen with the Priority / Date switch, kept in a plain cookie on that device
// (see SortSwitch). Priority first unless the person switched to date order (spec P52).
export async function currentSort(): Promise<Sort> {
  return (await cookies()).get(SORT_COOKIE)?.value === "date" ? "date" : "priority";
}
