/**
 * Origin của API .NET, ví dụ "https://api.example.com".
 * Để trống (mặc định) thì gọi cùng origin: Vite proxy khi dev,
 * nginx proxy khi chạy Docker.
 */
export const API_ORIGIN = (import.meta.env.VITE_API_ORIGIN ?? "").replace(
  /\/+$/,
  "",
);
