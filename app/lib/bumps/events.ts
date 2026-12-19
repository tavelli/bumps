import {request} from "../datocms";

export async function eventSlugs({publishedOnly = false} = {}): Promise<string[]> {
  const {allEvents}: {allEvents: {slug: string}[]} = await request({
    query: `query EventSlugs { allEvents(first: 100) { slug } }`,
    variables: {},
    publishedOnly,
  });
  return allEvents.map(({slug}) => slug).filter(Boolean);
}
