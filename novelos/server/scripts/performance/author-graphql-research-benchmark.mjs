import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { performance } from 'node:perf_hooks';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

export function percentile(values, percentileRank) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return Math.round(sorted[Math.ceil(sorted.length * percentileRank / 100) - 1] * 100) / 100;
}

export function summariseSamples(samples) {
  return {
    count: samples.length,
    toolCalls: samples[0]?.toolCalls ?? 0,
    latencyP50Ms: percentile(samples.map(x => x.elapsedMs), 50),
    latencyP95Ms: percentile(samples.map(x => x.elapsedMs), 95),
    resultP95Bytes: percentile(samples.map(x => x.responseBytes), 95),
    structuredP95Bytes: percentile(samples.map(x => x.structuredBytes), 95),
  };
}

function safeCases(value) {
  if (!value || typeof value !== 'object' || !Array.isArray(value.cases) ||
      value.cases.length < 1 || value.cases.length > 20) throw new Error('BENCHMARK_CASES_INVALID');
  return value.cases.map(c => {
    if (typeof c.id !== 'string' || !/^[a-zA-Z0-9_-]{1,40}$/u.test(c.id) ||
        !Array.isArray(c.legacy) || c.legacy.length < 1 || c.legacy.length > 10 ||
        typeof c.graphql?.document !== 'string') throw new Error('BENCHMARK_CASES_INVALID');
    for (const call of c.legacy) {
      if (!call || typeof call.name !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/u.test(call.name) ||
          !call.arguments || typeof call.arguments !== 'object') throw new Error('BENCHMARK_CASES_INVALID');
    }
    return c;
  });
}

async function benchmarkSequence(client, calls) {
  const started = performance.now();
  let responseBytes = 0, structuredBytes = 0;
  for (const call of calls) {
    const result = await client.callTool({
      name: call.name,
      arguments: call.arguments,
    });
    if (result.isError) throw new Error('MCP_TOOL_ERROR');
    // These measure decoded tool result bytes, not HTTP transfer size. No
    // story content from the response is retained in the printed report.
    responseBytes += Buffer.byteLength(JSON.stringify(result), 'utf8');
    structuredBytes += Buffer.byteLength(JSON.stringify(result.structuredContent ?? null), 'utf8');
  }
  return { toolCalls: calls.length, elapsedMs: performance.now() - started,
    responseBytes, structuredBytes };
}

async function main() {
  const endpoint = process.env.NOVELOS_PERF_MCP_URL;
  const token = process.env.NOVELOS_PERF_TOKEN;
  const projectId = process.env.NOVELOS_PERF_PROJECT_ID;
  const casesPath = process.argv[2];
  const rounds = Number(process.env.NOVELOS_PERF_ROUNDS ?? 5);
  if (!endpoint?.startsWith('https://') || !token || !projectId ||
      !casesPath || !Number.isInteger(rounds) || rounds < 3 || rounds > 10) {
    throw new Error('Missing HTTPS MCP URL, token, project ID, cases file, or invalid rounds (3-10).');
  }
  const cases = safeCases(JSON.parse(await readFile(casesPath, 'utf8')));
  const transport = new StreamableHTTPClientTransport(new URL(endpoint), {
    requestInit: { headers: { Authorization: `Bearer ${token}` } },
  });
  const client = new Client({ name: 'novelos-graphql-perf', version: '1.0.0' });
  try {
    await client.connect(transport);
    const tools = new Set((await client.listTools()).tools.map(t => t.name));
    if (!tools.has('query_story_data'))
      throw new Error('GRAPHQL_CANARY_NOT_ENABLED_FOR_TOKEN');
    const report = [];
    for (const scenario of cases) {
      const legacy = scenario.legacy.map(call => ({
        name: call.name, arguments: { ...call.arguments, projectId },
      }));
      const graphql = [{
        name: 'query_story_data',
        arguments: { projectId, document: scenario.graphql.document,
          variables: scenario.graphql.variables ?? {} },
      }];
      // Same authorized user, project and warmed session; sequential samples.
      await benchmarkSequence(client, legacy);
      await benchmarkSequence(client, graphql);
      const legacySamples = [], graphqlSamples = [];
      for (let i = 0; i < rounds; i++) {
        legacySamples.push(await benchmarkSequence(client, legacy));
        graphqlSamples.push(await benchmarkSequence(client, graphql));
      }
      report.push({
        id: scenario.id,
        legacy: summariseSamples(legacySamples),
        graphql: summariseSamples(graphqlSamples),
      });
    }
    console.log(JSON.stringify({
      measuredAt: new Date().toISOString(),
      rounds, cases: report,
      caveats: 'Result bytes are decoded MCP JSON, not wire bytes. Equivalence of research coverage must be reviewed manually; server SQL count is not measured.',
    }, null, 2));
  } finally {
    await client.close().catch(() => {});
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(() => {
    // Never print RPC error objects, tokens, arguments, or manuscript text.
    console.error('GraphQL benchmark failed; check canary authorization, input cases and endpoint.');
    process.exitCode = 1;
  });
}
