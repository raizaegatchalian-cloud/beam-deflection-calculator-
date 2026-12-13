/**
 * BeamStudio — Backend-Managed AI Service Client
 * Communicates strictly with the local backend endpoints (/api/ai-status & /api/ai-chat).
 * The API key is stored exclusively on the backend (.env) and is never exposed in the browser UI.
 */
(function (global) {
  'use strict';

  const BeamStudio = (global.BeamStudio = global.BeamStudio || {});

  function isServedOverHttp() {
    return (
      global.location &&
      (global.location.protocol === 'http:' || global.location.protocol === 'https:')
    );
  }

  /**
   * Check whether the backend AI service is online and configured
   */
  async function checkBackendStatus() {
    if (!isServedOverHttp()) {
      return { configured: false, offlineFileMode: true, provider: 'Backend AI', model: '' };
    }
    try {
      const res = await fetch('/api/ai-status', { method: 'GET', cache: 'no-store' });
      if (!res.ok) return { configured: false, provider: 'Backend AI', model: '' };
      return await res.json();
    } catch (_) {
      return { configured: false, provider: 'Backend AI', model: '' };
    }
  }

  /**
   * Call the secure backend /api/ai-chat endpoint (API key never leaves the backend)
   */
  async function callBackendAI(systemPrompt, messages) {
    if (!isServedOverHttp()) {
      throw new Error(
        'Open the app via Launch_Beam_Studio.bat (http://localhost:8080) so the backend AI service can run.'
      );
    }

    const res = await fetch('/api/ai-chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ systemPrompt, messages })
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.error?.message || `Backend AI error (${res.status})`);
    }
    if (!data?.text) {
      throw new Error('The AI service returned an empty response.');
    }
    return data;
  }

  /**
   * Generate step-by-step derivation (or independent cross-check) via backend AI
   */
  async function generateSolution(sol, method, mode = 'verified') {
    const methodNames = {
      double_integration: 'Double Integration Method (Piecewise Integration of EI·y″ = M(x))',
      moment_area: 'Moment-Area Method (M/EI Diagram Decomposition, Centroids, First & Second Moment-Area Theorems)',
      conjugate_beam: 'Conjugate Beam Method (Support Transformation, Elastic Loading w* = M/EI, Conjugate Shear V* = θ and Moment M* = y)',
      compare: 'All Three Methods (Double Integration, Moment-Area, and Conjugate Beam) with Side-by-Side Comparison'
    };

    const methodTitle = methodNames[method] || methodNames.double_integration;
    const includeTruth = mode !== 'independent';
    const brief = BeamStudio.SolutionBuilder.buildEngineeringBrief(sol, includeTruth);
    const U = sol.units || { length: 'm', force: 'kN', moment: 'kN·m' };
    const deflUnit = sol.display ? sol.display.deflShortUnit : 'mm';

    const systemPrompt =
      'You are a Ph.D. Structural Engineering Professor writing crystal-clear, rigorous, textbook-grade beam deflection solutions. ' +
      'Format all mathematical equations using LaTeX: inline math with $...$ and display equations with $$...$$ on separate lines. ' +
      'Use proper powers of ten ($\\times 10^{-3}$) instead of e-notation. ' +
      'Structure your solution with clean Markdown headings (### Step 1: ..., ### Step 2: ...), bullet lists, and clear engineering units. ' +
      'Never skip algebra steps—show every integral, boundary condition, centroid arm, or conjugate support rule clearly.';

    let userPrompt = '';
    if (mode === 'verified') {
      userPrompt =
        `Produce a complete, step-by-step structural engineering solution using the **${methodTitle}** for the following beam:\n\n` +
        `${brief}\n\n` +
        `Instructions:\n` +
        `1. Show every equilibrium equation, diagram equation, and method-specific step clearly.\n` +
        `2. For Moment-Area, explicitly list each M/EI shape, its area, its centroid distance to the reference point, Theorem 1 (slope change), and Theorem 2 (tangential deviation).\n` +
        `3. For Conjugate Beam, explicitly list the real-to-conjugate support mapping, the elastic load w* = M/EI direction, conjugate equilibrium for reactions, and how V* = θ and M* = y.\n` +
        `4. For Double Integration, show piecewise M(x), first integration EI·y'(x), second integration EI·y(x), boundary conditions solving C1 and C2, and final evaluation.\n` +
        `5. Ensure all final numerical answers match the verified checkpoints above, and conclude with a concise Engineering Insight.`;
    } else {
      userPrompt =
        `Solve the following beam **independently from scratch** using the **${methodTitle}**.\n\n` +
        `${brief}\n\n` +
        `Derive every reaction, shear/moment equation, slope, and deflection step-by-step from first principles.\n` +
        `At the VERY END of your response, include a machine-readable JSON block wrapped in \`\`\`json ... \`\`\` with your independently computed values (deflection in ${deflUnit}):\n` +
        `\`\`\`json\n` +
        `{\n` +
        `  "RA": 0.0,\n` +
        `  "RB": 0.0,\n` +
        `  "max_abs_moment": 0.0,\n` +
        `  "max_abs_deflection": 0.0,\n` +
        `  "max_deflection_x": 0.0\n` +
        `}\n` +
        `\`\`\``;
    }

    const resp = await callBackendAI(systemPrompt, [{ role: 'user', content: userPrompt }]);
    const rawText = resp.text;

    let verification = null;
    if (mode === 'independent') {
      const jsonMatch = rawText.match(/```json\s*([\s\S]*?)```/i);
      if (jsonMatch) {
        try {
          const parsed = JSON.parse(jsonMatch[1]);
          const engineDefl = Math.abs(sol.extrema.deflection.maxSigned * sol.display.deflScale);
          const aiDefl = Math.abs(Number(parsed.max_abs_deflection ?? parsed.max_abs_deflection_mm));
          const deflErrPct = engineDefl > 1e-9 ? (Math.abs(aiDefl - engineDefl) / engineDefl) * 100 : 0;
          verification = {
            parsed,
            engineDefl,
            aiDefl,
            unit: deflUnit,
            deflErrPct,
            matched: isFinite(deflErrPct) && deflErrPct < 2.0
          };
        } catch (_) {}
      }
    }

    return {
      markdown: rawText,
      verification,
      provider: resp.provider || 'Google Gemini',
      model: resp.model || 'Gemini',
      mode
    };
  }

  /**
   * Interactive AI Structural Engineering Tutor follow-up via backend
   * Works both when a beam is solved AND when the user asks general questions on the blank screen!
   */
  async function askTutor(sol, method, history, question) {
    let systemPrompt = '';
    if (sol) {
      const brief = BeamStudio.SolutionBuilder.buildEngineeringBrief(sol, true);
      systemPrompt =
        `You are a friendly, clear Structural Analysis Tutor embedded inside BeamStudio 3D (a statically determinate beam calculator for Double Integration, Moment-Area, and Conjugate Beam methods). ` +
        `The user is currently analyzing the following beam using the "${method}" method:\n\n${brief}\n\n` +
        `Answer their question clearly, concisely, and in easy-to-understand language using LaTeX ($...$ and $$...$$) where helpful.`;
    } else {
      systemPrompt =
        `You are a friendly, clear Structural Analysis Tutor embedded inside BeamStudio 3D (a statically determinate beam deflection, shear, and moment calculator supporting Double Integration, Moment-Area, and Conjugate Beam methods in SI and English units, plus Constant EI mode). ` +
        `The user has not calculated a beam yet. Help answer their question about beam mechanics, formulas, or how to enter inputs in BeamStudio 3D clearly and concisely using LaTeX ($...$ and $$...$$) where helpful.`;
    }

    const msgs = [...history.slice(-8), { role: 'user', content: question }];
    const resp = await callBackendAI(systemPrompt, msgs);
    return resp.text;
  }

  BeamStudio.AIService = {
    checkBackendStatus,
    generateSolution,
    askTutor
  };
})(window);
