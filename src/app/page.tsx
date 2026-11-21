import { redirect } from "next/navigation";

// No home page yet: send / to the Coach. Day 7's optional Today page can take over later.
export default function Home() {
  redirect("/coach");
}
