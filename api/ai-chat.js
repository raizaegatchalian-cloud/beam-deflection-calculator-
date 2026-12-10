/**
 * Vercel Serverless Function: POST /api/ai-chat
 * Secure backend proxy to Google Gemini using process.env.GEMINI_API_KEY.
 * Keeps the API key strictly on the server and hidden from the frontend.
 */
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    return res.status(405).json({ error: { message: 'Method not allowed. Use POST.' } });
  }

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  const model = (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').trim();

  if (!apiKey) {
    return res.status(500).json({
      error: { message: 'Backend GEMINI_API_KEY is not configured in Vercel Environment Variables.' }
    });
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    const systemPrompt = String(body.systemPrompt || '');
    const messages = Array.isArray(body.messages) ? body.messages : [];

    const contents = messages.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(m.content || '') }]
    }));

    const geminiPayload = {
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents,
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 4096
      }
    };

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const upstream = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(geminiPayload)
    });

    const data = await upstream.json();
    if (!upstream.ok) {
      return res.status(upstream.status).json({
        error: { message: data?.error?.message || `Gemini API error (${upstream.status})` }
      });
    }

    const parts = data?.candidates?.[0]?.content?.parts || [];
    const text = parts.map((p) => p.text || '').join('');
    if (!text) {
      return res.status(502).json({ error: { message: 'Gemini returned an empty response.' } });
    }

    return res.status(200).json({
      text,
      provider: 'Google Gemini',
      model
    });
  } catch (err) {
    return res.status(500).json({
      error: { message: err?.message || 'Unexpected backend AI error.' }
    });
  }
};
