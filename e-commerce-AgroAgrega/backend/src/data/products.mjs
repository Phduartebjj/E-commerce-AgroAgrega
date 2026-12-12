import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(new URL('../../../package.json', import.meta.url));
const typescript = require('typescript');
const productsFile = fileURLToPath(
  new URL('../../../src/app/core/data/products.ts', import.meta.url),
);

function loadTypeScriptModule(filename) {
  const source = readFileSync(filename, 'utf8');
  const { outputText } = typescript.transpileModule(source, {
    compilerOptions: {
      module: typescript.ModuleKind.CommonJS,
      target: typescript.ScriptTarget.ES2022,
    },
  });
  const module = { exports: {} };
  const localRequire = (specifier) => {
    if (specifier === './additional-products') {
      return loadTypeScriptModule(path.join(path.dirname(filename), 'additional-products.ts'));
    }

    throw new Error(`Unsupported catalog data import: ${specifier}`);
  };

  new Function('require', 'module', 'exports', outputText)(localRequire, module, module.exports);
  return module.exports;
}

export const products = loadTypeScriptModule(productsFile).productsItems;
