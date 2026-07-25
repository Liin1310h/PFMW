export function getErrorMessage(error: unknown, fallback: string): string {
  if (typeof error === "object" && error !== null && "response" in error) {
    const response = (
      error as {
        response?: {
          data?:
            | string
            | {
                message?: string;
                Message?: string;
              };
        };
      }
    ).response;

    if (typeof response?.data === "string") {
      return response.data;
    }

    return response?.data?.message ?? response?.data?.Message ?? fallback;
  }

  if (error instanceof Error) {
    return error.message;
  }

  return fallback;
}
