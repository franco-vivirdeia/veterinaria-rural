import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { Roboto, Roboto_Slab } from 'next/font/google';

import { FleetBoot } from '@/components/fleet-boot';
import { DevBanner } from '@/components/dev-banner';
import { SiteFooter } from '@/components/site-footer';
import { SiteHeader } from '@/components/site-header';
import { siteUrl } from '@/lib/seo';
import { site } from '@/lib/site';

import './globals.css';

export const dynamic = 'force-dynamic';

// Every page's <title> is `<its metadata.title> · <site name>`; canonical URLs and social images resolve on siteUrl().
export async function generateMetadata(): Promise<Metadata> {
  return {
    metadataBase: new URL(await siteUrl()),
    title: { default: site.name, template: `%s · ${site.name}` },
    description: site.description,
    // the logo, else the name's initials on the brand colour (src/app/site-icon.svg): every site has an icon
    icons: { icon: site.logo || '/site-icon.svg' },
  };
}

// Roboto Slab para títulos (serif de pizarrón, pesado), Roboto para el texto.
const heading = Roboto_Slab({
  subsets: ['latin'],
  variable: '--font-heading',
  weight: ['500', '700', '900'],
});
const body = Roboto({ subsets: ['latin'], variable: '--font-body', weight: ['400', '500', '700', '900'] });
const fonts = `${heading.variable} ${body.variable}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html className={fonts} lang="es">
      <body className="flex min-h-dvh flex-col bg-bone font-sans text-ink antialiased">
        <a
          className="absolute left-2 top-2 z-50 -translate-y-24 border-2 border-line bg-white px-4 py-3 font-bold focus:translate-y-0"
          href="#contenido"
        >
          Saltar al contenido
        </a>
        <SiteHeader />
        <div className="flex-1" id="contenido" tabIndex={-1}>
          <FleetBoot apiKey={process.env.SUPABASE_PUBLISHABLE_KEY ?? ''} url={process.env.SUPABASE_URL ?? ''}>
            {children}
          </FleetBoot>
        </div>
        <SiteFooter />
        <DevBanner />
      </body>
    </html>
  );
}
