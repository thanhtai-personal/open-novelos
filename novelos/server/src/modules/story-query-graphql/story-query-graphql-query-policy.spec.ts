import { assertGraphqlReadQuery } from '@server/root/modules/story-query-graphql/story-query-graphql-query-policy';

describe('GraphQL read policy', () => {
  const valid =
    'query ChapterList { story { knowledgeVersion chapters(first: 3) { edges { node { id title } } pageInfo { hasNextPage } } } }';
  it('accepts one bounded named read query', () => {
    expect(
      assertGraphqlReadQuery({ document: valid }).selectedFields.has('title'),
    ).toBe(true);
  });
  it.each([
    'mutation Bad { story { knowledgeVersion } }',
    '{ story { knowledgeVersion } }',
    'query A { story { knowledgeVersion } } query B { story { knowledgeVersion } }',
    'query Q { __schema { types { name } } }',
    'query Q { story { chapters(first: 21) { total } } }',
    'query Q { story { unknown } }',
    'query Q { story { knowledgeVersion @skip(if: true) } }',
    'query Q { story { a: knowledgeVersion b: knowledgeVersion c: knowledgeVersion d: knowledgeVersion e: knowledgeVersion } }',
  ])('rejects forbidden syntax and depth', (document) => {
    expect(() => assertGraphqlReadQuery({ document })).toThrow(
      'GRAPHQL_QUERY_NOT_ALLOWED',
    );
  });
  it('accounts for real page width and prevents expensive combined searches', () => {
    expect(() =>
      assertGraphqlReadQuery({
        document:
          'query Q { story { canon(query:"A",first:20) { nodes { label } } entities(query:"B",first:20) { nodes { label } } } }',
      }),
    ).toThrow('GRAPHQL_QUERY_NOT_ALLOWED');
    const cheap = assertGraphqlReadQuery({
      document:
        'query Q { story { chapters(first:2) { edges { node { id title } } } } }',
    });
    expect(cheap.cost).toBeLessThanOrEqual(100);
    expect(cheap.selectedFields.has('title')).toBe(true);
  });

  it('applies implicit page/excerpt defaults when calculating query cost', () => {
    const defaultChapter = assertGraphqlReadQuery({
      document: 'query Q { story { chapters { pageInfo { hasNextPage } } } }',
    });
    const smallerChapter = assertGraphqlReadQuery({
      document:
        'query Q { story { chapters(first:1) { pageInfo { hasNextPage } } } }',
    });
    expect(defaultChapter.cost).toBeGreaterThan(smallerChapter.cost);
    const fullExcerpt = assertGraphqlReadQuery({
      document:
        'query Q { story { document(id:"x") { excerpt(maxChars:5000) { text } } } }',
    });
    const shortExcerpt = assertGraphqlReadQuery({
      document:
        'query Q { story { document(id:"x") { excerpt(maxChars:250) { text } } } }',
    });
    expect(fullExcerpt.cost).toBeGreaterThan(shortExcerpt.cost);
  });

  it('rejects bad variables and optional null values before any DB calls', () => {
    const variableQuery =
      'query Q($n:Int!) { story { chapters(first:$n) { pageInfo { hasNextPage } } } }';
    for (const value of [null, '3', 0, -1, 21]) {
      expect(() =>
        assertGraphqlReadQuery({
          document: variableQuery,
          variables: { n: value },
        }),
      ).toThrow('GRAPHQL_QUERY_NOT_ALLOWED');
    }
    expect(() =>
      assertGraphqlReadQuery({
        document: variableQuery,
        variables: {},
      }),
    ).toThrow('GRAPHQL_QUERY_NOT_ALLOWED');
    for (const document of [
      'query Q { story { chapters(first:null) { pageInfo { hasNextPage } } } }',
      'query Q { story { document(id:"x") { excerpt(maxChars:null) { text } } } }',
      'query Q { story { document(id:"x") { excerpt(offset:null) { text } } } }',
      'query Q { story { canon(query:" ") { nodes { label } } } }',
    ]) {
      expect(() => assertGraphqlReadQuery({ document })).toThrow(
        'GRAPHQL_QUERY_NOT_ALLOWED',
      );
    }
  });

  it('rejects repeated costly World State reads, even with aliases', () => {
    expect(() =>
      assertGraphqlReadQuery({
        document:
          'query Q { story { a:worldState(chapterNumber:2) { status } b:worldState(chapterNumber:3) { status } } }',
      }),
    ).toThrow('GRAPHQL_QUERY_NOT_ALLOWED');
  });

  it('rejects oversize UTF8 source and abusive variable pagination', () => {
    expect(() =>
      assertGraphqlReadQuery({ document: valid + ' '.repeat(5000) }),
    ).toThrow();
    expect(() =>
      assertGraphqlReadQuery({
        document:
          'query Q($size:Int!) { story { chapters(first:$size) { total } } }',
        variables: { size: 10000 },
      }),
    ).toThrow('GRAPHQL_QUERY_NOT_ALLOWED');
  });
});
