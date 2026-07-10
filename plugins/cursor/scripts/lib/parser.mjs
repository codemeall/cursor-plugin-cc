export function parseCursorResult(stdout, stderr = '') {
  const trimmed = String(stdout || '').trim();
  if (!trimmed) {
    return {
      ok: false,
      result: '',
      sessionId: null,
      durationMs: null,
      requestId: null,
      raw: '',
      parseError: stderr.trim() || 'Cursor Agent returned no JSON output.'
    };
  }

  try {
    const parsed = JSON.parse(trimmed);
    return {
      ok: parsed.type === 'result' && parsed.subtype === 'success' && parsed.is_error !== true,
      result: typeof parsed.result === 'string' ? parsed.result : '',
      sessionId: typeof parsed.session_id === 'string' ? parsed.session_id : null,
      durationMs: Number.isFinite(parsed.duration_ms) ? parsed.duration_ms : null,
      requestId: typeof parsed.request_id === 'string' ? parsed.request_id : null,
      raw: trimmed,
      parseError: null
    };
  } catch (error) {
    return {
      ok: false,
      result: trimmed,
      sessionId: null,
      durationMs: null,
      requestId: null,
      raw: trimmed,
      parseError: `Invalid Cursor Agent JSON: ${error.message}`
    };
  }
}

export function extractPatch(output) {
  const fenced = [];
  const fencePattern = /```(?:diff|patch)\n([\s\S]*?)```/gi;
  let match;
  while ((match = fencePattern.exec(output))) {
    if (looksLikePatch(match[1])) fenced.push(match[1].trim());
  }
  if (fenced.length > 0) return fenced.join('\n\n');

  const lines = String(output || '').split('\n');
  const start = lines.findIndex((line) => line.startsWith('diff --git ') || line.startsWith('--- '));
  if (start === -1) return '';
  const patch = lines.slice(start).join('\n').trim();
  return looksLikePatch(patch) ? patch : '';
}

export function looksLikePatch(value) {
  return /(^diff --git |^--- |\n\+\+\+ |\n@@ )/m.test(value);
}
