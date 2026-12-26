'use client';
import Link from 'next/link';
import { useState } from 'react';
import {
  categories,
  editorialTagLabels,
  type EditorialTag,
  type Category,
} from '@coresignal/domain';

export interface FeedEntry {
  href: string;
  title: string;
  tag: EditorialTag;
  categories: Category[];
  date: string;
}
export default function EditorialFeed({ entries }: { entries: FeedEntry[] }) {
  const [tag, setTag] = useState('all');
  const [category, setCategory] = useState('all');
  const filtered = entries.filter(
    (e) =>
      (tag === 'all' || e.tag === tag) &&
      (category === 'all' || e.categories.some((c) => c === category)),
  );
  return (
    <section className="edition-section" aria-labelledby="editorial-feed">
      <h2 id="editorial-feed">Editorial feed</h2>
      <div className="topic-strip">
        <label>
          Editorial tag{' '}
          <select value={tag} onChange={(e) => setTag(e.target.value)}>
            <option value="all">All tags</option>
            {Object.entries(editorialTagLabels).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Topic{' '}
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="all">All topics</option>
            {categories.map((c) => (
              <option key={c} value={c}>
                {c.replaceAll('-', ' ')}
              </option>
            ))}
          </select>
        </label>
      </div>
      <ul className="edition-index-list">
        {filtered.map((e) => (
          <li key={e.href}>
            <span className="eyebrow">
              {editorialTagLabels[e.tag]} · {e.date}
            </span>
            <Link className="index-title" href={e.href}>
              {e.title}
            </Link>
            <span className="index-category">
              {e.categories.map((c) => c.replaceAll('-', ' ')).join(', ')}
            </span>
          </li>
        ))}
      </ul>
      {!filtered.length && <p>No matching entries.</p>}
      <p>
        <Link href="/briefings/mit-tech-review/">MIT Tech Review archive</Link>{' '}
        · <Link href="/briefings/ai-frontier/">AI Frontier archive</Link>
      </p>
    </section>
  );
}
