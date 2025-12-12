#!/bin/bash

# CTIS Demo Runner Script
# Supports multiple demo versions

echo "🚀 CTIS Demo Runner"
echo "===================="

# Colors
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

# Parse arguments
DEMO_TYPE=${1:-"resource"}  # Default to resource scheduling demo

if [ "$DEMO_TYPE" == "--help" ] || [ "$DEMO_TYPE" == "-h" ]; then
    echo "Usage: bash run_demo.sh [demo_type]"
    echo ""
    echo "Demo Types:"
    echo "  resource    - Resource Scheduling Demo (waste bins, EV chargers, bike stations)"
    echo "  delivery    - Last-mile Delivery Demo (pickup/delivery points)"
    echo ""
    echo "Examples:"
    echo "  bash run_demo.sh resource"
    echo "  bash run_demo.sh delivery"
    exit 0
fi

# Check if virtual environment exists
if [ ! -d "venv" ]; then
    echo -e "${YELLOW}Creating virtual environment...${NC}"
    python3 -m venv venv
fi

# Activate virtual environment
echo -e "${YELLOW}Activating virtual environment...${NC}"
source venv/bin/activate

# Check if dependencies are installed
if ! python -c "import torch" 2>/dev/null; then
    echo -e "${YELLOW}Installing dependencies...${NC}"
    pip install -q torch numpy pandas flask flask-cors
fi

# Generate demo data based on type
if [ "$DEMO_TYPE" == "resource" ]; then
    if [ ! -f "demo/data/resource_scheduling_demo.json" ]; then
        echo -e "${YELLOW}Generating resource scheduling demo data...${NC}"
        cd demo/data
        python generate_resource_scheduling_data.py
        cd ../..
    fi
    DEMO_FILE="index_resource.html"
    echo -e "${BLUE}📦 Running Resource Scheduling Demo${NC}"
elif [ "$DEMO_TYPE" == "delivery" ]; then
    if [ ! -f "demo/data/pickup_points.json" ]; then
        echo -e "${YELLOW}Generating delivery demo data...${NC}"
        python generate_demo_data.py
    fi
    DEMO_FILE="index.html"
    echo -e "${BLUE}🚚 Running Last-mile Delivery Demo${NC}"
else
    echo -e "${YELLOW}⚠ Unknown demo type: $DEMO_TYPE${NC}"
    echo "Use --help for usage information"
    exit 1
fi

# Start web demo only (no API server for resource scheduling demo)
echo -e "${YELLOW}Starting web demo...${NC}"
cd demo
python3 -m http.server 8000 &
DEMO_PID=$!
cd ..

echo -e "\n${GREEN}✓ CTIS Demo is running!${NC}"
echo ""
echo "📍 Web Demo: http://localhost:8000/$DEMO_FILE"
echo ""
echo "Press Ctrl+C to stop the service"

# Cleanup function
cleanup() {
    echo -e "\n${YELLOW}Shutting down services...${NC}"
    kill $DEMO_PID 2>/dev/null
    echo -e "${GREEN}✓ Service stopped${NC}"
    exit 0
}

trap cleanup INT TERM

# Wait for user interrupt
wait

