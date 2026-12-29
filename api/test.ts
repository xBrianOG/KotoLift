// The old unauthenticated diagnostics endpoint could invoke a paid AI request.
// Production health is available at /api/health without contacting a provider.
export default function handler(_req: unknown, res: any) {
  res.setHeader('Cache-Control', 'no-store');
  return res.status(410).json({ error: 'Diagnostics unavailable' });
}
