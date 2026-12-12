/** Exclude SDK request bodies, response text, credentials and transcripts. */
export class GnaniSpeechError extends Error {
  constructor(
    service: "Prisma" | "Timbre",
    readonly status?: number,
  ) {
    super(
      service +
        (status === 401 || status === 403
          ? " authentication failed. Check GNANI_API_KEY."
          : status === 429
            ? " rate limited. Slow down requests."
            : status
              ? ` request failed (HTTP ${status}).`
              : " returned invalid data or the connection failed."),
    );
    this.name = "GnaniSpeechError";
  }
}
export function speechFailure(
  service: "Prisma" | "Timbre",
  error: unknown,
  signal: AbortSignal,
): never {
  signal.throwIfAborted();
  const status =
    error && typeof error === "object" && "statusCode" in error ? error.statusCode : undefined;
  throw new GnaniSpeechError(service, typeof status === "number" ? status : undefined);
}
