import WeeklyEditionPage from '../../../../../../web/src/app/briefings/[tag]/[date]/page';
import { getWeeklyEditions } from '../../../../../../web/src/lib/publication';
export const dynamicParams = false;
export async function generateStaticParams({
  params,
}: {
  params: { tag: string };
}) {
  return (await getWeeklyEditions())
    .filter((e) => e.editorialTag === params.tag)
    .map((e) => ({ date: e.editionDate }));
}
export default WeeklyEditionPage;
