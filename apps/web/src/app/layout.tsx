import type { Metadata } from "next";
import { Toaster } from "sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

export const metadata: Metadata = {
  title: "Drawspace — Collaborative Whiteboard & Live Audio Studio",
  description:
    "Infinite multiplayer whiteboard with real-time cursors, built-in LiveKit voice chat, room messaging, snapshots, and lossless SVG/PDF export.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body
        suppressHydrationWarning
        className="min-h-screen bg-[#09090b] text-zinc-100 antialiased selection:bg-sky-500/25 selection:text-white"
      >
        <TooltipProvider delayDuration={150}>
          {children}
          <Toaster
            theme="dark"
            position="bottom-right"
            toastOptions={{
              style: {
                background: "#111216",
                border: "1px solid rgba(255,255,255,0.1)",
                color: "#f4f4f5",
              },
            }}
          />
        </TooltipProvider>
      </body>
    </html>
  );
}
