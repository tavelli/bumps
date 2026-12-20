import {loadEditor} from "../../corrections";
import {FormError} from "../../forms";
import {AdminNav} from "../../nav";
import {RiderEditor} from "./rider-editor";

export default async function ProfilePage({params}: {params: Promise<{id: string}>}) {
  const rider = await loadEditor("riders", (await params).id);
  return (
    <>
      <AdminNav active="riders" />
      {rider ? <RiderEditor key={rider.id} rider={rider} /> : <FormError error="Could not load rider." />}
    </>
  );
}
