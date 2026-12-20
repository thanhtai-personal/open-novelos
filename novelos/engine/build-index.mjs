#!/usr/bin/env node
import { runCli } from '@novelos/root/engine/cli.mjs';
await runCli(['index', ...process.argv.slice(2)]);
