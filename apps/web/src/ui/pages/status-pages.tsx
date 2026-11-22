import { Link, useRouter } from '@tanstack/react-router';
import { Button } from '@/ui/components/ui/button';

function StatusPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="grid min-h-[50vh] place-items-center p-6 text-center">
      <div className="grid max-w-md gap-3">
        <h1 className="text-2xl font-semibold">{title}</h1>
        {children}
      </div>
    </div>
  );
}

const homeLink = (
  <Link to="/" className="text-sm text-info underline-offset-4 hover:underline">
    Volver al inicio
  </Link>
);

export function ForbiddenPage() {
  return (
    <StatusPage title="No tenés acceso a esta sección">
      <p className="text-sm text-muted-foreground">Si creés que deberías verla, pedile acceso al administrador.</p>
      {homeLink}
    </StatusPage>
  );
}

export function NotFoundPage() {
  return (
    <StatusPage title="No encontramos esa página">
      <p className="text-sm text-muted-foreground">Puede que el enlace esté mal o que ya no exista.</p>
      {homeLink}
    </StatusPage>
  );
}

export function ErrorPage() {
  const router = useRouter();
  return (
    <StatusPage title="Algo salió mal">
      <p className="text-sm text-muted-foreground">No pudimos mostrar esta pantalla. Probá de nuevo.</p>
      <div>
        <Button variant="outline" onClick={() => void router.invalidate()}>
          Reintentar
        </Button>
      </div>
    </StatusPage>
  );
}
