import assert from "node:assert/strict";
import test from "node:test";
import {GraphQLClient} from "graphql-request";

test("only preview builds can request valid DatoCMS drafts", async (t) => {
  const originalEnv = process.env.VERCEL_ENV;
  t.after(() => {
    if (originalEnv === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = originalEnv;
  });

  let headers;
  t.mock.method(GraphQLClient.prototype, "request", function () {
    headers = new Headers(this.requestConfig.headers);
    return {allEvents: []};
  });

  for (const env of [undefined, "development", "production", "preview"]) {
    if (env === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = env;
    const {request} = await import(`../app/lib/datocms.js?env=${env}`);
    for (const publishedOnly of [undefined, true]) {
      await request({
        query: "{ allEvents { slug } }",
        variables: {},
        publishedOnly,
      });
      assert.equal(headers.get("X-Exclude-Invalid"), "true");
      assert.equal(
        headers.get("X-Include-Drafts"),
        env === "preview" && !publishedOnly ? "true" : null,
        `env=${env}, publishedOnly=${publishedOnly}`,
      );
    }
  }
});
