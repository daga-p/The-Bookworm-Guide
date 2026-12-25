#!/bin/sh
# Builds a self-contained preview into preview/, with covers packed in.
# usage: scripts/build_preview.sh COVER_SHEETS_FOLDER
set -e
cd "$(dirname "$0")/.."
npx tsc --noEmit
VITE_BUNDLED_COVERS=1 npx vite build --outDir preview
rm -rf preview/covers
cp -r "$1" preview/covers
