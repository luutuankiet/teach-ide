import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseLink } from '../src/links.ts';

const BASE = 'vscode://luutuankiet.teach-ide/open';

test('a link made by another editor opens here too', () => {
  for (const scheme of ['vscode', 'vscodium', 'vscode-insiders', 'code-oss']) {
    const got = parseLink(`${scheme}://luutuankiet.teach-ide/open?path=%2Fw%2Fex.py&line=3`, BASE);
    assert.equal(got?.path, '/w/ex.py', scheme);
    assert.equal(got?.line, 3);
  }
});

test('any other address, and a path that is not absolute, is refused', () => {
  for (const address of [
    'vscodium://someone.else/open?path=%2Fw%2Fex.py', 'vscodium://luutuankiet.teach-ide/other?path=%2Fw%2Fex.py',
    'luutuankiet.teach-ide/open?path=%2Fw%2Fex.py', '://luutuankiet.teach-ide/open?path=%2Fw%2Fex.py',
    'https://x.example/vscode://luutuankiet.teach-ide/open?path=%2Fw%2Fex.py',
    'vscodium://luutuankiet.teach-ide/open?path=w%2Fex.py', 'vscodium://luutuankiet.teach-ide/open?line=3',
  ]) assert.equal(parseLink(address, BASE), null, address);
});
