interface Props {
  size?: number;
}

/** Ba cột ô ly, dùng chung cho sidebar, đăng nhập và favicon (public/icon.svg). */
export default function Logo({ size = 32 }: Props) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="7" className="fill-primary" />
      <path
        d="M7 19h5v6H7zM13.500 13h5v12h-5zM20 7h5v18h-5z"
        className="fill-on-primary"
      />
    </svg>
  );
}
