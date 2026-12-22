// Offline owner evidence only. Never reconstruct the client's result from a meter or a billable flag.
export function clientConfirmsTrust(read, attempt) {
  const r = attempt.client_result;
  if (!r || attempt.http !== 200 || r.interface !== read.interface
    || r.valid_envelope !== true || r.product_object !== true || read.product_present !== true
    || !Number.isFinite(r.confidence) || r.confidence < 0.7 || r.confidence > 1 || r.confidence !== read.confidence
    || typeof r.calibration_version !== 'string' || !r.calibration_version.trim()
    || r.calibration_version !== read.calibration_version || read.failure_reason !== null) return false;
  // A successful HTTP exchange can still carry a tool error or only text.
  if (r.interface === 'mcp') return r.is_error === false && r.structured === true;
  return r.interface === 'api' && !('is_error' in r) && !('structured' in r);
}
