import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const defaultRepositoryRoot = resolve(scriptDirectory, '../../../..');
const sourceRoots = [
  'novelos/server',
  'novelos/web',
  'novelos/infra',
  'novelos/packages',
  'novelos/shared',
];
const extensions = new Set([
  '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.sql', '.prisma',
  '.json', '.yaml', '.yml', '.env', '.md',
]);
const ignoredFiles = new Set(['package-lock.json', 'pnpm-lock.yaml', 'yarn.lock']);
const ignoredDirectories = new Set([
  '.git', 'node_modules', 'dist', 'build', '.next', 'coverage',
]);
const patterns = [
  { category: 'client.from (review)', expression: /\.from\s*\(/g },
  { category: 'client.rpc (review)', expression: /\.rpc\s*\(/g },
  { category: 'supabase.auth', expression: /\.auth\s*\./g },
  { category: 'supabase.functions (review)', expression: /\.functions\s*\.\s*invoke\s*\(/g },
  { category: 'supabase.realtime (review)', expression: /\.on\s*\(\s*['"]postgres_changes['"]/g },
  { category: 'supabase.storage', expression: /\.storage\s*\./g },
  { category: 'sql.auth.uid', expression: /\bauth\.uid\s*\(/gi },
  { category: 'sql.auth.users', expression: /\bauth\.users\b/gi },
  {
    category: 'sql.app_users.foreign_key',
    expression: /\breferences\s+(?:public\.)?app_users\s*\(/gi,
  },
  {
    category: 'sql.app_users.direct_dependency',
    expression: /\b(?:from|join|update|into)\s+(?:public\.)?app_users\b/gi,
  },
  { category: 'sql.storage.schema', expression: /\bstorage\.(?:buckets|objects)\b/gi },
  { category: 'sql.rls.policy', expression: /\b(?:enable\s+row\s+level\s+security|create\s+policy|drop\s+policy)\b/gi },
  { category: 'sql.postgrest.roles', expression: /\b(?:to|from)\s+(?:anon|authenticated|service_role)\b/gi },
  { category: 'sql.security.definer', expression: /\bsecurity\s+definer\b/gi },
  { category: 'sql.extension', expression: /\bcreate\s+extension\b/gi },
  { category: 'supabase.client', expression: /\bcreateClient(?:WithToken)?\s*\(/g },
  {
    category: 'supabase.config',
    expression: /\b(?:SUPABASE_[A-Z0-9_]+|VITE_SUPABASE_[A-Z0-9_]+|NEXT_PUBLIC_SUPABASE_[A-Z0-9_]+|NOVELOS_DATABASE_TARGET|DATABASE_URL_SECONDARY)\b/g,
  },
];

function collectFiles(directory, output = []) {
  let entries;
  try {
    entries = readdirSync(directory, { withFileTypes: true });
  } catch (error) {
    if (error?.code === 'ENOENT') return output;
    throw error;
  }
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (!ignoredDirectories.has(entry.name)) collectFiles(join(directory, entry.name), output);
      continue;
    }
    const extension = entry.name.includes('.') ? '.' + entry.name.split('.').pop() : '';
    if (entry.isFile() && extensions.has(extension) && !ignoredFiles.has(entry.name)) output.push(join(directory, entry.name));
  }
  return output;
}

export function scanSupabaseUsage(repositoryRoot = defaultRepositoryRoot) {
  const root = resolve(repositoryRoot);
  const findings = [];
  for (const sourceRoot of sourceRoots) {
    for (const file of collectFiles(join(root, sourceRoot))) {
      const lines = readFileSync(file, 'utf8').split(/\r?\n/);
      lines.forEach((line, index) => {
        for (const pattern of patterns) {
          pattern.expression.lastIndex = 0;
          if (pattern.expression.test(line)) {
            const callContext = lines.slice(index, index + 6).join('\n');
            const callMatch =
              pattern.category === 'client.from (review)' ||
              pattern.category === 'client.rpc (review)'
                ? callContext.match(/\.(from|rpc)\s*\(\s*(['"\x60])([A-Za-z_][A-Za-z0-9_.]*)\2/)
                : null;
            const isStorageBucketCall = /\.storage\s*\.\s*from\s*\(/.test(callContext);
            findings.push({
              path: relative(root, file).replaceAll('\\', '/'),
              line: index + 1,
              category: pattern.category,
              excerpt: line.trim().slice(0, 240),
              ...(callMatch
                ? {
                    clientMethod: callMatch[1],
                    clientResource: callMatch[3],
                    clientKind: isStorageBucketCall ? 'storage' : 'postgrest-or-other',
                  }
                : {}),
            });
          }
        }
      });
    }
  }
  return findings.sort((a, b) =>
    a.path.localeCompare(b.path) || a.line - b.line || a.category.localeCompare(b.category),
  );
}

function collectStaticClientCalls(findings) {
  const tables = new Set();
  const rpcs = new Set();
  const storageBuckets = new Set();
  for (const finding of findings) {
    if (finding.category !== 'client.from (review)' &&
        finding.category !== 'client.rpc (review)') continue;
    if (!finding.clientMethod || !finding.clientResource) continue;
    if (finding.clientMethod === 'rpc') {
      rpcs.add(finding.clientResource);
    } else if (finding.clientKind === 'storage') {
      storageBuckets.add(finding.clientResource);
    } else {
      tables.add(finding.clientResource);
    }
  }
  return {
    tables: [...tables].sort(),
    rpcs: [...rpcs].sort(),
    storageBuckets: [...storageBuckets].sort(),
    source: 'static literal calls only; dynamic expressions require manual review',
  };
}

export function buildSupabaseUsageReport(findings) {
  const counts = new Map();
  const files = new Set();
  for (const finding of findings) {
    counts.set(finding.category, (counts.get(finding.category) || 0) + 1);
    files.add(finding.path);
  }
  return {
    scannedFindings: findings.length,
    affectedFiles: files.size,
    categories: Object.fromEntries([...counts.entries()].sort(([a], [b]) => a.localeCompare(b))),
    clientDependencies: collectStaticClientCalls(findings),
    findings,
  };
}

function main() {
  const rootArgument = process.argv.find((argument) => argument.startsWith('--root='));
  const root = rootArgument ? rootArgument.slice('--root='.length) : defaultRepositoryRoot;
  const report = buildSupabaseUsageReport(scanSupabaseUsage(root));
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }
  console.log('Supabase source usage audit (heuristic; review each match)');
  console.log('Repository: ' + resolve(root));
  console.log('Findings: ' + report.scannedFindings + ' across ' + report.affectedFiles + ' files');
  for (const [category, count] of Object.entries(report.categories)) console.log('  ' + category + ': ' + count);
  console.log('');
  for (const finding of report.findings) {
    console.log(finding.path + ':' + finding.line + ' [' + finding.category + '] ' + finding.excerpt);
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
