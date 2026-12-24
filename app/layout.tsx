import { ClerkProvider } from "@clerk/nextjs";
import { dark } from "@clerk/ui/themes";
import type { Metadata } from "next";
import { Inter } from "next/font/google";
import type { ReactNode } from "react";

import ThemeProvider from "@/components/providers/ThemeProvider";
import { Toaster } from "@/components/ui/sonner";

import "./globals.css";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Threads",
  description: "Threads Clone App",
};

const RootLayout = ({ children }: { children: ReactNode }) => {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.className} bg-dark-1 antialiased`}>
        <ThemeProvider>
          <ClerkProvider
            appearance={{
              theme: dark,
              variables: {
                colorPrimary: "#6C47FF",
                colorBackground: "#202024",
                colorForeground: "#F9FAFB",
                colorMutedForeground: "#A1A1AA",
                colorInput: "#252529",
                colorInputForeground: "#F9FAFB",
                colorBorder: "#3A3A40",
              },
            }}
            signInUrl="/sign-in"
            signUpUrl="/sign-up"
            signInFallbackRedirectUrl="/"
            signUpFallbackRedirectUrl="/"
          >
            {children}
          </ClerkProvider>

          <Toaster theme="dark" />
        </ThemeProvider>
      </body>
    </html>
  );
};

export default RootLayout;
