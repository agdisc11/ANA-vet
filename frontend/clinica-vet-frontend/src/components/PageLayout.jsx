// ─────────────────────────────────────────────────────────────
// PageLayout — Envoltorio estándar de página con padding y ancho máximo.
// Úsalo para envolver el contenido de cualquier página dentro de AppShell.
// ─────────────────────────────────────────────────────────────
function PageLayout({ children }) {
  return <div className="w-full max-w-7xl mx-auto px-5 py-6 sm:px-8 sm:py-8">{children}</div>;
}

export default PageLayout;
