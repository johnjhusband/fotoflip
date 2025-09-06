#!/bin/bash
# Kill any existing fotoflip processes
pkill -f "electron.*fotoflip" 2>/dev/null || true
pkill -f "node.*fotoflip" 2>/dev/null || true

# Wait a moment
sleep 1

# Clear Node.js cache
cd ~/Desktop/fotoflip
rm -rf node_modules/.cache 2>/dev/null || true

# Start fresh
npm start