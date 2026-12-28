"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarDays,
  ClipboardList,
  FolderTree,
  GalleryHorizontalEnd,
  Handshake,
  History,
  Images,
  LayoutDashboard,
  Mail,
  Menu,
  Newspaper,
  ScrollText,
  Send,
  Settings,
  ShieldCheck,
  Trophy,
  UserCog,
  Users,
  type LucideIcon,
} from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { isActiveHref, type AdminIcon, type AdminNavSection } from "@/features/admin/navigation";

const ICONS: Record<AdminIcon, LucideIcon> = {
  dashboard: LayoutDashboard,
  news: Newspaper,
  categories: FolderTree,
  media: Images,
  galleries: GalleryHorizontalEnd,
  history: History,
  players: Users,
  staff: UserCog,
  fixtures: CalendarDays,
  competitions: Trophy,
  applications: ClipboardList,
  enquiries: Handshake,
  messages: Mail,
  subscribers: Send,
  settings: Settings,
  users: ShieldCheck,
  audit: ScrollText,
};

export function AdminNav({ sections, onNavigate }: { sections: AdminNavSection[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Admin sections" className="space-y-7">
      {sections.map((section) => (
        <div key={section.title}>
          <p className="px-3 text-[0.68rem] font-semibold tracking-[0.18em] text-ivory-50/40 uppercase">{section.title}</p>
          <ul className="mt-2 space-y-0.5">
            {section.items.map((item) => {
              const Icon = ICONS[item.icon];
              const active = isActiveHref(item.href, pathname);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "group relative flex items-center gap-3 rounded-[3px] px-3 py-2 text-sm font-medium transition-colors outline-none",
                      "focus-visible:ring-2 focus-visible:ring-gold-400",
                      active ? "bg-gold-400/12 text-gold-200" : "text-ivory-50/75 hover:bg-white/6 hover:text-white",
                    )}
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-gold-400 transition-opacity",
                        active ? "opacity-100" : "opacity-0",
                      )}
                    />
                    <Icon aria-hidden className={cn("size-4 shrink-0", active ? "text-gold-300" : "text-ivory-50/50 group-hover:text-ivory-50/80")} />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function AdminMobileNav({ sections, footer }: { sections: AdminNavSection[]; footer: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="icon" className="text-ivory-50 hover:bg-white/10 hover:text-white" aria-label="Open the admin menu">
          <Menu aria-hidden className="size-5" />
        </Button>
      </SheetTrigger>
      <SheetContent side="left" className="flex w-76 flex-col gap-0 border-white/10 bg-navy-950 p-0 text-ivory-50">
        <SheetTitle className="sr-only">Admin menu</SheetTitle>
        <SheetDescription className="sr-only">Links to every part of the admin area you can use.</SheetDescription>
        <div className="flex-1 overflow-y-auto px-3 pt-14 pb-6">
          <AdminNav sections={sections} onNavigate={() => setOpen(false)} />
        </div>
        {footer}
      </SheetContent>
    </Sheet>
  );
}
