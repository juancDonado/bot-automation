import { Outlet } from '@tanstack/react-router';
import { Menu, X } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/ui/components/ui/button';
import { cn } from '@/ui/lib/cn';
import { Sidebar } from './sidebar';
import { SubscriptionBanner } from './subscription-banner';

/** Fixed sidebar on desktop; on small screens it slides in from a menu button. */
export function AppLayout() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="min-h-screen md:pl-64">
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 w-64 transition-transform md:translate-x-0',
          menuOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <Sidebar onNavigate={() => setMenuOpen(false)} />
      </aside>
      {menuOpen ? (
        <button
          type="button"
          aria-label="Cerrar menú"
          className="fixed inset-0 z-30 bg-black/60 md:hidden"
          onClick={() => setMenuOpen(false)}
        />
      ) : null}
      <div className="sticky top-0 z-20 flex items-center gap-3 border-b bg-bg/90 px-4 py-3 backdrop-blur md:hidden">
        <Button
          variant="outline"
          size="icon"
          aria-label={menuOpen ? 'Cerrar menú' : 'Abrir menú'}
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? <X className="h-4 w-4" aria-hidden /> : <Menu className="h-4 w-4" aria-hidden />}
        </Button>
        <span className="bg-accent bg-clip-text font-semibold text-transparent">Bot Portal</span>
      </div>
      <SubscriptionBanner />
      <main className="mx-auto w-full max-w-7xl p-4 md:p-8">
        <Outlet />
      </main>
    </div>
  );
}
