import type { Metadata, Viewport } from "next";
import { Providers } from "@/components/providers";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "EstateOS — Your agency, connected", template: "%s | EstateOS" },
  description: "The foundation for a connected real estate agency. Explore the EstateOS CRM frontend for UAE agencies.",
};

/*
 * Phones can't zoom out below the page's own width (there is never more page
 * to see), but pinch-zoom in stays available: blocking it entirely would fail
 * WCAG 1.4.4 (Resize text) for people who rely on it.
 */
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  minimumScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-svh antialiased" suppressHydrationWarning>
        <Providers>
          <a href="#main-content" className="fixed top-3 left-3 z-[100] -translate-y-24 rounded-lg bg-primary px-4 py-3 text-sm font-medium text-primary-foreground focus:translate-y-0">Skip to content</a>
          {children}
        </Providers>
      </body>
    </html>
  );
}
