import fs from 'node:fs';
import path from 'node:path';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const appRoot = fileURLToPath(new URL('../../', import.meta.url));
const aliases = { '@/': 'web/src/', '@engine/': 'engine/', '@story-markdown/': 'shared/story-markdown/' };

registerHooks({
  resolve(specifier, context, nextResolve) {
    const alias = Object.keys(aliases).find((prefix) => specifier.startsWith(prefix));
    if (alias) {
      const target = path.join(appRoot, aliases[alias], specifier.slice(alias.length));
      const resolved = ['', '.ts', '.mjs'].map((extension) => target + extension).find((file) => fs.existsSync(file));
      if (!resolved) throw new Error(`Cannot resolve ${specifier}`);
      return { url: pathToFileURL(resolved).href, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.endsWith('.ts') && url.startsWith(pathToFileURL(appRoot).href)) {
      const source = stripTypeScriptTypes(fs.readFileSync(fileURLToPath(url), 'utf8'), { mode: 'transform', sourceUrl: url });
      return { format: 'module', source, shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});
