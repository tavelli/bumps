import {requireAdmin} from "../../session";
import {loadEditor} from "../../corrections";
import {FormError} from "../../forms";
import {AdminNav} from "../../nav";
import {RiderEditor} from "./rider-editor";

export default async function ProfilePage({params}: {params: Promise<{id: string}>}) {
  const client = await requireAdmin();
  const settings = await client.from("bumps_seasons").select("year").eq("nonbinary",false);
  const rider = await loadEditor("riders", (await params).id);
  return (
    <>
      <AdminNav active="riders" />
      {rider && settings.data ? <RiderEditor disabledYears={settings.data.map(s => s.year)} key={rider.id} rider={rider} /> : <FormError error="Could not load rider." />}
    </>
  );
}
