import type { Metadata, Viewport } from "next";
import "./globals.css";

// Phase 1 replaces this with a localized layout (next-intl) and theme switch.
export const metadata: Metadata = {
  title: "Organizer PRO",
  description: "Organizer PRO – prehladsk.sk",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="sk" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
