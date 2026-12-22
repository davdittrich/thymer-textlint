// The plugin "Prose (test)": the tests load a bundle into it, and dev.js will too.
const NAME = 'Prose (test)';

/** @param {{ evaluate: Function }} session @param {{ conf: object, code: string, css: string }} bundle */
export const loadPlugin = (session, { conf, code, css }) => session.evaluate(async (conf, code, css) => {
  const { data } = window.proseHelper;
  const plugin = (await data.getAllGlobalPlugins()).find((p) => p.getName() === conf.name) ?? await data.createGlobalPlugin();
  if (!plugin) throw new Error('createGlobalPlugin gave no plugin');
  if (!await plugin.savePlugin(conf, code) || !await plugin.saveCSS(css)) throw new Error('Thymer did not save the plugin');
}, { ...conf, name: NAME }, code, css);

/** @param {{ evaluate: Function }} session */
export const removePlugin = (session) => session.evaluate(async (name) => {
  (await window.proseHelper.data.getAllGlobalPlugins()).find((p) => p.getName() === name)?.trashPlugin();
}, NAME);
