'use strict';

const crypto = require('node:crypto');

function validateIssueSummary(input) {
  if (typeof input !== 'string') return { ok: false, reason: 'Summary is not a string.' };
  const summary = input.normalize('NFC').replace(/[\t\r\n ]+/g, ' ').trim();
  if (!summary) return { ok: false, reason: 'Summary is empty.' };
  if (summary.length > 600) return { ok: false, reason: 'Summary exceeds 600 characters.' };
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/u.test(summary)) {
    return { ok: false, reason: 'Summary contains control, zero-width or bidirectional formatting characters.' };
  }
  const markdownMarkup = /<[^>]*>|!?(?:\[[^\]]*\]\([^)]*\))|https?:\/\/|www\.|@[A-Za-z0-9_-]+|\x60|^#{1,6}\s|^>\s|^(?:[-+*]|\d+\.)\s/mu;
  const markdownEmphasis = /(?:^|[\s([{])\*{1,2}\S[\s\S]*?\S\*{1,2}(?=$|[\s)\]},.!?;:])|(?:^|[\s([{])_{1,2}\S[\s\S]*?\S_{1,2}(?=$|[\s)\]},.!?;:])|~~\S[\s\S]*?\S~~/u;
  if (markdownMarkup.test(summary) || markdownEmphasis.test(summary)) {
    return { ok: false, reason: 'Summary contains markup, links or mentions.' };
  }
  if (/(?:gh[pousr]_[A-Za-z0-9]{20,}|sk-[A-Za-z0-9_-]{20,}|AKIA[0-9A-Z]{16}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)/u.test(summary)) {
    return { ok: false, reason: 'Summary resembles a credential or private key.' };
  }
  return { ok: true, summary };
}

module.exports = { validateIssueSummary };

if (require.main === module) {
  const result = validateIssueSummary(process.env.RESPONSE);
  if (!result.ok) {
    // Deliberately do not print model output or rejected content to workflow logs.
    process.stderr.write('Issue summary rejected: ' + result.reason + '\n');
    process.exitCode = 1;
  } else if (process.env.GITHUB_OUTPUT) {
    const delimiter = 'CURIOID_SUMMARY_' + crypto.randomUUID().replace(/-/g, '');
    if (result.summary.includes(delimiter)) {
      process.stderr.write('Issue summary rejected: output delimiter collision.\n');
      process.exitCode = 1;
    } else {
      require('node:fs').appendFileSync(process.env.GITHUB_OUTPUT, 'summary<<' + delimiter + '\n' + result.summary + '\n' + delimiter + '\n', 'utf8');
    }
  } else {
    process.stdout.write(result.summary + '\n');
  }
}
