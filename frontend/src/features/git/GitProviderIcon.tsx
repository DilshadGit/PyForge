interface GitProviderIconProps {
  provider: "github" | "gitlab";
  className?: string;
}

export function GitProviderIcon({ provider, className = "h-3.5 w-3.5" }: GitProviderIconProps) {
  if (provider === "github") {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
        <path d="M12 1.5a10.5 10.5 0 0 0-3.32 20.46c.53.1.72-.23.72-.5v-1.76c-2.92.63-3.54-1.4-3.54-1.4-.48-1.2-1.17-1.52-1.17-1.52-.95-.65.07-.64.07-.64 1.05.07 1.6 1.08 1.6 1.08.94 1.6 2.46 1.14 3.06.87.1-.68.37-1.14.67-1.4-2.33-.27-4.78-1.17-4.78-5.19 0-1.15.41-2.08 1.08-2.82-.11-.27-.47-1.33.1-2.78 0 0 .88-.28 2.89 1.08a10 10 0 0 1 5.26 0c2.01-1.36 2.89-1.08 2.89-1.08.57 1.45.21 2.51.1 2.78.67.74 1.08 1.67 1.08 2.82 0 4.03-2.45 4.92-4.79 5.18.38.33.72.97.72 1.96v2.9c0 .28.19.61.73.5A10.5 10.5 0 0 0 12 1.5Z" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="m22.65 14.39-1.26-3.88a.74.74 0 0 0-.04-.1l-2.16-6.64a.56.56 0 0 0-1.07 0l-2.12 6.53H7.99L5.87 3.77a.56.56 0 0 0-1.07 0L2.64 10.4a.7.7 0 0 0-.04.1L1.35 14.4a1.12 1.12 0 0 0 .4 1.25L12 22.9l10.25-7.25a1.12 1.12 0 0 0 .4-1.26Z" />
    </svg>
  );
}
