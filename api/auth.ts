/** Canonical account authentication is handled by the persistent Render backend.
 * Do not issue competing IDs or bearer tokens from ephemeral serverless files. */
export default function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.method === 'OPTIONS') return res.status(204).end();
  return res.status(410).json({ error: 'Please use the app sign-in page to authenticate with the account service.' });
}
