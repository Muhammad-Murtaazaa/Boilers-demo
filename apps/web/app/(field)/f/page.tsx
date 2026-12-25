import { redirect } from "next/navigation";

/** Bare /f lands on the field app home instead of 404ing. */
export default function FieldIndexPage() {
  redirect("/f/home");
}
