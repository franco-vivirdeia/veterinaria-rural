import { ResetDemoButton } from '@/components/reset-demo-button';
import { hasShell } from '@/lib/site';

// El pie de todas las rutas: horarios, urgencias y el aviso de demo con su botón de restablecer.
export function SiteFooter() {
  if (!hasShell()) return null;
  return (
    <footer className="on-dark mt-10 rounded-t-[2rem] bg-brand text-white">
      <div className="mx-auto grid max-w-6xl gap-8 px-5 py-8 sm:px-8 md:grid-cols-12 md:py-10">
        <div className="md:col-span-4">
          <p className="font-display text-2xl font-bold leading-tight">Veterinaria La Rural</p>
          <p className="mt-2 text-base leading-7 text-white/85">25 de Mayo, Buenos Aires. Desde 1965.</p>
        </div>
        <div className="md:col-span-5">
          <p className="font-display text-lg font-bold">Horarios del local</p>
          <p className="mt-2 text-base leading-7 text-white/85">
            Pequeños animales: lunes a viernes de 8 a 12:30 y de 16 a 20. Sábados a la mañana.
          </p>
          <p className="mt-3 inline-block rounded-full bg-white/15 px-4 py-1.5 text-base font-medium">
            Urgencias 24 h, los 365 días
          </p>
        </div>
        <div className="md:col-span-3">
          <p className="text-base leading-7 text-white/85">Los datos se guardan en la base de la veterinaria.</p>
          <div className="mt-4">
            <ResetDemoButton />
          </div>
        </div>
      </div>
    </footer>
  );
}
