const { readFileSync } = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');

function constants(path, globals = {}) {
  const code = ts.transpileModule(readFileSync(path, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, ...globals }, { timeout: 1000 });
  return exports;
}
module.exports = { constants };
