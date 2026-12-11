async function getSettings(env, readDoc2) {
  const { value } = await readDoc2(env, "settings");
  return { ...SETTINGS_DEFAULT, ...value || {} };
}
__name(getSettings, "getSettings");
__name2(getSettings, "getSettings");
__name22(getSettings, "getSettings");
__name222(getSettings, "getSettings");
__name2222(getSettings, "getSettings");
__name22222(getSettings, "getSettings");
__name222222(getSettings, "getSettings");
__name2222222(getSettings, "getSettings");
__name22222222(getSettings, "getSettings");
__name222222222(getSettings, "getSettings");
__name2222222222(getSettings, "getSettings");
__name22222222222(getSettings, "getSettings");