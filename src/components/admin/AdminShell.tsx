"use client";

import { usePathname } from "next/navigation";
import AdminLayoutClient from "./AdminLayoutClient";

export default function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname === "/admin/login") {
    return <>{children}</>;
  }
  return <AdminLayoutClient>{children}</AdminLayoutClient>;
}
