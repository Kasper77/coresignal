import type {
  ArticleBriefingStoryboard,
  BriefingScene,
} from '@coresignal/domain';
interface Response {
  response?: { id?: string; status?: string; url?: string; duration?: number };
}
function esc(s: string) {
  return s
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
function clip(scene: BriefingScene) {
  const accent = { blue: '#3158B7', mint: '#61D4B5', amber: '#E7B35C' }[
    scene.accent
  ];
  const visual = {
    nodes: 'CONNECTED SYSTEM',
    flow: 'END-TO-END FLOW',
    comparison: 'BEFORE / AFTER',
    metric: 'MEASURE THE SIGNAL',
  }[scene.visual];
  const html = `<!doctype html><html><head><style>
 *{box-sizing:border-box}body{margin:0;width:1920px;height:1080px;background:#101A29;color:#F4F2EC;font-family:Arial,sans-serif;overflow:hidden}
 .frame{height:100%;padding:100px 130px;display:flex;flex-direction:column;justify-content:space-between;position:relative}
 .brand{font-size:28px;letter-spacing:5px;font-weight:800}.brand b{color:${accent}}
 .kicker{color:${accent};font-size:25px;letter-spacing:6px;text-transform:uppercase}
 h1{font-size:84px;line-height:1.02;max-width:1500px;margin:28px 0 20px;letter-spacing:-3px}
 p{font-size:38px;line-height:1.35;color:#BFC8D4;max-width:1400px;margin:0}
 .visual{display:flex;align-items:center;gap:26px}.node{border:2px solid ${accent};padding:22px 34px;border-radius:18px;font-size:25px;background:#17273B}
 .line{width:110px;height:3px;background:${accent};position:relative}.line:after{content:'';position:absolute;right:0;top:-8px;border:9px solid transparent;border-left-color:${accent}}
 .tag{position:absolute;right:130px;bottom:100px;color:#8292A8;font-size:20px;letter-spacing:5px}</style></head><body>
 <div class="frame"><div class="brand">CORE<b>SIGNAL</b></div><div><div class="kicker">${esc(scene.kicker)} · ${visual}</div><h1>${esc(scene.headline)}</h1><p>${esc(scene.detail)}</p></div>
 <div class="visual"><span class="node">INPUT</span><i class="line"></i><span class="node">${visual}</span><i class="line"></i><span class="node">OUTCOME</span></div><div class="tag">ENGINEERING SIGNAL. ZERO NOISE.</div></div></body></html>`;
  return {
    asset: { type: 'html', html, css: '', width: 1920, height: 1080 },
    start: scene.start,
    length: scene.duration,
    fit: 'contain',
    transition: { in: 'fade', out: 'fade' },
  };
}
export function createShotstackEdit(storyboard: ArticleBriefingStoryboard) {
  if (storyboard.durationSeconds > 30)
    throw new Error('Briefing exceeds 30 seconds.');
  return {
    timeline: {
      background: '#101A29',
      tracks: [{ clips: storyboard.scenes.map(clip) }],
    },
    output: {
      format: 'mp4',
      resolution: 'hd',
      aspectRatio: '16:9',
      fps: 30,
      quality: 'medium',
      destinations: [{ provider: 'shotstack', exclude: true }],
    },
  };
}
export class ShotstackClient {
  private readonly base: string;
  constructor(
    private readonly key: string,
    environment: 'stage' | 'production' = 'stage',
    private readonly fetcher: typeof fetch = fetch,
  ) {
    if (!key.trim()) throw new Error('SHOTSTACK_API_KEY is required.');
    this.base =
      environment === 'production'
        ? 'https://api.shotstack.io/edit/v1'
        : 'https://api.shotstack.io/edit/stage';
  }
  async submit(storyboard: ArticleBriefingStoryboard): Promise<string> {
    const response = await this.fetcher(`${this.base}/render`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': this.key },
      body: JSON.stringify(createShotstackEdit(storyboard)),
      signal: AbortSignal.timeout(15_000),
    });
    const payload = (await response.json()) as Response;
    if (!response.ok || !payload.response?.id)
      throw new Error(`Shotstack submit failed (HTTP ${response.status}).`);
    return payload.response.id;
  }
  async status(
    id: string,
  ): Promise<{ status: string; url?: string; duration?: number }> {
    const response = await this.fetcher(
      `${this.base}/render/${encodeURIComponent(id)}`,
      {
        headers: { 'x-api-key': this.key },
        signal: AbortSignal.timeout(15_000),
      },
    );
    if (response.status === 404) return { status: 'not-found' };
    const payload = (await response.json()) as Response;
    if (!response.ok || !payload.response?.status)
      throw new Error(`Shotstack status failed (HTTP ${response.status}).`);
    const { url, duration } = payload.response;
    if (url && new URL(url).protocol !== 'https:')
      throw new Error('Provider returned non-HTTPS URL.');
    return {
      status: payload.response.status,
      ...(url ? { url } : {}),
      ...(duration === undefined ? {} : { duration }),
    };
  }
}
