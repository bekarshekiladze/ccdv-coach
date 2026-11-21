"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type NavPage = { href: string; label: string };

const base = "px-2 py-1 rounded text-sm";
const idle =
  "text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-900";
const active = "bg-zinc-100 font-medium dark:bg-zinc-800";

// The sidebar links. A client component only because usePathname (the current URL)
// is needed to highlight the page you're on, including its sub-pages.
export function NavLinks({ pages }: { pages: NavPage[] }) {
  const pathname = usePathname();
  return pages.map(({ href, label }) => {
    const isActive = pathname === href || pathname.startsWith(`${href}/`);
    return (
      <Link
        key={href}
        href={href}
        aria-current={isActive ? "page" : undefined}
        className={`${base} ${isActive ? active : idle}`}
      >
        {label}
      </Link>
    );
  });
}

// The same links without the highlight: shown while the pathname isn't known yet.
export function PlainNavLinks({ pages }: { pages: NavPage[] }) {
  return pages.map(({ href, label }) => (
    <Link key={href} href={href} className={`${base} ${idle}`}>
      {label}
    </Link>
  ));
}
