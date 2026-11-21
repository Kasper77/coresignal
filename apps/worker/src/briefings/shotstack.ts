import {
  MAX_BRIEFING_DURATION_SECONDS,
  type ArticleBriefingStoryboard,
  type BriefingScene,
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
const WIDTH = 1280;
const HEIGHT = 720;

function diagram(scene: BriefingScene): string {
  const [first, second, third] = scene.labels.map(esc);
  const node = (label: string | undefined, step: number) =>
    `<span class="node step-${step}">${label ?? ''}</span>`;
  const link = '<i class="link" aria-hidden="true"></i>';

  switch (scene.visual) {
    case 'nodes':
      return `${node(first, 1)}<i class="fork" aria-hidden="true"></i><div class="branches">${node(second, 2)}${node(third, 3)}</div>`;
    case 'flow':
      return `${node(first, 1)}${link}${node(second, 2)}${link}${node(third, 3)}`;
    case 'comparison':
      return `${node(first, 1)}${link}${node(second, 2)}`;
    case 'metric':
      return `<i class="signal" aria-hidden="true"></i>${node(first, 1)}${link}${node(second, 2)}`;
  }
}

function clip(scene: BriefingScene) {
  const accent = { blue: '#8EABF0', mint: '#61D4B5', amber: '#E7B35C' }[
    scene.accent
  ];
  const html = `<div class="frame">
    <div class="brand">CORE<b>SIGNAL</b></div>
    <div class="copy">
      <div class="kicker">${esc(scene.kicker)}</div>
      <h1>${esc(scene.headline)}</h1>
      <p>${esc(scene.detail)}</p>
    </div>
    <div class="visual ${scene.visual}">${diagram(scene)}</div>
  </div>`;
  const css = `
    * { box-sizing: border-box; }
    html, body {
      margin: 0; padding: 0; width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden;
      background: #101A29; color: #F4F2EC; font-family: Arial, sans-serif;
    }
    .frame { position: absolute; inset: 0; padding: 60px 86px; }
    .brand { font-size: 21px; letter-spacing: 5px; font-weight: 800; }
    .brand b, .kicker { color: ${accent}; }
    .copy { position: absolute; top: 144px; left: 86px; right: 86px; overflow-wrap: anywhere; }
    .kicker { font-size: 19px; letter-spacing: 4px; text-transform: uppercase; }
    h1 { font-size: 56px; line-height: 1.04; margin: 20px 0 16px; letter-spacing: -1px; }
    p { font-size: 29px; line-height: 1.3; color: #C3CCD8; margin: 0; max-width: 1010px; }
    .visual {
      position: absolute; top: 496px; left: 86px; right: 86px; height: 140px;
      display: flex; align-items: center; gap: 24px;
    }
    .node {
      border: 2px solid ${accent}; padding: 14px 23px; border-radius: 12px;
      background: #17273B; min-width: 164px; max-width: 312px; text-align: center; overflow-wrap: anywhere;
      font-size: 21px; line-height: 1.15; font-weight: 700;
      animation: reveal 0.35s ease-out both;
    }
    .step-1 { animation-delay: 0.13s; }
    .step-2 { animation-delay: 0.45s; }
    .step-3 { animation-delay: 0.77s; }
    .link, .fork {
      display: block; flex: 0 0 62px; position: relative;
      animation: connect 0.3s ease-out 0.28s both; transform-origin: left;
    }
    .link { height: 2px; background: ${accent}; }
    .link::after {
      content: ''; position: absolute; top: -5px; right: 0; width: 10px; height: 10px;
      border-right: 2px solid ${accent}; border-top: 2px solid ${accent}; transform: rotate(45deg);
    }
    .link:nth-of-type(2) { animation-delay: 0.6s; }
    .fork { height: 64px; border: solid ${accent}; border-width: 2px 0 2px 2px; }
    .fork::before { content: ''; position: absolute; top: 29px; left: -24px; width: 24px; height: 2px; background: ${accent}; }
    .branches { display: flex; flex-direction: column; gap: 10px; }
    .branches .node { padding-top: 10px; padding-bottom: 10px; }
    .comparison .step-1 { border-color: #8292A8; }
    .comparison .step-2, .metric .step-1 { background: ${accent}; color: #101A29; }
    .signal {
      flex: 0 0 20px; height: 20px; border-radius: 50%; background: ${accent};
      box-shadow: 0 0 0 8px #FFFFFF19; animation: pulse 0.65s ease-out 0.2s 2;
    }
    @keyframes reveal {
      from { opacity: 0; transform: translateY(12px); }
      to { opacity: 1; transform: translateY(0); }
    }
    @keyframes connect { from { opacity: 0; transform: scaleX(0); } to { opacity: 1; transform: scaleX(1); } }
    @keyframes pulse { 50% { box-shadow: 0 0 0 16px #FFFFFF19; } }
  `;
  return {
    asset: { type: 'html5', html, css },
    width: WIDTH,
    height: HEIGHT,
    start: scene.start,
    length: scene.duration,
    fit: 'contain',
    transition: { in: 'fade', out: 'fade' },
  };
}
export function createShotstackEdit(storyboard: ArticleBriefingStoryboard) {
  if (storyboard.durationSeconds > MAX_BRIEFING_DURATION_SECONDS)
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
