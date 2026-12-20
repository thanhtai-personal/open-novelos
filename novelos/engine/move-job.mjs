#!/usr/bin/env node
import { runCli } from '@novelos/root/engine/cli.mjs';
await runCli(['job', 'move', ...process.argv.slice(2)]);
