import { Suspense } from "react";
import { NavLinks, type NavPage, PlainNavLinks } from "@/shared/ui/nav-links";

// One shared shell for every page in the (study) group: sidebar on the left, page on the
// right. The group name isn't part of the URL, so (study)/coach is still /coach.
// Each new page adds one line here.
const pages: NavPage[] = [
  { href: "/coach", label: "Coach" },
  { href: "/practice", label: "Practice" },
  { href: "/notes", label: "Notes" },
];

export default function StudyLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex flex-1">
      <nav className="flex flex-col gap-1 p-4 border-r w-40 shrink-0">
        <p className="mb-2 font-semibold text-sm">Study Coach</p>
        {/* With cacheComponents, usePathname can suspend on routes with unknown dynamic
            params; the plain links keep the nav usable until it resolves. */}
        <Suspense fallback={<PlainNavLinks pages={pages} />}>
          <NavLinks pages={pages} />
        </Suspense>
      </nav>
      <div className="flex-1 min-w-0">{children}</div>
    </div>
  );
}
