#!/usr/bin/env node
import { runCli } from '@novelos/root/engine/cli.mjs';
await runCli(['snapshot', ...process.argv.slice(2)]);
