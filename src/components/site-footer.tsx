import { ResetDemoButton } from '@/components/reset-demo-button';
import { hasShell } from '@/lib/site';

// El pie de todas las rutas: horarios, urgencias y el aviso de demo con su botón de restablecer.
export function SiteFooter() {
  if (!hasShell()) return null;
  return (
    <footer className="on-dark border-t-4 border-line bg-brand text-white">
      <div className="mx-auto grid max-w-7xl gap-0 md:grid-cols-12">
        <div className="border-b-2 border-white/40 p-4 sm:p-6 md:col-span-4 md:border-b-0 md:border-r-2">
          <p className="font-display text-3xl font-black leading-none">Veterinaria La Rural</p>
          <p className="mt-2 text-lg">25 de Mayo, Buenos Aires. Desde 1965.</p>
        </div>
        <div className="border-b-2 border-white/40 p-4 sm:p-6 md:col-span-5 md:border-b-0 md:border-r-2">
          <p className="font-display text-xl font-bold">Horarios del local</p>
          <p className="mt-2 text-lg leading-7">
            Pequeños animales: lunes a viernes de 8 a 12:30 y de 16 a 20. Sábados a la mañana.
          </p>
          <p className="mt-3 inline-block border-2 border-white px-3 py-1 text-lg font-bold">
            Urgencias 24 h, los 365 días
          </p>
        </div>
        <div className="p-4 sm:p-6 md:col-span-3">
          <p className="text-lg leading-7">Demo con datos de ejemplo guardados en este navegador.</p>
          <div className="mt-4">
            <ResetDemoButton />
          </div>
        </div>
      </div>
    </footer>
  );
}
