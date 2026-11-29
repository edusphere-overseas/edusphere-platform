#!/usr/bin/env node
/**
 * Copies the country flags the site uses from the flag-icons package (MIT) into public/flags/,
 * before each build and dev start. The flags of the main destinations are kept in the repository;
 * the European countries' are copied here, so the repository doesn't carry dozens of SVG files.
 */
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import path from "node:path";

const CODES = ["de", "ie", "fr", "nl", "it", "es", "se", "fi", "dk", "pl", "lv", "lt", "mt", "cy", "hu", "at", "ch", "be", "no", "pt", "cz", "ee", "gr", "sk", "si", "hr", "ro", "bg", "lu", "is"];
const from = path.resolve("node_modules/flag-icons/flags/4x3");
const to = path.resolve("public/flags");

if (!existsSync(from)) {
  console.warn("[flags] flag-icons isn't installed; skipping");
  process.exit(0);
}
mkdirSync(to, { recursive: true });
let copied = 0;
for (const code of CODES) {
  const target = path.join(to, `${code}.svg`);
  if (existsSync(target)) continue;
  copyFileSync(path.join(from, `${code}.svg`), target);
  copied++;
}
console.log(`[flags] ${copied} flag${copied === 1 ? "" : "s"} copied`);
