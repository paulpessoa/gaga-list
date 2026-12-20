import type { Metadata, Viewport } from "next"
import { Inter } from "next/font/google"
import "./globals.css"
import "leaflet/dist/leaflet.css"
import Providers from "./providers"
import Script from "next/script"
import { NavigationWrapper } from "@/components/navigation-wrapper"

/**
 * Inter é a fonte oficial do Design System GagaList Pro.
 * Carregamento otimizado via next/font para zero layout shift.
 */
const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap"
})

export const metadata: Metadata = {
  metadataBase: new URL("https://gaga-list.vercel.app"),
  title: "Lista de compras compartilhada em tempo real | GagaList",
  description:
    "Crie listas de compras, compartilhe com a família e veja cada item marcado na hora, no celular de todo mundo. Grátis para começar.",
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    locale: "pt_BR",
    siteName: "GagaList",
    url: "/",
    title: "GagaList: lista de compras compartilhada em tempo real",
    description:
      "Crie a lista, convide a família e veja cada item marcado na hora. Grátis para começar.",
    images: [{ url: "/icons/icon-512x512.png", width: 1024, height: 1024, alt: "GagaList" }]
  },
  twitter: {
    card: "summary",
    title: "GagaList: lista de compras compartilhada em tempo real",
    description: "Crie a lista, convide a família e veja cada item marcado na hora."
  },
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "GagaList"
  },
  icons: {
    icon: "/favicon.png",
    apple: "/icons/icon-192x192.png"
  }
}

export const viewport: Viewport = {
  themeColor: "#131313", // Obsidian — base do Design System GagaList Pro
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover"
}

export default function RootLayout({
  children
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="pt-BR" className="dark" suppressHydrationWarning>
      <head>
        {/*
          Script crítico: garante dark mode desde o primeiro render.
          O GagaList Pro é dark-first por design — sem flash de tema.
        */}
        <script
          dangerouslySetInnerHTML={{
            __html: `document.documentElement.classList.add('dark');`
          }}
        />
        {/* Microsoft Clarity — só carrega se NEXT_PUBLIC_CLARITY_ID estiver definido */}
        {process.env.NEXT_PUBLIC_CLARITY_ID && (
          <Script id="microsoft-clarity" strategy="afterInteractive">
            {`
              (function(c,l,a,r,i,t,y){
                  c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
                  t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
                  y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
              })(window, document, "clarity", "script", "${process.env.NEXT_PUBLIC_CLARITY_ID}");
            `}
          </Script>
        )}
      </head>
      <body
        className={`
          ${inter.variable}
          font-[family-name:var(--font-inter)]
          bg-[#131313] text-[#e5e2e1]
          min-h-screen antialiased
          selection:bg-[#53E076]/20 selection:text-[#53E076]
          pb-20 md:pb-0
        `}
      >
        <Providers>
          {children}
          <NavigationWrapper />
        </Providers>
      </body>
    </html>
  )
}
