import type { Role } from '@/lib/fleet/types';

// The app's name and header links, in one place: the header, the footer and every page title read them.
export const site = {
  name: 'La Rural · Flota',
  description:
    'Planificación de flota de Veterinaria La Rural: camionetas, equipos portátiles y salidas a campo. Demo con datos de ejemplo.',
  /** The logo image's URL (the user's file): the header, the footer and the browser icon show it. Empty: the name alone. */
  logo: '',
  /**
   * The app has user accounts: turns on the built-in pages /login, /register, /forgot-password, /verify-email and
   * /account (404 while `false`), and the header shows Sign in / Get started (or Sign out). Set it when the app needs
   * sign-in.
   */
  accounts: false,
  /** Sign-up confirms the e-mail with an 8-digit code before the first sign-in. Only when the owner asks for it. */
  verifyEmail: false,
  /** Staff/members-only app (nothing public): signed-out pages show only the brand; `npm run check` refuses data there. */
  staffOnly: false,
  /**
   * Totalum's bot check on sign-up and sign-in (live site only; invisible to normal visitors). Set `false` only when
   * the owner asks; the lockout and rate limits stay on either way.
   */
  captcha: true,
  /**
   * Paid built-in calls (AI, web, browser, screenshots) one visitor may cause per minute, counted by Totalum per visitor
   * IP on the preview and the live site; over it the call is refused `429 RATE_LIMIT_EXCEEDED`. Raise it only when the
   * owner asks (each call spends their credits); 1–10,000.
   */
  paidCallsPerVisitorPerMinute: 20,
  /** The owner's and staff's addresses for admin pages: one counts only once its account verified the e-mail (`isAdmin`, `@/lib/admin`). */
  admins: [] as string[],
  /**
   * Links de la herramienta, en el orden en que se muestran. `roles` dice quién los ve (se filtra en el cliente, según
   * la persona elegida en el selector "Ingresar como…").
   */
  nav: [
    { href: '/panel', label: 'Panel', roles: ['admin'] },
    { href: '/mis-salidas', label: 'Mis salidas', roles: ['vet'] },
    { href: '/calendario', label: 'Calendario', roles: ['admin', 'mostrador', 'vet'] },
    { href: '/nueva-salida', label: 'Nueva salida', roles: ['admin', 'mostrador', 'vet'] },
    { href: '/urgencias', label: 'Urgencias', roles: ['admin', 'mostrador'] },
    { href: '/vehiculos', label: 'Vehículos', roles: ['admin', 'mostrador', 'vet'] },
    { href: '/mantenimientos', label: 'Mantenimientos', roles: ['admin'] },
    { href: '/equipos', label: 'Equipos', roles: ['admin', 'mostrador', 'vet'] },
    { href: '/establecimientos', label: 'Establecimientos', roles: ['admin', 'mostrador'] },
    { href: '/caminos', label: 'Caminos', roles: ['admin', 'mostrador'] },
    { href: '/cierre-mensual', label: 'Cierre mensual', roles: ['admin'] },
    { href: '/planes', label: 'Planes', roles: ['admin', 'mostrador'] },
    { href: '/excepciones', label: 'Excepciones', roles: ['admin', 'mostrador'] },
    { href: '/historial', label: 'Historial', roles: ['admin'] },
    { href: '/etapas', label: 'Etapas', roles: ['admin', 'mostrador', 'vet'] },
  ] as { href: string; label: string; roles: Role[] }[],
  /** Sin cuentas reales: el rol es simulado (selector del header). */
  appNav: [] as { href: string; label: string }[],
};

/** The header and footer appear once the app has something to put in them: links or accounts (a one-page "hello" has neither). */
export const hasShell = () => site.accounts || site.nav.length > 0;
