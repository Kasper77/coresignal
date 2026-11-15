import ArticlePage, {
  generateMetadata,
} from '../../../../../web/src/app/articles/[id]/page';
import { getPublishedArticleIds } from '../../../../../web/src/lib/publication';

export { generateMetadata };

export const dynamicParams = false;

export async function generateStaticParams(): Promise<Array<{ id: string }>> {
  const ids = await getPublishedArticleIds();
  return ids.map((id) => ({ id }));
}

export default ArticlePage;
