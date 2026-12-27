import { useTranslation } from "../hook/useTranslation";

interface Props {
  /** Dùng bên trong Layout: chỉ vẽ phần nội dung. */
  bare?: boolean;
}

const block = "animate-pulse rounded-lg bg-subtle";

export default function LayoutSkeleton({ bare = false }: Props) {
  const { t } = useTranslation();
  const content = (
    <div className="space-y-4" role="status" aria-label={t.common.loading2}>
      <div className={`h-8 w-48 ${block}`} />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className={`h-64 ${block}`} />
        <div className={`h-64 ${block}`} />
      </div>
      <div className={`h-40 ${block}`} />
    </div>
  );

  if (bare) return content;

  return (
    <div className="flex h-dvh overflow-hidden bg-paper">
      <div className="hidden w-60 shrink-0 border-r border-line bg-surface lg:block" />
      <div className="min-w-0 flex-1">
        <div className="h-14 border-b border-line bg-surface" />
        <div className="mx-auto max-w-7xl p-4 lg:p-6">{content}</div>
      </div>
    </div>
  );
}
