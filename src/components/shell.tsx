import Link from "next/link";
import { Suspense } from "react";
import { signOut } from "@/app/actions";
import { requireLearner } from "@/lib/supabase/server";
import { administratorAllowed } from "@/features/admin/authorization";

async function AdminLink({ active }: { active: boolean }) {
  const { user } = await requireLearner();
  return administratorAllowed(user.id) ? <Link href="/admin" aria-current={active ? "page" : undefined}>Admin</Link> : null;
}

export function Shell({ children, active }: { children: React.ReactNode; active: "home" | "session" | "words" | "review" | "admin" | "progress" }) {
  return <div className="app-shell">
    <header className="site-header">
      <Link href="/" className="brand"><span className="brand-mark" aria-hidden="true">v<span>h</span></span><span>Vocabulary Habit<small>SMALL PRACTICE. LASTING WORDS.</small></span></Link>
      <nav aria-label="Main navigation"><Link aria-current={active === "home" ? "page" : undefined} href="/">Dashboard</Link><Link aria-current={active === "words" ? "page" : undefined} href="/words">My Words</Link><Link aria-current={active === "review" ? "page" : undefined} href="/review">Review</Link><Link aria-current={active === "progress" ? "page" : undefined} href="/progress">My Progress</Link><Suspense fallback={null}><AdminLink active={active === "admin"}/></Suspense></nav>
      <form action={signOut}><button className="text-button">Sign out</button></form>
    </header>
    <main id="main" className="page-content">{children}</main>
    <footer className="site-footer"><span>Learn → Produce → Get feedback → Retrieve → Measure</span><span>14-day pilot · A fresh start</span></footer>
  </div>;
}
