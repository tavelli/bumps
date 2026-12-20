import {GraphQLClient} from "graphql-request";

export const isPreviewBuild = process.env.VERCEL_ENV === "preview";

export function request({query, variables, publishedOnly = false}) {
  const headers = {
    authorization: `Bearer ${process.env.NEXT_PUBLIC_DATOCMS_READONLY_TOKEN}`,
    "X-Exclude-Invalid": "true",
  };
  if (isPreviewBuild && !publishedOnly) {
    headers["X-Include-Drafts"] = "true";
  }
  const client = new GraphQLClient("https://graphql.datocms.com", {headers});
  return client.request(query, variables);
}
