import EditionPage, {
  generateMetadata,
} from '../../../../../web/src/app/editions/[date]/page';
import { getEditionDates } from '../../../../../web/src/lib/publication';

export { generateMetadata };

export const dynamicParams = false;

export async function generateStaticParams(): Promise<Array<{ date: string }>> {
  const dates = await getEditionDates();
  return dates.map((date) => ({ date: date.toISOString().slice(0, 10) }));
}

export default EditionPage;
