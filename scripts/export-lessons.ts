#!/usr/bin/env node
/**
 * @module scripts/export-lessons.ts — CLI script to export all 11 curated classroom lesson presets to lessons/*.json and lessons/index.json.
 */

import { exportAllLessonsToDirectory } from '../src/ui/lessonExport.js';

const outDir = 'lessons';
console.log(`[export-lessons] Exporting classroom lesson presets to "${outDir}"...`);

const result = exportAllLessonsToDirectory(outDir);

console.log(`[export-lessons] Successfully exported ${result.manifest.count} lessons to "${outDir}":`);
for (const file of result.writtenFiles) {
  console.log(`  - ${file}`);
}
