import type { ReactNode } from "react";
import "./globals.css";

// The real <html> lives in [locale]/layout.tsx (needs the locale for lang=).
export default function RootLayout({ children }: { children: ReactNode }) {
  return children;
}
