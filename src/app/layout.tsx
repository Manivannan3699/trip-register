import "./globals.css";
import type { Metadata, Viewport } from "next";
import { ThemeProvider } from "next-themes";
import { Toaster } from "sonner";
export const metadata: Metadata = { title: { default: "Trip Register", template: "%s · Trip Register" }, robots: { index: false, follow: false } };
export const viewport: Viewport = { width: "device-width", initialScale: 1 };
export default function Root({ children }: { children: React.ReactNode }) {
  return <html lang="en" suppressHydrationWarning><body><ThemeProvider storageKey="trip-theme" attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>{children}<Toaster richColors position="top-center" closeButton /></ThemeProvider></body></html>;
}
