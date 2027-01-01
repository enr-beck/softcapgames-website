import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../deploy/upload-summary.sh', import.meta.url));
const summary = (input, seconds = '3') => spawnSync('bash', [script, seconds], { input, encoding: 'utf8' });
const stats = ({ files, deleted = '0', sent, bytes }) => `
Number of files: ${files}
Number of created files: 0
Number of deleted files: ${deleted}
Number of regular files transferred: ${sent}
Total file size: 20,186,366 bytes
Total transferred file size: 570 bytes
Total bytes sent: ${bytes}
Total bytes received: 1,234
`;

test('the summary names the files, the size and the time of an upload', () => {
  assert.equal(
    summary(stats({ files: '1,450 (reg: 1,405, dir: 45)', deleted: '1 (reg: 1)', sent: '2', bytes: '19,976' })).stdout,
    'Uploaded: 2 of 1405 files, 1 deleted, 20 KB in 3 s\n',
  );
  assert.equal(
    summary(stats({ files: '405 (reg: 405)', sent: '405', bytes: '18,703,093' }), '160').stdout,
    'Uploaded: 405 of 405 files, 0 deleted, 18.7 MB in 160 s\n',
  );
});

test('without statistics, the summary fails instead of claiming an empty upload', () => {
  assert.notEqual(summary('').status, 0);
});
