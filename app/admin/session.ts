import {notFound, redirect} from "next/navigation";
import {createClient} from "@/app/lib/supbase/server";

export function requireAdminEnvironment() {
  if (process.env.BUMPS_ENV !== "staging") notFound();
}

export async function getAdminSession() {
  requireAdminEnvironment();
  const client = await createClient();
  const {data: isAdmin} = await client.rpc("bumps_admin_access");
  return {client, isAdmin: isAdmin === true};
}

export async function requireAdmin() {
  const {client, isAdmin} = await getAdminSession();
  if (!isAdmin) redirect("/admin");
  return client;
}
