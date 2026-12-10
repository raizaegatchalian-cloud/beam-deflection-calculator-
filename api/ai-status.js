/**
 * Vercel Serverless Function: GET /api/ai-status
 * Reports whether the backend GEMINI_API_KEY environment variable is configured.
 * Never exposes the API key to the browser.
 */
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const configured = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim());
  const model = (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim();
  return res.status(200).json({
    configured,
    provider: 'Google Gemini',
    model
  });
};
