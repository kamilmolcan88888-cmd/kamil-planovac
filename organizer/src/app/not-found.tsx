import Link from "next/link";

// Fallback for requests outside any locale (e.g. unknown file paths). Localized 404 is [locale]/not-found.tsx.
export default function GlobalNotFound() {
  return (
    <html lang="sk">
      <body style={{ fontFamily: "system-ui, sans-serif", padding: 24 }}>
        <h1>404</h1>
        <p>
          <Link href="/">Organizer PRO</Link>
        </p>
      </body>
    </html>
  );
}
