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
    name: 'Uber Engineering',
    url: 'https://www.uber.com/ie/en/blog/engineering/',
    feedUrl: 'https://www.uber.com/blog/engineering/rss/',
    categories: [
      'ai-ml',
      'data-engineering',
      'distributed-systems',
      'cloud-infrastructure',
    ],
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
    name: 'X Engineering',
    url: 'https://blog.x.com/en/engineering',
    feedUrl: 'https://blog.twitter.com/engineering/en_us/blog.rss',
    categories: [
      'data-engineering',
      'distributed-systems',
      'software-architecture',
    ],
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
    name: 'GitHub Engineering',
    url: 'https://github.blog/engineering/',
    feedUrl: 'https://github.blog/engineering.atom',
    categories: ['developer-tools', 'cloud-infrastructure', 'ai-ml'],
  },
];
