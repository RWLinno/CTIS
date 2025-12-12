#!/bin/bash

# Simple Demo Starter - No API Server Required
# Just serves static files

echo "🚀 Starting CTIS Resource Scheduling Demo"
echo "=========================================="

# Kill existing process on port 8000
lsof -ti:8000 | xargs kill -9 2>/dev/null
sleep 1

# Start HTTP server
echo "Starting web server on port 8000..."
python3 -m http.server 8000 &
SERVER_PID=$!

sleep 1

if ps -p $SERVER_PID > /dev/null; then
    echo ""
    echo "✅ Demo is running!"
    echo ""
    echo "📍 Open in browser:"
    echo "   http://localhost:8000/index_resource.html"
    echo ""
    echo "Press Ctrl+C to stop"
    echo ""
    
    # Cleanup function
    cleanup() {
        echo ""
        echo "Stopping server..."
        kill $SERVER_PID 2>/dev/null
        echo "✓ Done"
        exit 0
    }
    
    trap cleanup INT TERM
    wait
else
    echo "❌ Failed to start server"
    exit 1
fi

