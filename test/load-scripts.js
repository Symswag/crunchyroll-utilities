// Charge des scripts classiques de l'extension dans un contexte isolé
// et retourne les objets globaux demandés.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');

module.exports = function loadScripts(files, exportNames, globals = {}) {
    const context = vm.createContext({ console, ...globals });
    const exportLine = `\n;globalThis.__exports = { ${exportNames.join(', ')} };`;
    const source = files.map((file) => fs.readFileSync(path.join(ROOT, file), 'utf8')).join('\n') + exportLine;
    vm.runInContext(source, context, { filename: files.join('+') });
    return context.__exports;
};
