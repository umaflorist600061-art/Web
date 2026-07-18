#!/usr/bin/env bash
# Helper script to compile static gallery files and push to GitHub

# Exit on error
set -e

echo "🌸 Step 1: Regenerating Static JSON Gallery Databases..."
python3 build_static.py

echo "🌸 Step 2: Staging new/modified files..."
git add .

# Check if there are changes to commit
if ! git diff-index --quiet HEAD --; then
    echo "🌸 Step 3: Committing changes..."
    git commit -m "Update gallery and site assets"
else
    echo "🌸 Step 3: No new changes to commit."
fi

echo "🌸 Step 4: Pushing to GitHub (https://github.com/umaflorist600061-art/Web.git)..."
echo "Note: If prompted, enter your GitHub Username and Personal Access Token (PAT) or passphrase."
git push -u origin main

echo "✨ Done! Your website has been successfully updated on GitHub."
