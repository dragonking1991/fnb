import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="text-5xl font-bold text-primary">404</p>
      <p className="text-sm text-fg-muted">Không tìm thấy trang · Page not found</p>
      <Link
        href="/dashboard"
        className="min-h-11 rounded-md border border-line px-4 py-2.5 text-sm font-medium hover:bg-surface-muted"
      >
        ← Dashboard
      </Link>
    </main>
  );
}
