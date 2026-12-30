import { readFileSync } from 'node:fs';
export default { define: { __VERSION__: JSON.stringify(JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version) } };
