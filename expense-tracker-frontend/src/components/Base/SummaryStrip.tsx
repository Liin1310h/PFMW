interface Props {
  items: { label: string; value: string | number; danger?: boolean }[];
}

/** Dải số liệu tóm tắt: hàng dọc trên điện thoại, hàng ngang từ sm. */
export default function SummaryStrip({ items }: Props) {
  return (
    <dl className="flex flex-col gap-2 border-y border-line py-4 first:border-t-0 first:pt-0 sm:flex-row sm:gap-6">
      {items.map((item) => (
        <div
          key={item.label}
          className="flex min-w-0 flex-1 items-baseline justify-between gap-3 sm:block"
        >
          <dt className="text-sm text-muted">{item.label}</dt>
          <dd
            className={`text-lg font-semibold ${item.danger ? "text-danger" : ""}`}
          >
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
