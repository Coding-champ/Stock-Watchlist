#!/bin/bash

# Start script for Stock Watchlist
# Entwicklung: ./start.sh --dev   (mit --reload, lokale Bindung)
# Produktion:  ./start.sh --prod  (ohne --reload, Produktions-Defaults)

MODE="${1#--}"
MODE="${MODE:-dev}"

if [ "$MODE" != "prod" ] && [ "$MODE" != "dev" ]; then
    echo "❌ Unbekannter Modus: $1 (erwartet --dev oder --prod)"
    exit 1
fi

echo "Starting Stock Watchlist application (mode: $MODE)..."

# Check if uvicorn is available
if command -v uvicorn &> /dev/null; then
    echo "Using local Python environment..."

    if command -v alembic &> /dev/null; then
        ALEMBIC_CMD="alembic"
    elif command -v python3 &> /dev/null; then
        ALEMBIC_CMD="python3 -m alembic"
    elif command -v python &> /dev/null; then
        ALEMBIC_CMD="python -m alembic"
    else
        echo "❌ Error: alembic not found"
        exit 1
    fi

    echo "Running database migrations (alembic upgrade head)..."
    if ! $ALEMBIC_CMD upgrade head; then
        echo "❌ Database migration failed. Aborting startup."
        echo "   Hinweis: Für Bestandsdatenbanken ohne passenden Alembic-Stand einmalig 'alembic stamp --purge 0001_baseline' prüfen."
        exit 1
    fi

    if [ "$MODE" = "prod" ]; then
        echo "📦 Produktionsmodus: keine automatische Neuladung, lokale Bindung."
        echo "   Für externe Exposition TLS/Reverse-Proxy und Authentifizierung erforderlich."
        uvicorn backend.app.main:app --host 127.0.0.1 --port 8000 &
    else
        echo "🔧 Entwicklermodus: mit --reload, lokale Bindung."
        uvicorn backend.app.main:app --reload --host 127.0.0.1 --port 8000 &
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
