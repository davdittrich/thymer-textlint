// The plugin "Prose (test)": the tests load a bundle into it, and dev.js will too. Also the reload of the page.
const NAME = 'Prose (test)';

/**
 * Loads the bundle and gives the ID of the plugin.
 * @param {{ evaluate: Function }} session @param {{ conf: object, code: string, css: string }} bundle
 */
export const loadPlugin = (session, { conf, code, css }) => session.evaluate(async (conf, code, css) => {
  const { data, ws } = window.proseHelper;
  const key = `thymer-prose-live:${ws}:plugin`;
  // Thymer does not list a trashed plugin. It finds it by its ID until the app restarts.
  const plugin = data.getPluginByGuid(localStorage.getItem(key))
    ?? (await data.getAllGlobalPlugins()).find((p) => p.getName() === conf.name) ?? await data.createGlobalPlugin();
  if (!plugin) throw new Error('createGlobalPlugin gave no plugin');
  const guid = plugin.getGuid();
  localStorage.setItem(key, guid);
  plugin.untrashPlugin();
  // An object from before savePlugin still has the old configuration, and its saveCSS puts that back.
  if (!await plugin.savePlugin(conf, code) || !await data.getPluginByGuid(guid).saveCSS(css)) throw new Error('Thymer did not save the plugin');
  return guid;
}, { ...conf, name: NAME }, code, css);

/** Empties the plugin before it goes to the trash, so no old bundle stays in the workspace. @param {{ evaluate: Function }} session */
export const removePlugin = (session) => session.evaluate(async (name) => {
  const { data } = window.proseHelper;
  for (const plugin of (await data.getAllGlobalPlugins()).filter((p) => p.getName() === name)) {
    const saved = await plugin.savePlugin({ ver: 1, name, icon: 'ti-flask', custom: {} }, 'class Plugin extends AppPlugin {}')
      && await data.getPluginByGuid(plugin.getGuid()).saveCSS('');
    data.getPluginByGuid(plugin.getGuid()).trashPlugin();
    if (!saved) throw new Error('Thymer did not empty the plugin');
  }
}, NAME);

/**
 * Runs in the page. Loads the page again if Thymer has saved its changes, and gives whether it does. Until then, Thymer
 * refuses to leave the page: the desktop app drops the reload without a message, and a browser asks the user.
 */
export const reloadPage = () => {
  const saved = window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
  if (saved) {
    window.proseOld = true;
    setTimeout(() => location.reload());
  }
  return saved;
};
