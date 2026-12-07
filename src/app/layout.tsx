import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { Roboto, Roboto_Slab } from 'next/font/google';

import { AppShell } from '@/components/app-shell';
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

// Roboto Slab para títulos, Roboto para el texto.
const heading = Roboto_Slab({
  subsets: ['latin'],
  variable: '--font-heading',
  weight: ['500', '600', '700'],
});
const body = Roboto({ subsets: ['latin'], variable: '--font-body', weight: ['400', '500', '700'] });
const fonts = `${heading.variable} ${body.variable}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html className={fonts} lang="es">
      <body className="min-h-dvh bg-bone font-sans text-ink antialiased">
        <a
          className="absolute left-2 top-2 z-50 -translate-y-24 rounded-xl bg-white px-4 py-3 font-medium shadow-lift focus:translate-y-0"
          href="#contenido"
        >
          Saltar al contenido
        </a>
        <AppShell footer={<SiteFooter />} header={<SiteHeader />}>
          <FleetBoot apiKey={process.env.SUPABASE_PUBLISHABLE_KEY ?? ''} url={process.env.SUPABASE_URL ?? ''}>
            {children}
          </FleetBoot>
        </AppShell>
        <DevBanner />
      </body>
    </html>
  );
}
