/**
 * Builds a clean, lightweight deployment ZIP (~0.8 MB instead of 1.1 GB)
 * using POSIX forward slashes (/) so Linux/Hostinger extracts all folders cleanly.
 * Excludes node_modules, .next build caches, and local helper/scratch files.
 */
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execSync } = require('child_process');

const rootDir = path.resolve(__dirname, '..');
const outZip = path.join(rootDir, 'ExamHub_Hostinger_Upload.zip');
const stageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'examhub-deploy-'));

const EXCLUDE_DIRS = new Set([
  'node_modules',
  '.next',
  '.git',
  'scratch',
  'docs',
  '__pycache__',
]);

const EXCLUDE_FILES = new Set([
  'ExamHub_Hostinger_Upload.zip',
  'deployment-helper.html',
  '.env.production.example',
]);

function copyFiltered(src, dest, rel = '') {
  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (const entry of entries) {
    const entryRel = rel ? `${rel}/${entry.name}` : entry.name;
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);

    if (entry.isDirectory()) {
      if (EXCLUDE_DIRS.has(entry.name) || entry.name.startsWith('.tmp')) continue;
      fs.mkdirSync(destPath, { recursive: true });
      copyFiltered(srcPath, destPath, entryRel);
    } else {
      if (EXCLUDE_FILES.has(entry.name)) continue;
      if (entryRel === 'backend/.env' || entryRel === 'frontend/.env.local') continue;
      if (entryRel.startsWith('backend/uploads/') && entry.name !== '.gitkeep') continue;
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

try {
  copyFiltered(rootDir, stageDir);
  if (fs.existsSync(outZip)) {
    fs.unlinkSync(outZip);
  }

  if (process.platform === 'win32') {
    // Write clean POSIX '/' root-relative paths inside zip so Linux Hostinger extracts directly into web root
    const psScript = `
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$src = (Get-Item -LiteralPath '${stageDir}').FullName.TrimEnd('\\') + '\\'
$dst = '${outZip}'
$archive = [System.IO.Compression.ZipFile]::Open($dst, [System.IO.Compression.ZipArchiveMode]::Create)
try {
  Get-ChildItem -LiteralPath $src -Recurse -File -Force | ForEach-Object {
    $rel = $_.FullName.Substring($src.Length).Replace('\\', '/')
    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, $_.FullName, $rel, [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
  }
} finally {
  $archive.Dispose()
}
`;
    const psFile = path.join(os.tmpdir(), `pack-examhub-${Date.now()}.ps1`);
    fs.writeFileSync(psFile, psScript, 'utf8');
    try {
      execSync(`powershell -NoProfile -ExecutionPolicy Bypass -File "${psFile}"`, { stdio: 'inherit' });
    } finally {
      fs.unlinkSync(psFile);
    }
  } else {
    execSync(`cd "${stageDir}" && zip -r "${outZip}" .`, { stdio: 'inherit' });
  }

  const sizeMb = (fs.statSync(outZip).size / (1024 * 1024)).toFixed(2);
  console.log(`✅ Created clean Linux-safe upload package: ${outZip} (${sizeMb} MB)`);
} finally {
  fs.rmSync(stageDir, { recursive: true, force: true });
}
