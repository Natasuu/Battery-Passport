import { redirect } from "next/navigation";

/** Short address for the pitch: /demo opens the presenter script of the mobile app. */
export default function DemoRedirect() {
  redirect("/m/demo");
}
