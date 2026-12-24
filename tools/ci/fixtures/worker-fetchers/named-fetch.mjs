// A planted file: it reaches the Worker and names itself, so the lint must pass it.
const r = await fetch('https://aethon-dl.aethongroup.workers.dev/version/cortex/mac', { headers: { 'user-agent': 'aethon-fixture/1' } });
export default r;
