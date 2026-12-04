// Project-owned local and registry check adapter for sign-language-3d.
import { join } from 'node:path';
import { readBaseJson } from './lib/common.mjs';
import { loadExistingPartsContext, verifyPartBundle } from './sign-part.mjs';

export async function runTemplateCheck(submission) {
  const item = readBaseJson(join(submission.root, 'desk/items', `${submission.itemId}.json`), { unsignedIntegers: false });
  const { fingerprints } = loadExistingPartsContext(join(submission.root, 'parts'), submission.itemId);
  return verifyPartBundle({
    itemId: submission.itemId,
    files: submission.files,
    spec: item.spec,
    existingFingerprints: fingerprints,
    bundleSha256: submission.bundleSha256 ?? '',
  });
}
