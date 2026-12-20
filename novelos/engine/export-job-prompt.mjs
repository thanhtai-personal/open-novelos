#!/usr/bin/env node
import { runCli } from '@novelos/root/engine/cli.mjs';
await runCli(['job', 'prompt', ...process.argv.slice(2)]);
