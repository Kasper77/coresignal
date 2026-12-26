import WeeklyPage from '../../../../../web/src/app/briefings/[tag]/page';
import { weeklyEditorialTags } from '@coresignal/domain';
export const dynamicParams = false;
export function generateStaticParams() {
  return weeklyEditorialTags.map((tag) => ({ tag }));
}
export default WeeklyPage;
