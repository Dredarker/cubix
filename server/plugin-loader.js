const fs = require("fs");
const path = require("path");
const Module = require("module");

const PLUGINS_DIR = path.join(__dirname, "plugins");

/**
 * Loads trusted server-side JavaScript plugins from server/plugins.
 * A .cbp file is executable Node.js code, not a security sandbox.
 */
async function loadPlugins(pluginNames, api) {
  if (!Array.isArray(pluginNames)) {
    throw new TypeError("config.plugins must be an array of .cbp filenames");
  }

  fs.mkdirSync(PLUGINS_DIR, { recursive: true });
  const loaded = [];

  for (const entry of pluginNames) {
    if (typeof entry !== "string" || !entry.trim()) {
      console.error("[Plugins] Skipping invalid plugin entry:", entry);
      continue;
    }

    const filename = entry.trim();
    if (path.basename(filename) !== filename || path.extname(filename) !== ".cbp") {
      console.error(`[Plugins] Rejected invalid plugin filename: ${filename}`);
      continue;
    }

    const filePath = path.resolve(PLUGINS_DIR, filename);
    if (!filePath.startsWith(PLUGINS_DIR + path.sep)) {
      console.error(`[Plugins] Rejected plugin path: ${filename}`);
      continue;
    }

    try {
      if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
        console.error(`[Plugins] Plugin not found: ${filename}`);
        continue;
      }

      const pluginModule = new Module(filePath, module);
      pluginModule.filename = filePath;
      pluginModule.paths = Module._nodeModulePaths(path.dirname(filePath));
      pluginModule._compile(fs.readFileSync(filePath, "utf8"), filePath);

      const exported = pluginModule.exports;
      if (typeof exported === "function") {
        await exported(api);
      } else if (exported && typeof exported.init === "function") {
        await exported.init(api);
      }

      loaded.push(filename);
      console.log(`[Plugins] Loaded: ${filename}`);
    } catch (error) {
      console.error(`[Plugins] Failed to load ${filename}:`, error);
    }
  }

  return loaded;
}

module.exports = { loadPlugins, PLUGINS_DIR };
