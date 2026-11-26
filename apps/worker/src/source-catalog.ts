import type { Category } from '@coresignal/domain';

export interface EditorialSourceDefinition {
  name: string;
  url: string;
  feedUrl: string;
  categories: Category[];
}

export const approvedEditorialSources: EditorialSourceDefinition[] = [
  {
    name: 'Netflix TechBlog',
    url: 'https://netflixtechblog.com/',
    feedUrl: 'https://netflixtechblog.com/feed',
    categories: ['ai-ml', 'distributed-systems', 'software-architecture'],
  },
  {
    name: 'Airbnb Engineering',
    url: 'https://medium.com/airbnb-engineering',
    feedUrl: 'https://medium.com/feed/airbnb-engineering',
    categories: ['ai-ml', 'data-engineering', 'software-architecture'],
  },
  {
    name: 'Meta Engineering',
    url: 'https://engineering.fb.com/',
    feedUrl: 'https://engineering.fb.com/feed/',
    categories: ['ai-ml', 'distributed-systems', 'developer-tools'],
  },
  {
    name: 'Dropbox Tech',
    url: 'https://dropbox.tech/',
    feedUrl: 'https://dropbox.tech/feed',
    categories: ['ai-ml', 'data-engineering', 'developer-tools'],
  },
  {
    name: 'Spotify Engineering',
    url: 'https://engineering.atspotify.com/',
    feedUrl: 'https://engineering.atspotify.com/feed/',
    categories: ['ai-ml', 'data-engineering', 'distributed-systems'],
  },
  {
    name: 'AWS Architecture',
    url: 'https://aws.amazon.com/blogs/architecture/',
    feedUrl: 'https://aws.amazon.com/blogs/architecture/feed/',
    categories: [
      'cloud-infrastructure',
      'distributed-systems',
      'software-architecture',
    ],
  },
  {
    name: 'InfoQ',
    url: 'https://www.infoq.com/',
    feedUrl: 'https://feed.infoq.com/',
    categories: [
      'ai-ml',
      'cloud-infrastructure',
      'distributed-systems',
      'developer-tools',
      'software-architecture',
    ],
  },
  {
    name: 'Azure Blog',
    url: 'https://azure.microsoft.com/en-us/blog/',
    feedUrl: 'https://azure.microsoft.com/en-us/blog/feed/',
    categories: [
      'ai-ml',
      'cloud-infrastructure',
      'data-engineering',
      'software-architecture',
    ],
  },
  {
    name: 'Anthropic Research',
    url: 'https://www.anthropic.com/research',
    feedUrl:
      'https://raw.githubusercontent.com/Olshansk/rss-feeds/main/feeds/feed_anthropic_research.xml',
    categories: ['ai-ml', 'software-architecture', 'cybersecurity'],
  },
  {
    name: 'Simon Willison',
    url: 'https://simonwillison.net/',
    feedUrl: 'https://simonwillison.net/atom/entries/',
    categories: ['ai-ml', 'developer-tools', 'cybersecurity'],
  },
  {
    name: 'Hugging Face Blog',
    url: 'https://huggingface.co/blog',
    feedUrl: 'https://huggingface.co/blog/feed.xml',
    categories: ['ai-ml', 'cloud-infrastructure', 'developer-tools'],
  },
  {
    name: 'Hamel Husain',
    url: 'https://hamel.dev/',
    feedUrl: 'https://hamel.dev/index.xml',
    categories: ['ai-ml', 'software-architecture'],
  },
  {
    name: 'The Pragmatic Engineer',
    url: 'https://newsletter.pragmaticengineer.com/',
    feedUrl: 'https://newsletter.pragmaticengineer.com/feed',
    categories: ['software-architecture', 'developer-tools', 'ai-ml'],
  },
  {
    name: 'ByteByteGo',
    url: 'https://blog.bytebytego.com/',
    feedUrl: 'https://blog.bytebytego.com/feed',
    categories: ['software-architecture', 'distributed-systems', 'ai-ml'],
  },
  {
    name: 'The System Design Newsletter',
    url: 'https://newsletter.systemdesign.one/',
    feedUrl: 'https://newsletter.systemdesign.one/feed',
    categories: ['software-architecture', 'distributed-systems', 'ai-ml'],
  },
  {
    name: 'Latent Space',
    url: 'https://www.latent.space/',
    feedUrl: 'https://www.latent.space/feed',
    categories: ['ai-ml', 'developer-tools', 'cloud-infrastructure'],
  },
  {
    name: 'The New Stack',
    url: 'https://thenewstack.io/',
    feedUrl: 'https://thenewstack.io/feed/',
    categories: ['cloud-infrastructure', 'developer-tools', 'ai-ml'],
  },
  {
    name: 'Cloudflare Blog',
    url: 'https://blog.cloudflare.com/',
    feedUrl: 'https://blog.cloudflare.com/rss/',
    categories: [
      'cloud-infrastructure',
      'distributed-systems',
      'cybersecurity',
    ],
  },
  {
    name: 'OpenAI News',
    url: 'https://openai.com/news/',
    feedUrl: 'https://openai.com/news/rss.xml',
    categories: ['ai-ml', 'cloud-infrastructure', 'developer-tools'],
  },
  {
    name: 'Google DeepMind',
    url: 'https://deepmind.google/blog/',
    feedUrl: 'https://deepmind.google/blog/rss.xml',
    categories: ['ai-ml'],
  },
];
