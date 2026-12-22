import { Button } from './Button';

/** `usePaged` sonucuyla: sonraki sayfa varsa düğme. */
export function MoreButton({ q }: { q: { hasNextPage: boolean; isFetchingNextPage: boolean; fetchNextPage: () => unknown } }) {
  if (!q.hasNextPage) return null;
  return (
    <div className="pt-3 text-center">
      <Button loading={q.isFetchingNextPage} onClick={() => void q.fetchNextPage()}>Daha fazla göster</Button>
    </div>
  );
}
