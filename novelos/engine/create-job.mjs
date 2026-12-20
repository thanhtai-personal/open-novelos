#!/usr/bin/env node
import { runCli } from '@novelos/root/engine/cli.mjs';
await runCli(['job', 'create', ...process.argv.slice(2)]);
