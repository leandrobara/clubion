export function appUrl() {
  const domain = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return new URL(
    process.env.APP_URL || (domain ? `https://${domain}` : "http://localhost:3000"),
  );
}
