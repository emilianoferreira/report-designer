// Preload before the test entry point so even static ESM imports are checked.
const { registerHooks } = require('node:module');
if (typeof registerHooks !== 'function') throw new Error('test:mysql requiere Node 22 desde 22.15.0 (module.registerHooks).');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const server = pathToFileURL(path.resolve(__dirname, '../../server') + path.sep).href;

registerHooks({
  resolve(specifier, context, next) {
    const resolved = next(specifier, context);
    if (resolved.url.startsWith(server) ||
        /\/node_modules\/(?:embedded-postgres|pg|@nestjs|typeorm)\//.test(resolved.url)) {
      throw new Error('MySQL tests cannot load ' + resolved.url);
    }
    return resolved;
  }
});
