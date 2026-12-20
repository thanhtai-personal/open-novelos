#!/usr/bin/env node
import { runCli } from '@novelos/root/engine/cli.mjs';
await runCli(['patch', 'apply', ...process.argv.slice(2)]);
