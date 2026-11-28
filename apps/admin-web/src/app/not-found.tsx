import { ArrowLeft, SearchX } from 'lucide-react';
import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
      <SearchX className="size-12 text-primary" aria-hidden="true" strokeWidth={1.5} />
      <p className="text-5xl font-bold text-primary">404</p>
      <p className="text-sm text-fg-muted">Không tìm thấy trang · Page not found</p>
      <Link
        href="/dashboard"
        className="inline-flex min-h-11 items-center gap-2 rounded-md border border-line px-4 py-2.5 text-sm font-medium hover:bg-surface-muted"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Dashboard
      </Link>
    </main>
  );
}
