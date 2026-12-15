#!/bin/bash

# Start script for Stock Watchlist
# Entwicklung: ./start.sh --dev   (mit --reload, lokale Bindung)
# Produktion:  ./start.sh --prod  (ohne --reload, Produktions-Defaults)

MODE="${1#--}"
MODE="${MODE:-dev}"

echo "Starting Stock Watchlist application (mode: $MODE)..."

# Check if uvicorn is available
if command -v uvicorn &> /dev/null; then
    echo "Using local Python environment..."
    if [ "$MODE" = "prod" ]; then
        echo "📦 Produktionsmodus: keine automatische Neuladung, lokale Bindung."
        echo "   Für externe Exposition TLS/Reverse-Proxy und Authentifizierung erforderlich."
        uvicorn backend.app.main:app --host 127.0.0.1 --port 8000 &
    elif [ "$MODE" = "dev" ]; then
        echo "🔧 Entwicklermodus: mit --reload, lokale Bindung."
        uvicorn backend.app.main:app --reload --host 127.0.0.1 --port 8000 &
    else
        echo "❌ Unbekannter Modus: $1 (erwartet --dev oder --prod)"
        exit 1
    fi
    SERVER_PID=$!
    echo "✓ Server started (PID: $SERVER_PID)"
    echo ""
    sleep 3
    echo "📊 Stock Watchlist is ready!"
    echo "   Frontend: http://localhost:8000/"
    echo "   API Docs: http://localhost:8000/docs"
    echo ""
    echo "Press Ctrl+C to stop the server"
    wait $SERVER_PID
else
    echo "❌ Error: uvicorn not found"
    echo "Please install Python dependencies:"
    echo "  pip install -r requirements.txt"
    exit 1
fi
