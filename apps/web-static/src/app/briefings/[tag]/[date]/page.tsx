import WeeklyEditionPage from '../../../../../../web/src/app/briefings/[tag]/[date]/page';
import { getWeeklyEditions } from '../../../../../../web/src/lib/publication';
import { weeklyEditorialTags } from '@coresignal/domain';
export const dynamicParams = false;
export async function generateStaticParams() {
  const editions = await getWeeklyEditions();
  return weeklyEditorialTags.flatMap((tag) => {
    const dates = editions
      .filter((e) => e.editorialTag === tag)
      .map((e) => e.editionDate);
    // Next static export requires nonempty params, even before first publication.
    return (dates.length ? dates : ['pending']).map((date) => ({ tag, date }));
  });
}
export default WeeklyEditionPage;
