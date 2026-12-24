// A planted file: it reaches the Worker and sets no user agent, so the lint must catch it.
const r = await fetch('https://aethon-dl.aethongroup.workers.dev/version/cortex/mac');
export default r;
