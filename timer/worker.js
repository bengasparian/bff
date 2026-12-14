// bfs-timer: starts BFS's GitHub jobs on time. (GitHub's own schedule runs jobs "when it has room", so on a busy day
// hours get skipped; this free Cloudflare Worker asks GitHub to start each job at a set time instead.)
// Setup (Cloudflare dashboard): Workers & Pages > Create > Start with Hello World, name it bfs-timer, paste this code,
// Deploy. Settings > Variables and Secrets > Add > type Secret, name GH_TOKEN (BFS's worker is bff-timer), value: a GitHub fine-grained token
// for the repository bengasparian/bfs with "Actions: Read and write" (nothing else). Settings > Triggers > Cron Triggers >
// add "0,20,40 * * * *". The jobs are staggered so they never wait on each other:
//   :00 every hour   sports.yml  (scores, power ratings, fantasy, UFC, boxing, stories for every sport)
//   :20 every hour   scores.yml  (NFL final scores, box scores, news, betting lines)
//   :40 every 3 hours update.yml (the NFL fantasy engine and the page itself)
const REPO = 'bengasparian/bfs';
function jobsFor(d) {
  const m = d.getUTCMinutes(), h = d.getUTCHours();
  if (m < 10) return ['sports.yml'];
  if (m >= 20 && m < 30) return ['scores.yml'];
  if (m >= 40 && m < 50 && h % 3 === 0) return ['update.yml'];
  return [];
}
async function start(env, file) {
  const r = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${file}/dispatches`, {
    method: 'POST', body: JSON.stringify({ ref: 'main' }),
    headers: { Authorization: `Bearer ${env.GH_TOKEN || env.GITHUB_TOKEN}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'bfs-timer' } });
  return `${file}: ${r.status === 204 ? 'started' : 'GitHub said ' + r.status + ' ' + (await r.text()).slice(0, 120)}`;
}
export default {
  async scheduled(ev, env, ctx) {
    if (!env.GH_TOKEN && !env.GITHUB_TOKEN) { console.log('bfs-timer: add the GH_TOKEN secret'); return; }
    for (const f of jobsFor(new Date(ev.scheduledTime))) console.log(await start(env, f));
  },
  async fetch() {
    return new Response('bfs-timer: alive. It starts BFS jobs on schedule; nothing to see here.', { headers: { 'content-type': 'text/plain' } });
  }
};
