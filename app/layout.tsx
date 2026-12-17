import type { Metadata } from "next"
import { Nunito_Sans } from "next/font/google"
import "./globals.css"
import { ThemeProvider } from "@/components/theme-provider"

const nunito = Nunito_Sans({ subsets: ["latin"], variable: "--font-workspace" })
export const metadata: Metadata = {
  title: {
    default: "Milestone | Project workspace",
    template: "%s | Milestone",
  },
  description:
    "Manage freelance projects, agreements and milestone deliveries.",
}
export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning className={nunito.variable}>
      <body className="antialiased">
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  )
}
