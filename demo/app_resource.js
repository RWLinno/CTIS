// CTIS - Resource Scheduling Demo
// Public Resource Allocation & Scheduling System
// Demonstrates intelligent allocation of waste bins, EV chargers, bike stations

const API_BASE_URL = 'http://localhost:5000/api';

// Global State
const state = {
    map: null,
    markers: [],
    heatmapLayer: null,
    resourceMarkers: [],
    currentTimestep: 0,
    data: null,
    loadedTimesteps: new Set(),
    timeRangeStart: 0,
    timeRangeEnd: 23,
    charts: {},
    isPanelVisible: true,
    activeResourceTypes: new Set(['waste_bin', 'charger', 'bike', 'static_waste_bin', 'static_charger', 'static_bike']),
    heatmapVisible: true
};

// Shanghai City Center
const MAP_CENTER = [31.23, 121.47];
const MAP_BOUNDS = [
    [31.18, 121.42],  // Southwest
    [31.28, 121.52]   // Northeast
];

// Resource type configurations
const RESOURCE_CONFIG = {
    waste_bin: { 
        icon: '♻️', 
        color: '#34d399', 
        name: 'Waste Bin',
        size: 30
    },
    charger: { 
        icon: '🔌', 
        color: '#60a5fa', 
        name: 'Charger',
        size: 30
    },
    bike: { 
        icon: '🚲', 
        color: '#fbbf24', 
        name: 'Bike',
        size: 30
    },
    static_waste_bin: { 
        icon: '♻️', 
        color: '#a855f7', 
        name: 'Static Waste Bin',
        size: 30
    },
    static_charger: { 
        icon: '🔌', 
        color: '#a855f7', 
        name: 'Static Charger',
        size: 30
    },
    static_bike: { 
        icon: '🚲', 
        color: '#a855f7', 
        name: 'Static Bike',
        size: 30
    }
};

// Initialize Application
document.addEventListener('DOMContentLoaded', async () => {
    console.log('🚀 Resource Scheduling Demo initializing...');

    // Hide loading overlay
    setTimeout(() => {
        document.getElementById('loadingOverlay')?.classList.remove('active');
    }, 500);

    try {
        // Initialize map
        initializeLeafletMap();

        // Load resource scheduling data
        await loadResourceData();

        // Setup event listeners
        setupEventListeners();

        // Load initial timestep range (first 24 hours)
        const defaultEnd = Math.min(23, (state.data?.metadata?.num_timesteps || 24) - 1);
        state.timeRangeStart = 0;
        state.timeRangeEnd = defaultEnd;

        // Set current timestep to middle of range
        state.currentTimestep = 0;

        // Initialize visualization
        updateVisualization();

        // Update time display
        updateTimeDisplay();

        // Initialize charts
        initializeCharts();

        console.log('✅ Resource Scheduling Demo initialized');
    } catch (error) {
        console.error('❌ Error initializing demo:', error);
        document.getElementById('loadingOverlay')?.classList.remove('active');
    }
});

// Initialize Leaflet Map
function initializeLeafletMap() {
    console.log('Initializing Leaflet map...');

    state.map = L.map('map', {
        center: MAP_CENTER,
        zoom: 13,
        zoomControl: true,
        minZoom: 3,
        maxZoom: 18
    });

    // Use CartoDB Positron tiles for clean visualization
    L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
        attribution: '© OpenStreetMap contributors © CARTO',
        subdomains: 'abcd',
        maxZoom: 19
    }).addTo(state.map);

    // Set initial view
    setTimeout(() => {
        state.map.setView(MAP_CENTER, 13);
    }, 100);

    console.log('✅ Map initialized');
}

// Load Resource Scheduling Data
async function loadResourceData() {
    try {
        const response = await fetch('data/resource_scheduling_demo.json');
        const fullData = await response.json();
        
        state.data = {
            metadata: fullData.metadata,
            timesteps: fullData.timesteps
        };
        
        console.log('✅ Loaded resource scheduling data');
        console.log('📊 Timesteps:', state.data.timesteps.length);
        console.log('📍 Grid size:', state.data.metadata.grid_size);
        
        return state.data;
    } catch (error) {
        console.error('❌ Error loading data:', error);
        throw error;
    }
}

// Update Visualization for Current Timestep
function updateVisualization() {
    if (!state.data || !state.map) return;

    const timestep = state.data.timesteps[state.currentTimestep];
    if (!timestep) {
        console.warn(`⚠️ Timestep ${state.currentTimestep} not found`);
        return;
    }

    console.log(`Updating visualization for timestep ${state.currentTimestep}`);

    // Clear existing markers
    clearMarkers();

    // Render heatmap (traffic flow grid)
    if (state.heatmapVisible) {
        renderHeatmap(timestep);
    }

    // Render resources (waste bins, EV chargers, bike stations)
    renderResources(timestep);

    // Update statistics
    updateStatistics(timestep);

    // Update time display
    updateTimeDisplay();
}

// Render Uniform Grid Heatmap (Traffic Flow)
function renderHeatmap(timestep) {
    // Clear existing heatmap
    if (state.heatmapLayer) {
        state.map.removeLayer(state.heatmapLayer);
        state.heatmapLayer = null;
    }

    const hotspots = timestep.hotspots || [];
    if (hotspots.length === 0) {
        console.log('⚠️ No hotspot data for this timestep');
        return;
    }

    const gridSize = state.data.metadata.grid_size;
    const bounds = state.data.metadata.bounds;
    
    // Calculate cell size (uniform grid)
    const latRange = bounds.lat_max - bounds.lat_min;
    const lngRange = bounds.lng_max - bounds.lng_min;
    const cellLatSize = latRange / gridSize.height;
    const cellLngSize = lngRange / gridSize.width;

    // Create hotspot map for quick lookup
    const hotspotMap = {};
    hotspots.forEach(hotspot => {
        const key = `${hotspot.row},${hotspot.col}`;
        hotspotMap[key] = hotspot.traffic || 0;
    });

    // Find max traffic for normalization
    const maxTraffic = Math.max(...hotspots.map(h => h.traffic || 0), 1);

    // Create rectangles for all grid cells
    const rectangles = [];

    for (let row = 0; row < gridSize.height; row++) {
        for (let col = 0; col < gridSize.width; col++) {
            const key = `${row},${col}`;
            const traffic = hotspotMap[key] || 0;

            // Calculate grid cell position
            const lat = bounds.lat_min + (row * cellLatSize);
            const lng = bounds.lng_min + (col * cellLngSize);

            // Calculate color and opacity based on traffic intensity (more color gradients)
            const intensity = traffic / maxTraffic;
            
            let color, opacity;
            if (intensity === 0) {
                // No traffic: very light blue-green
                color = '#d1fae5';
                opacity = 0.1;
            } else if (intensity < 0.15) {
                // Very low: light green
                color = '#86efac';
                opacity = 0.2;
            } else if (intensity < 0.3) {
                // Low: green
                color = '#34d399';
                opacity = 0.3;
            } else if (intensity < 0.45) {
                // Medium-low: yellow-green
                color = '#a3e635';
                opacity = 0.35;
            } else if (intensity < 0.6) {
                // Medium: yellow
                color = '#fbbf24';
                opacity = 0.4;
            } else if (intensity < 0.75) {
                // Medium-high: orange
                color = '#fb923c';
                opacity = 0.5;
            } else if (intensity < 0.9) {
                // High: red-orange
                color = '#f97316';
                opacity = 0.6;
            } else {
                // Very high: deep red
                color = '#ef4444';
                opacity = 0.7;
            }

            const cellBounds = [
                [lat, lng],
                [lat + cellLatSize, lng + cellLngSize]
            ];

            const rect = L.rectangle(cellBounds, {
                color: intensity > 0 ? color : '#a7f3d0',
                fillColor: color,
                fillOpacity: opacity,
                weight: 0.5,
                opacity: 0.2
            });

            if (traffic > 0) {
            rect.bindPopup(`
                <div style="min-width: 150px;">
                    <h4 style="margin: 0 0 8px 0;">📊 Grid Cell [${row}, ${col}]</h4>
                    <div><strong>People Flow:</strong> ${Math.round(traffic)} units</div>
                    <div><strong>Intensity:</strong> ${(intensity * 100).toFixed(1)}%</div>
                </div>
            `);
            }

            rectangles.push(rect);
        }
    }

    // Add all rectangles as a layer group
    if (rectangles.length > 0) {
        state.heatmapLayer = L.layerGroup(rectangles).addTo(state.map);
        console.log(`✅ Rendered ${rectangles.length} grid cells (${gridSize.height}x${gridSize.width})`);
    }
}

// Render Resources (Waste Bins, EV Chargers, Bike Stations)
function renderResources(timestep) {
    const resources = timestep.resources || [];
    
    // Filter resources by active types
    const visibleResources = resources.filter(res => 
        state.activeResourceTypes.has(res.type)
    );

    console.log(`📍 Rendering ${visibleResources.length} resources`);

    visibleResources.forEach(resource => {
        const config = RESOURCE_CONFIG[resource.type];
        if (!config) return;

        const isStatic = resource.is_static || resource.type.startsWith('static_');
        
        // Determine marker color based on load ratio
        const loadRatio = resource.load_ratio;
        let markerColor = config.color;
        
        // Static resources always keep their purple color
        if (!isStatic) {
            if (loadRatio > 0.8) {
                markerColor = '#ef4444';  // Red for high load
            } else if (loadRatio > 0.5) {
                markerColor = '#fbbf24';  // Yellow for medium load
            }
        }

        // Create custom icon with white background
        const icon = L.divIcon({
            className: 'resource-marker',
            html: `
                <div class="resource-icon-wrapper" style="
                    background: white;
                    width: ${config.size}px;
                    height: ${config.size}px;
                    border-radius: 50%;
                    border: 3px solid ${markerColor};
                    box-shadow: 0 2px 8px rgba(0,0,0,0.3);
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    font-size: ${config.size * 0.55}px;
                    cursor: pointer;
                ">${config.icon}</div>
            `,
            iconSize: [config.size, config.size],
            iconAnchor: [config.size / 2, config.size / 2]
        });

        const marker = L.marker([resource.lat, resource.lng], { icon });

        // Popup content
        const popupContent = `
            <div style="min-width: 220px;">
                <h4 style="margin: 0 0 10px 0;">${config.icon} ${config.name} #${resource.id.split('_')[2]}</h4>
                <div style="font-size: 0.9em; line-height: 1.8;">
                    <div><strong>Type:</strong> ${config.name}${isStatic ? ' <span style="color: #a855f7; font-weight: bold;">(Fixed Location)</span>' : ''}</div>
                    <div><strong>Grid Position:</strong> [${resource.row}, ${resource.col}]</div>
                    <div><strong>Capacity:</strong> ${resource.served}/${resource.capacity}</div>
                    <div><strong>Load Ratio:</strong> ${(loadRatio * 100).toFixed(1)}%</div>
                    <div><strong>Local Traffic:</strong> ${Math.round(resource.traffic)} units</div>
                    <div><strong>Energy Level:</strong> ${resource.energy.toFixed(1)}%</div>
                    <div><strong>Status:</strong> 
                        <span style="color: ${resource.status === 'active' ? '#34d399' : '#9ca3af'};">
                            ${resource.status}
                        </span>
                    </div>
                </div>
            </div>
        `;

        marker.bindPopup(popupContent);

        // Hover effect - fixed to prevent disappearing
        const markerElement = marker.getElement();
        if (markerElement) {
            const iconWrapper = markerElement.querySelector('.resource-icon-wrapper');
            if (iconWrapper) {
                markerElement.addEventListener('mouseenter', function() {
                    iconWrapper.style.transform = 'scale(1.15)';
                    markerElement.style.zIndex = '1000';
                });
                markerElement.addEventListener('mouseleave', function() {
                    iconWrapper.style.transform = 'scale(1)';
                    markerElement.style.zIndex = 'auto';
                });
            }
        }

        marker.addTo(state.map);
        state.resourceMarkers.push(marker);
    });
}

// Clear Markers
function clearMarkers() {
    state.resourceMarkers.forEach(marker => state.map.removeLayer(marker));
    state.resourceMarkers = [];
}

// Update Statistics Panel
function updateStatistics(timestep) {
    const stats = timestep.stats;

    document.getElementById('totalResources').textContent = stats.total_resources;
    document.getElementById('activeResources').textContent = stats.active_resources;
    document.getElementById('coverageRate').textContent = (stats.coverage_rate * 100).toFixed(1) + '%';
    document.getElementById('avgEnergy').textContent = stats.avg_energy.toFixed(1) + '%';
    document.getElementById('totalTraffic').textContent = Math.round(stats.total_traffic);
}

// Update Time Display
function updateTimeDisplay() {
    if (!state.data) return;

    const timestep = state.data.timesteps[state.currentTimestep];
    if (!timestep) return;

    const date = new Date(timestep.datetime);
    const timeStr = `${date.toLocaleDateString()} ${date.getHours().toString().padStart(2, '0')}:00`;

    const currentTimeEl = document.getElementById('current-time');
    const timeDisplayEl = document.getElementById('timeDisplay');
    
    if (currentTimeEl) currentTimeEl.textContent = timeStr;
    if (timeDisplayEl) timeDisplayEl.textContent = `${date.getHours().toString().padStart(2, '0')}:00`;
}

// Setup Event Listeners
function setupEventListeners() {
    // Time slider
    const timeSlider = document.getElementById('timeSlider');
    if (timeSlider && state.data) {
        timeSlider.min = 0;
        timeSlider.max = state.data.timesteps.length - 1;
        timeSlider.value = state.currentTimestep;
        
        timeSlider.addEventListener('input', (e) => {
            state.currentTimestep = parseInt(e.target.value);
            updateVisualization();
        });
    }

    // Heatmap toggle
    const toggleHeatmapBtn = document.getElementById('toggleHeatmapBtn');
    if (toggleHeatmapBtn) {
        toggleHeatmapBtn.addEventListener('click', () => {
            state.heatmapVisible = !state.heatmapVisible;
            if (state.heatmapVisible) {
                updateVisualization();
                toggleHeatmapBtn.innerHTML = '<i class="fas fa-fire"></i> Hide Heatmap';
            } else {
                if (state.heatmapLayer) {
                    state.map.removeLayer(state.heatmapLayer);
                    state.heatmapLayer = null;
                }
                toggleHeatmapBtn.innerHTML = '<i class="fas fa-fire"></i> Show Heatmap';
            }
        });
    }

    // Legend visibility toggle (navbar button)
    const toggleLegendNavBtn = document.getElementById('toggleLegendBtn');
    const legendContainer = document.getElementById('legendContainer');
    if (toggleLegendNavBtn && legendContainer) {
        toggleLegendNavBtn.addEventListener('click', () => {
            legendContainer.classList.toggle('hidden');
            if (legendContainer.classList.contains('hidden')) {
                toggleLegendNavBtn.innerHTML = '<i class="fas fa-map-marked-alt"></i> Show Legend';
            } else {
                toggleLegendNavBtn.innerHTML = '<i class="fas fa-map-marked-alt"></i> Hide Legend';
            }
        }); 
    }

    // Legend minimize/expand toggle (legend header button)
    const legendToggleBtn = document.getElementById('legendToggleBtn');
    if (legendToggleBtn && legendContainer) {
        legendToggleBtn.addEventListener('click', () => {
            legendContainer.classList.toggle('minimized');
        });
    }

    // Resource type filters (layer buttons)
    document.querySelectorAll('.layer-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const resourceType = e.currentTarget.dataset.layer;
            
            if (resourceType === 'all') {
                // Show all resource types
                state.activeResourceTypes = new Set(['waste_bin', 'charger', 'bike', 'static_waste_bin', 'static_charger', 'static_bike']);
                document.querySelectorAll('.layer-btn').forEach(b => b.classList.add('active'));
            } else if (resourceType === 'static') {
                // Toggle all static resources
                const staticTypes = ['static_waste_bin', 'static_charger', 'static_bike'];
                const allStaticVisible = staticTypes.every(t => state.activeResourceTypes.has(t));
                
                if (allStaticVisible) {
                    // Hide all static
                    staticTypes.forEach(t => state.activeResourceTypes.delete(t));
                    e.currentTarget.classList.remove('active');
                } else {
                    // Show all static
                    staticTypes.forEach(t => state.activeResourceTypes.add(t));
                    e.currentTarget.classList.add('active');
                }
            } else {
                // Toggle specific resource type
                if (state.activeResourceTypes.has(resourceType)) {
                    state.activeResourceTypes.delete(resourceType);
                    e.currentTarget.classList.remove('active');
                } else {
                    state.activeResourceTypes.add(resourceType);
                    e.currentTarget.classList.add('active');
                }
            }
            
            updateVisualization();
        });
    });

    // Panel toggle
    const togglePanelBtn = document.getElementById('togglePanelBtn');
    const sidePanel = document.getElementById('sidePanel');
    if (togglePanelBtn && sidePanel) {
        togglePanelBtn.addEventListener('click', () => {
            state.isPanelVisible = !state.isPanelVisible;
            if (state.isPanelVisible) {
                sidePanel.style.transform = 'translateX(0)';
                togglePanelBtn.querySelector('i').className = 'fas fa-chevron-right';
            } else {
                sidePanel.style.transform = 'translateX(100%)';
                togglePanelBtn.querySelector('i').className = 'fas fa-chevron-left';
            }
        });
    }

    // Tab buttons
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const tab = e.currentTarget.dataset.tab;

            document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
            document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));

            e.currentTarget.classList.add('active');
            document.getElementById(`${tab}-tab`)?.classList.add('active');
        });
    });

    // Menu modal
    const menuBtn = document.getElementById('menuBtn');
    const menuModal = document.getElementById('menuModal');
    const modalClose = menuModal?.querySelector('.modal-close');

    if (menuBtn && menuModal) {
        menuBtn.addEventListener('click', () => {
            menuModal.style.display = 'flex';
        });

        modalClose?.addEventListener('click', () => {
            menuModal.style.display = 'none';
        });

        window.addEventListener('click', (e) => {
            if (e.target === menuModal) {
                menuModal.style.display = 'none';
            }
        });
    }

    // Menu options
    document.querySelectorAll('.menu-option').forEach(btn => {
        btn.addEventListener('click', () => {
            const action = btn.dataset.action;
            handleMenuAction(action);
        });
    });

    // AI Assistant - Chat
    setupChatInterface();

    // Forecast
    setupForecastInterface();
    
    // ST Retrieval
    setupRetrievalInterface();
}

// Handle Menu Actions
function handleMenuAction(action) {
    const modal = document.getElementById('menuModal');
    
    switch(action) {
        case 'export':
            exportData();
            break;
        case 'settings':
            showSettings();
            break;
        case 'help':
            showHelp();
            break;
        case 'about':
            showAbout();
            break;
    }
    
    modal.style.display = 'none';
}

function exportData() {
    const timestep = state.data.timesteps[state.currentTimestep];
    const exportData = {
        timestep: state.currentTimestep,
        datetime: timestep.datetime,
        resources: timestep.resources,
        stats: timestep.stats,
        exported_at: new Date().toISOString()
    };
    
    const blob = new Blob([JSON.stringify(exportData, null, 2)], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `resource_data_t${state.currentTimestep}.json`;
    a.click();
    
    alert('✅ Data exported successfully!');
}

function showSettings() {
    alert(`⚙️ Settings\n\nCurrent Configuration:\n- Resources: ${state.data?.timesteps[0]?.stats?.total_resources || 0}\n- Grid: ${state.data?.metadata?.grid_size?.height}x${state.data?.metadata?.grid_size?.width}\n- Timesteps: ${state.data?.timesteps?.length || 0}\n- Heatmap: ${state.heatmapVisible ? 'Enabled' : 'Disabled'}`);
}

function showHelp() {
    alert(`❓ Help & Usage Guide\n\n📍 Map Controls:\n- Click markers for resource details\n- Use time slider to view different hours\n- Toggle heatmap to see traffic flow\n- Filter by resource type\n\n📊 Tabs:\n- Overview: System statistics & charts\n- Forecast: Traffic predictions\n- Chat: AI assistant\n\n🗺️ Features:\n- Real-time resource allocation\n- Traffic flow heatmap\n- Multi-resource scheduling\n- Intelligent load balancing`);
}

function showAbout() {
    alert(`ℹ️ About CTIS Resource Scheduling\n\nConnected Transportation Information System\nResource Allocation Module v1.0\n\nFeatures:\n- Waste Bin Scheduling\n- EV Charging Station Management\n- Bike Station Allocation\n- Traffic-based Resource Distribution\n\n© 2025 HKUST(GZ)`);
}

// Setup Chat Interface
function setupChatInterface() {
    const chatInput = document.getElementById('chatInput');
    const sendBtn = document.getElementById('sendBtn');
    const quickBtns = document.querySelectorAll('.quick-btn');

    const sendMessage = () => {
        const message = chatInput.value.trim();
        if (!message) return;

        addChatMessage('user', message);
        chatInput.value = '';

        setTimeout(() => {
            const response = generateAIResponse(message);
            addChatMessage('assistant', response);
        }, 800);
    };

    if (sendBtn) sendBtn.addEventListener('click', sendMessage);
    if (chatInput) {
        chatInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') sendMessage();
        });
    }

    quickBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            chatInput.value = btn.textContent;
            sendMessage();
        });
    });
}

function addChatMessage(role, content) {
    const chatMessages = document.getElementById('chatMessages');
    const messageDiv = document.createElement('div');
    messageDiv.className = `chat-message ${role}`;
    
    // Get current selected role for user messages
    let icon;
    if (role === 'user') {
        const roleSelect = document.getElementById('roleSelect');
        const selectedRole = roleSelect ? roleSelect.value : 'analyst';
        
        // Map role to icon
        const roleIcons = {
            'analyst': '📊',
            'operator': '🛠️',
            'planner': '📋',
            'user': '👤'
        };
        icon = roleIcons[selectedRole] || '👤';
    } else {
        icon = '🤖';
    }
    
    messageDiv.innerHTML = `
        <div class="message-icon">${icon}</div>
        <div class="message-content">${content}</div>
    `;
    
    chatMessages.appendChild(messageDiv);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

function generateAIResponse(question) {
    const q = question.toLowerCase();
    const timestep = state.data.timesteps[state.currentTimestep];
    
    if (q.includes('peak') || q.includes('busy')) {
        return `Based on people flow analysis, peak hours typically occur between 8-10 AM and 5-8 PM. Current people flow: ${Math.round(timestep.stats.total_traffic)} units. Resources are automatically allocated to high-flow areas.`;
    } else if (q.includes('coverage') || q.includes('rate')) {
        return `Current coverage rate: ${(timestep.stats.coverage_rate * 100).toFixed(1)}%. The system serves ${timestep.stats.coverage}/${timestep.stats.total_capacity} capacity units with ${timestep.stats.active_resources} active resources.`;
    } else if (q.includes('energy') || q.includes('battery')) {
        return `Average resource energy level: ${timestep.stats.avg_energy.toFixed(1)}%. The system automatically redistributes resources to maintain optimal service levels.`;
    } else if (q.includes('resource') || q.includes('allocation')) {
        return `The system dynamically allocates ${timestep.stats.total_resources} resources (waste bins, chargers, bikes) based on real-time people flow patterns. Resources are concentrated in high-flow grid cells.`;
    } else {
        return `I'm your resource scheduling assistant. I can help with people flow analysis, coverage rates, energy monitoring, and resource allocation strategies. Try asking about peak hours, coverage rates, or resource distribution.`;
    }
}

// Setup Forecast Interface
function setupForecastInterface() {
    const generateForecastBtn = document.getElementById('generateForecast');
    const horizonSelect = document.getElementById('horizonSelect');
    
    if (generateForecastBtn) {
        generateForecastBtn.addEventListener('click', () => {
            const horizon = parseInt(horizonSelect.value) || 12;
            generateForecast(horizon);
        });
    }
}

function generateForecast(horizon) {
    const forecastCtx = document.getElementById('forecastChart')?.getContext('2d');
    if (!forecastCtx) return;

    if (state.charts.forecast) {
        state.charts.forecast.destroy();
    }

    const currentIdx = state.currentTimestep;
    const labels = [];
    const historical = [];
    const predicted = [];
    const upperBound = [];
    const lowerBound = [];

    // Historical data (past 6 hours)
    for (let i = Math.max(0, currentIdx - 6); i <= currentIdx; i++) {
        const ts = state.data.timesteps[i];
        if (ts) {
            const d = new Date(ts.datetime);
            labels.push(`${d.getHours()}:00`);
            historical.push(ts.stats.total_traffic);
        }
    }

    // Predicted data (future hours)
    const currentTraffic = state.data.timesteps[currentIdx].stats.total_traffic;
    for (let i = 1; i <= horizon; i++) {
        const futureIdx = currentIdx + i;
        if (futureIdx < state.data.timesteps.length) {
            const ts = state.data.timesteps[futureIdx];
            const d = new Date(ts.datetime);
            labels.push(`${d.getHours()}:00`);
            predicted.push(ts.stats.total_traffic);
            upperBound.push(ts.stats.total_traffic * 1.15);
            lowerBound.push(ts.stats.total_traffic * 0.85);
        }
    }

    state.charts.forecast = new Chart(forecastCtx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [
                {
                    label: 'Historical',
                    data: [...historical, ...Array(predicted.length).fill(null)],
                    borderColor: '#34d399',
                    backgroundColor: 'rgba(52, 211, 153, 0.1)',
                    tension: 0.4,
                    fill: true,
                    pointRadius: 4
                },
                {
                    label: 'Predicted',
                    data: [...Array(historical.length).fill(null), ...predicted],
                    borderColor: '#fbbf24',
                    backgroundColor: 'rgba(251, 191, 36, 0.1)',
                    tension: 0.4,
                    fill: true,
                    borderDash: [5, 5],
                    pointRadius: 4
                },
                {
                    label: 'Upper Bound',
                    data: [...Array(historical.length).fill(null), ...upperBound],
                    borderColor: '#ef4444',
                    borderWidth: 1,
                    pointRadius: 0,
                    fill: false
                },
                {
                    label: 'Lower Bound',
                    data: [...Array(historical.length).fill(null), ...lowerBound],
                    borderColor: '#ef4444',
                    borderWidth: 1,
                    pointRadius: 0,
                    fill: false
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { 
                    display: true, 
                    position: 'top',
                    labels: {
                        filter: (item) => !item.text.includes('Bound')
                    }
                },
                title: {
                    display: true,
                    text: `${horizon}-Hour People Flow Forecast`
                }
            },
            scales: {
                y: { 
                    beginAtZero: true,
                    title: { display: true, text: 'People Flow (units)' }
                },
                x: {
                    title: { display: true, text: 'Time' }
                }
            }
        }
    });

    console.log(`✅ Generated ${horizon}-hour forecast`);
}

// Initialize Charts
function initializeCharts() {
    if (!state.data || typeof Chart === 'undefined') return;

    // Traffic & Coverage Chart
    const demandCtx = document.getElementById('demandDistChart')?.getContext('2d');
    if (demandCtx) {
        const labels = state.data.timesteps.map((ts, idx) => {
            const d = new Date(ts.datetime);
            return `${d.getHours()}:00`;
        });

        const trafficData = state.data.timesteps.map(ts => ts.stats.total_traffic);
        const coverageData = state.data.timesteps.map(ts => ts.stats.coverage);

        state.charts.demand = new Chart(demandCtx, {
            type: 'line',
            data: {
                labels: labels,
                datasets: [
                {
                    label: 'People Flow',
                    data: trafficData,
                    borderColor: '#ef4444',
                    backgroundColor: 'rgba(239, 68, 68, 0.1)',
                    tension: 0.4,
                    fill: true
                },
                    {
                        label: 'Served Capacity',
                        data: coverageData,
                        borderColor: '#34d399',
                        backgroundColor: 'rgba(52, 211, 153, 0.1)',
                        tension: 0.4,
                        fill: true
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: true, position: 'top' }
                },
                scales: {
                    y: { beginAtZero: true }
                }
            }
        });
    }

    // Resource Type Distribution
    const regionalCtx = document.getElementById('regionalChart')?.getContext('2d');
    if (regionalCtx) {
        const currentTimestep = state.data.timesteps[state.currentTimestep];
        const resourceCounts = {
            waste_bin: 0,
            ev_charger: 0,
            bike_station: 0
        };

        currentTimestep.resources.forEach(res => {
            if (resourceCounts.hasOwnProperty(res.type)) {
                resourceCounts[res.type] += res.served;
            }
        });

        state.charts.regional = new Chart(regionalCtx, {
            type: 'doughnut',
            data: {
                labels: ['Waste Bins', 'Chargers', 'Bikes'],
                datasets: [{
                    data: [resourceCounts.waste_bin, resourceCounts.charger, resourceCounts.bike],
                    backgroundColor: ['#34d399', '#60a5fa', '#fbbf24'],
                    borderWidth: 2,
                    borderColor: '#fff'
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: 'bottom',
                        labels: { padding: 8, font: { size: 10 } }
                    },
                    title: {
                        display: true,
                        text: 'Resource Utilization'
                    }
                },
                cutout: '50%'
            }
        });
    }
}

// Setup ST Retrieval Interface
function setupRetrievalInterface() {
    const searchBtn = document.getElementById('retrievalSearchBtn');
    const queryInput = document.getElementById('retrievalQuery');
    
    if (searchBtn && queryInput) {
        // Search on button click
        searchBtn.addEventListener('click', performRetrieval);
        
        // Search on Enter key
        queryInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                performRetrieval();
            }
        });
    }
}

// Perform Retrieval Search
function performRetrieval() {
    const query = document.getElementById('retrievalQuery').value.trim();
    const spatial = document.getElementById('spatialFilter').value;
    const temporal = document.getElementById('temporalFilter').value;
    
    if (!query) {
        alert('Please enter a search query');
        return;
    }
    
    // Show loading state
    const emptyState = document.getElementById('emptyState');
    const loadingState = document.getElementById('loadingState');
    const resultsContainer = document.getElementById('retrievalResults');
    const statsContainer = document.getElementById('retrievalStats');
    
    emptyState.style.display = 'none';
    loadingState.style.display = 'block';
    
    // Simulate search delay
    setTimeout(() => {
        loadingState.style.display = 'none';
        
        // Generate and display results
        const results = generateRetrievalResults(query, spatial, temporal);
        displayRetrievalResults(results);
        
        // Show statistics
        statsContainer.style.display = 'grid';
        updateRetrievalStats(results.length);
    }, 800);
}

// Generate Retrieval Results based on query
function generateRetrievalResults(query, spatial, temporal) {
    const q = query.toLowerCase();
    const results = [];
    
    // Define time ranges based on temporal filter
    const timeRanges = {
        'current': [getCurrentTimeRange()],
        '6h': getRecentTimeRanges(6),
        '24h': getRecentTimeRanges(24),
        'custom': getAllTimeRanges()
    };
    
    // Define locations based on spatial filter
    const locations = {
        'all': ['Central District', 'North Zone', 'South Zone', 'East Zone', 'West Zone'],
        'central': ['Central District'],
        'north': ['North Zone'],
        'south': ['South Zone'],
        'custom': ['Central District', 'North Zone', 'South Zone']
    };
    
    const allowedLocations = locations[spatial] || locations['all'];
    const allowedTimes = timeRanges[temporal] || timeRanges['24h'];
    
    // Document templates organized by keywords, locations, and times
    const documentTemplates = {
        'peak': [
            {
                location: 'Central District',
                time: '08:00-10:00',
                match: 92 + Math.floor(Math.random() * 6),
                content: 'Morning peak hours show ${flow}% increase in people flow. Waste bins reach ${capacity}% capacity. Recommend deploying ${bins} additional units.'
            },
            {
                location: 'Central District',
                time: '18:00-20:00',
                match: 91 + Math.floor(Math.random() * 7),
                content: 'Evening peak in Central District: ${flow}% above baseline. All resource types at high utilization. Optimization active.'
            },
            {
                location: 'South Zone',
                time: '18:00-20:00',
                match: 88 + Math.floor(Math.random() * 10),
                content: 'Evening peak demonstrates maximum people flow with ${flow}% above baseline. Charger utilization at ${util}%. Energy management optimized.'
            },
            {
                location: 'South Zone',
                time: '08:00-10:00',
                match: 86 + Math.floor(Math.random() * 10),
                content: 'South Zone morning peak: Commuter influx detected. Bike demand ${demand}%, waste bins ${capacity}% full.'
            },
            {
                location: 'North Zone',
                time: '08:00-10:00',
                match: 85 + Math.floor(Math.random() * 10),
                content: 'Peak commuting hours in North Zone. Bike demand surged by ${demand}%. Current allocation ${status}.'
            },
            {
                location: 'North Zone',
                time: '17:00-19:00',
                match: 87 + Math.floor(Math.random() * 9),
                content: 'North Zone evening rush: People flow ${flow}% increase. Chargers ${util}% occupied, bikes ${demand}% in use.'
            },
            {
                location: 'East Zone',
                time: '08:00-10:00',
                match: 84 + Math.floor(Math.random() * 11),
                content: 'East Zone morning peak analysis: Moderate to high activity. Resource deployment adequate for current demand.'
            },
            {
                location: 'West Zone',
                time: '18:00-20:00',
                match: 83 + Math.floor(Math.random() * 12),
                content: 'West Zone evening peak: Residential area activity surge. Waste bins require attention, ${priority} units at capacity.'
            }
        ],
        'morning': [
            {
                location: 'Central District',
                time: '08:00-10:00',
                match: 90 + Math.floor(Math.random() * 8),
                content: 'Morning rush hour analysis: People flow increased by ${flow}%. Waste bins at ${capacity}% capacity. Resource optimization in progress.'
            },
            {
                location: 'Central District',
                time: '06:00-08:00',
                match: 87 + Math.floor(Math.random() * 10),
                content: 'Early morning Central District: Gradual increase in activity. Waste bins ${capacity}%, bikes ${bikes}% available.'
            },
            {
                location: 'North Zone',
                time: '08:00-10:00',
                match: 86 + Math.floor(Math.random() * 10),
                content: 'North Zone morning patterns: Commuter surge ${flow}%. Bike stations experiencing high demand. Recommend ${action}.'
            },
            {
                location: 'South Zone',
                time: '07:00-09:00',
                match: 84 + Math.floor(Math.random() * 11),
                content: 'South Zone morning activity: Steady increase ${flow}%. All resources within normal operating range.'
            },
            {
                location: 'East Zone',
                time: '06:00-08:00',
                match: 82 + Math.floor(Math.random() * 12),
                content: 'East Zone early morning: Low to moderate activity. Resource distribution optimal for current demand level.'
            },
            {
                location: 'West Zone',
                time: '08:00-10:00',
                match: 83 + Math.floor(Math.random() * 11),
                content: 'West Zone morning hours: Residential area waking up. Bike demand ${demand}%, chargers ${util}% occupied.'
            }
        ],
        'evening': [
            {
                location: 'Central District',
                time: '18:00-20:00',
                match: 91 + Math.floor(Math.random() * 8),
                content: 'Central District evening peak: Resource utilization at ${util}%. All systems operating within optimal range.'
            },
            {
                location: 'Central District',
                time: '17:00-19:00',
                match: 89 + Math.floor(Math.random() * 9),
                content: 'Evening commute in Central District: People flow ${flow}%. Charger demand high, bikes returning to stations.'
            },
            {
                location: 'South Zone',
                time: '17:00-19:00',
                match: 90 + Math.floor(Math.random() * 8),
                content: 'South Zone evening rush detected. People flow at ${flow}% of daily peak. Charger demand critical at ${util}%.'
            },
            {
                location: 'South Zone',
                time: '19:00-21:00',
                match: 87 + Math.floor(Math.random() * 10),
                content: 'South Zone late evening: Activity declining. Waste bins ${capacity}% full, collection recommended.'
            },
            {
                location: 'North Zone',
                time: '17:00-19:00',
                match: 88 + Math.floor(Math.random() * 9),
                content: 'North Zone evening hours: High commuter return flow. Bikes ${demand}% utilized, chargers ${util}% active.'
            },
            {
                location: 'East Zone',
                time: '18:00-20:00',
                match: 85 + Math.floor(Math.random() * 11),
                content: 'East Zone evening analysis: Moderate activity levels. Resource allocation balanced across all types.'
            },
            {
                location: 'West Zone',
                time: '17:00-19:00',
                match: 86 + Math.floor(Math.random() * 10),
                content: 'West Zone evening period: Residential activity increasing. Waste generation ${fill}%, bikes in demand.'
            }
        ],
        'high': [
            {
                location: 'Central District',
                time: '12:00-14:00',
                match: 87 + Math.floor(Math.random() * 10),
                content: 'High demand zone in Central District. Current coverage: ${coverage}%. Recommend additional ${resources} resources.'
            },
            {
                location: 'Central District',
                time: '08:00-10:00',
                match: 88 + Math.floor(Math.random() * 9),
                content: 'Central District high morning activity: People flow ${flow}%. All resources deployed at maximum efficiency.'
            },
            {
                location: 'South Zone',
                time: '10:00-12:00',
                match: 84 + Math.floor(Math.random() * 12),
                content: 'South Zone high traffic detected. People flow ${flow}% above average. Resource allocation optimal.'
            },
            {
                location: 'North Zone',
                time: '08:00-10:00',
                match: 85 + Math.floor(Math.random() * 11),
                content: 'North Zone high demand period: Morning commute intensity ${flow}%. Resources ${status}.'
            },
            {
                location: 'East Zone',
                time: '12:00-14:00',
                match: 82 + Math.floor(Math.random() * 13),
                content: 'East Zone midday high activity: Lunch crowd impact. Bins ${capacity}%, bikes ${demand}%.'
            }
        ],
        'demand': [
            {
                location: 'Central District',
                time: '12:00-14:00',
                match: 86 + Math.floor(Math.random() * 10),
                content: 'Central District demand analysis: Lunch peak load ${load}%. Waste ${bins}%, Chargers ${chargers}%, Bikes ${bikes}%.'
            },
            {
                location: 'Central District',
                time: '14:00-16:00',
                match: 83 + Math.floor(Math.random() * 12),
                content: 'Central afternoon demand steady at ${demand}%. All resource types within capacity. No action needed.'
            },
            {
                location: 'North Zone',
                time: '11:00-13:00',
                match: 84 + Math.floor(Math.random() * 11),
                content: 'North Zone demand report: Current load ${load}%. Distribution: Waste ${bins}%, Chargers ${chargers}%, Bikes ${bikes}%.'
            },
            {
                location: 'South Zone',
                time: '14:00-16:00',
                match: 82 + Math.floor(Math.random() * 12),
                content: 'South Zone afternoon demand: Moderate levels. All resources ${status}, coverage ${coverage}%.'
            },
            {
                location: 'West Zone',
                time: '10:00-12:00',
                match: 81 + Math.floor(Math.random() * 13),
                content: 'West Zone mid-morning demand: Residential activity building. Current load ${load}%, trending upward.'
            }
        ],
        'bike': [
            {
                location: 'Central District',
                time: '08:00-10:00',
                match: 91 + Math.floor(Math.random() * 8),
                content: 'Central District bike station: Morning commute peak. ${bikes} bikes in circulation, demand ${demand}% above average.'
            },
            {
                location: 'South Zone',
                time: '08:00-10:00',
                match: 90 + Math.floor(Math.random() * 8),
                content: 'South Zone bike analysis: Utilization at ${util}%. Morning demand increased by ${increase}%. Consider expansion.'
            },
            {
                location: 'North Zone',
                time: '17:00-19:00',
                match: 87 + Math.floor(Math.random() * 10),
                content: 'North Zone evening bike surge: ${demand}% above baseline. Current ${bikes} bikes deployed. Status: ${status}.'
            },
            {
                location: 'East Zone',
                time: '08:00-10:00',
                match: 85 + Math.floor(Math.random() * 11),
                content: 'East Zone bike stations: Morning activity moderate. ${bikes} bikes available, utilization ${util}%.'
            },
            {
                location: 'West Zone',
                time: '18:00-20:00',
                match: 86 + Math.floor(Math.random() * 10),
                content: 'West Zone bike demand: Evening residential usage. Bikes ${demand}% in use, recommend rebalancing.'
            }
        ],
        'charger': [
            {
                location: 'Central District',
                time: '09:00-11:00',
                match: 88 + Math.floor(Math.random() * 10),
                content: 'Central District charger report: ${util}% occupancy. Energy consumption ${energy} kWh. Performance excellent.'
            },
            {
                location: 'Central District',
                time: '18:00-20:00',
                match: 89 + Math.floor(Math.random() * 9),
                content: 'Central evening charging: ${chargers} stations at ${util}% capacity. High demand period, grid balanced.'
            },
            {
                location: 'South Zone',
                time: '18:00-20:00',
                match: 87 + Math.floor(Math.random() * 10),
                content: 'South Zone evening charging peak: ${chargers} stations active. Load distribution: ${dist}%. Grid stable.'
            },
            {
                location: 'North Zone',
                time: '08:00-10:00',
                match: 85 + Math.floor(Math.random() * 11),
                content: 'North Zone morning charging: Commuter vehicles charging. ${chargers} stations, ${util}% occupied.'
            },
            {
                location: 'East Zone',
                time: '10:00-12:00',
                match: 83 + Math.floor(Math.random() * 12),
                content: 'East Zone charger status: Mid-morning usage moderate. Energy consumption ${energy} kWh, efficiency high.'
            },
            {
                location: 'West Zone',
                time: '19:00-21:00',
                match: 84 + Math.floor(Math.random() * 11),
                content: 'West Zone late evening charging: Residential EV charging peak. ${chargers} stations, ${util}% utilization.'
            }
        ],
        'waste': [
            {
                location: 'Central District',
                time: '12:00-14:00',
                match: 89 + Math.floor(Math.random() * 9),
                content: 'Central District waste monitoring: Lunch period. Fill level ${fill}%. Collection efficiency ${eff}%. Schedule optimized.'
            },
            {
                location: 'Central District',
                time: '18:00-20:00',
                match: 88 + Math.floor(Math.random() * 10),
                content: 'Central evening waste bins: High utilization ${capacity}%. ${priority} bins require immediate attention.'
            },
            {
                location: 'North Zone',
                time: '08:00-10:00',
                match: 86 + Math.floor(Math.random() * 11),
                content: 'North Zone morning waste: ${bins} bins at ${capacity}% capacity. Recommend service for ${priority} units.'
            },
            {
                location: 'South Zone',
                time: '12:00-14:00',
                match: 85 + Math.floor(Math.random() * 11),
                content: 'South Zone lunch period: Waste generation high. ${bins} bins, average fill ${fill}%. Collection on schedule.'
            },
            {
                location: 'East Zone',
                time: '14:00-16:00',
                match: 83 + Math.floor(Math.random() * 12),
                content: 'East Zone afternoon waste: Moderate fill levels ${fill}%. All bins within acceptable capacity range.'
            },
            {
                location: 'West Zone',
                time: '19:00-21:00',
                match: 84 + Math.floor(Math.random() * 11),
                content: 'West Zone evening waste: Residential area bins ${capacity}% full. Evening collection recommended.'
            }
        ],
        'coverage': [
            {
                location: 'All Zones',
                time: '00:00-24:00',
                match: 91 + Math.floor(Math.random() * 7),
                content: 'Overall coverage analysis: ${coverage}% service rate achieved. Resource distribution: Optimal across all zones.'
            }
        ],
        'night': [
            {
                location: 'Central District',
                time: '00:00-06:00',
                match: 82 + Math.floor(Math.random() * 13),
                content: 'Central District night period: Minimal activity ${flow}% of daytime. Resources in power-saving mode.'
            },
            {
                location: 'North Zone',
                time: '22:00-02:00',
                match: 79 + Math.floor(Math.random() * 14),
                content: 'North Zone late night: Very low activity. All resources on standby, energy consumption minimized.'
            },
            {
                location: 'South Zone',
                time: '00:00-06:00',
                match: 80 + Math.floor(Math.random() * 13),
                content: 'South Zone overnight: Quiet period. Bins ${capacity}%, bikes secured, chargers available.'
            },
            {
                location: 'All Zones',
                time: '00:00-06:00',
                match: 83 + Math.floor(Math.random() * 12),
                content: 'System-wide night status: All zones in low-activity mode. Maintenance window opportunity.'
            }
        ],
        'lunch': [
            {
                location: 'Central District',
                time: '12:00-14:00',
                match: 88 + Math.floor(Math.random() * 10),
                content: 'Central District lunch period: Steady flow ${flow}% increase. Waste bins ${capacity}% full. Bike availability ${bikes}%.'
            },
            {
                location: 'Central District',
                time: '11:00-13:00',
                match: 87 + Math.floor(Math.random() * 10),
                content: 'Lunch hour in Central: Restaurant district active. Waste generation ${fill}%, bikes in transit ${demand}%.'
            },
            {
                location: 'North Zone',
                time: '12:00-14:00',
                match: 84 + Math.floor(Math.random() * 11),
                content: 'North Zone lunch period: Office area activity. Chargers ${util}% occupied, waste bins ${capacity}%.'
            },
            {
                location: 'South Zone',
                time: '12:00-14:00',
                match: 85 + Math.floor(Math.random() * 11),
                content: 'South Zone midday: Lunch crowd detected. Bike demand ${demand}%, waste collection ${status}.'
            },
            {
                location: 'East Zone',
                time: '11:00-13:00',
                match: 82 + Math.floor(Math.random() * 12),
                content: 'East Zone lunch hours: Moderate activity levels. All resources within normal operating parameters.'
            }
        ],
        'afternoon': [
            {
                location: 'Central District',
                time: '14:00-16:00',
                match: 83 + Math.floor(Math.random() * 12),
                content: 'Central District afternoon: Post-lunch activity settling. Resource utilization ${util}%, coverage stable.'
            },
            {
                location: 'North Zone',
                time: '14:00-16:00',
                match: 81 + Math.floor(Math.random() * 13),
                content: 'North Zone afternoon period: Steady workflow. Bike returns increasing, chargers ${util}% active.'
            },
            {
                location: 'South Zone',
                time: '15:00-17:00',
                match: 82 + Math.floor(Math.random() * 12),
                content: 'South Zone mid-afternoon: Pre-evening ramp up beginning. People flow ${flow}%, resources preparing.'
            },
            {
                location: 'West Zone',
                time: '14:00-16:00',
                match: 80 + Math.floor(Math.random() * 13),
                content: 'West Zone afternoon: Quiet period before evening surge. All systems on standby, maintenance window.'
            }
        ],
        'allocation': [
            {
                location: 'All Zones',
                time: '00:00-24:00',
                match: 89 + Math.floor(Math.random() * 9),
                content: 'System-wide resource allocation: Optimized distribution across all zones. Coverage ${coverage}%, efficiency ${eff}%.'
            },
            {
                location: 'Central District',
                time: '00:00-24:00',
                match: 86 + Math.floor(Math.random() * 10),
                content: 'Central District allocation strategy: Dynamic adjustment based on real-time flow. Performance excellent.'
            },
            {
                location: 'North Zone',
                time: '00:00-24:00',
                match: 84 + Math.floor(Math.random() * 11),
                content: 'North Zone resource distribution: Balanced allocation. ${bins} waste bins, ${chargers} chargers, ${bikes} bikes.'
            }
        ]
    };
    
    // Default generic results for various zones and times
    const genericResults = [
        {
            location: 'Central District',
            time: '10:00-12:00',
            match: 75 + Math.floor(Math.random() * 12),
            content: 'General analysis for Central District: People flow patterns recorded. Resource allocation within normal parameters.'
        },
        {
            location: 'Central District',
            time: '14:00-16:00',
            match: 73 + Math.floor(Math.random() * 13),
            content: 'Central District mid-afternoon: Moderate activity levels. All systems functioning normally. Coverage: ${coverage}%.'
        },
        {
            location: 'North Zone',
            time: '10:00-12:00',
            match: 72 + Math.floor(Math.random() * 14),
            content: 'North Zone mid-morning: Standard operational status. Resources distributed optimally across area.'
        },
        {
            location: 'North Zone',
            time: '14:00-16:00',
            match: 70 + Math.floor(Math.random() * 15),
            content: 'North Zone afternoon: Related information found. Moderate activity, coverage ${coverage}%.'
        },
        {
            location: 'South Zone',
            time: '10:00-12:00',
            match: 74 + Math.floor(Math.random() * 13),
            content: 'South Zone morning hours: System monitoring active. All resource types operational and balanced.'
        },
        {
            location: 'South Zone',
            time: '16:00-18:00',
            match: 71 + Math.floor(Math.random() * 14),
            content: 'South Zone late afternoon: Pre-evening period. Resources preparing for peak hours, status nominal.'
        },
        {
            location: 'East Zone',
            time: '10:00-12:00',
            match: 69 + Math.floor(Math.random() * 16),
            content: 'East Zone mid-morning report: Activity patterns within expected range. No anomalies detected.'
        },
        {
            location: 'East Zone',
            time: '14:00-16:00',
            match: 68 + Math.floor(Math.random() * 16),
            content: 'East Zone afternoon status: General information available. Resource deployment standard for time period.'
        },
        {
            location: 'West Zone',
            time: '09:00-11:00',
            match: 70 + Math.floor(Math.random() * 15),
            content: 'West Zone morning: Residential area activity building. Current allocation adequate for demand level.'
        },
        {
            location: 'West Zone',
            time: '15:00-17:00',
            match: 72 + Math.floor(Math.random() * 14),
            content: 'West Zone mid-afternoon: Query processed. All systems operational, coverage ${coverage}%.'
        },
        {
            location: 'All Zones',
            time: '00:00-24:00',
            match: 76 + Math.floor(Math.random() * 12),
            content: 'System-wide analysis: General information retrieved. Overall performance stable across all zones and time periods.'
        }
    ];
    
    // Find matching templates based on keywords
    let foundTemplates = [];
    for (const keyword in documentTemplates) {
        if (q.includes(keyword)) {
            foundTemplates = foundTemplates.concat(documentTemplates[keyword]);
        }
    }
    
    // If no keyword matches, use all templates for broader search
    if (foundTemplates.length === 0) {
        for (const keyword in documentTemplates) {
            foundTemplates = foundTemplates.concat(documentTemplates[keyword]);
        }
        foundTemplates = foundTemplates.concat(genericResults);
    }
    
    // Filter by location (spatial filter)
    foundTemplates = foundTemplates.filter(template => {
        return allowedLocations.includes(template.location) || template.location === 'All Zones';
    });
    
    // Filter by time (temporal filter)
    foundTemplates = foundTemplates.filter(template => {
        if (template.time === '00:00-24:00') return true; // All-day documents always match
        return allowedTimes.some(allowedTime => {
            return timeRangesOverlap(template.time, allowedTime);
        });
    });
    
    // If no results after filtering, use fuzzy matching to ensure at least 1-2 results
    if (foundTemplates.length === 0) {
        console.log('⚠️ No exact matches, applying fuzzy matching...');
        
        // Relax filters and pick from generic results
        const fuzzyResults = genericResults.filter(template => {
            return allowedLocations.includes(template.location) || template.location === 'All Zones';
        });
        
        // If still no results, return at least 1-2 generic results regardless of filters
        if (fuzzyResults.length === 0) {
            foundTemplates = genericResults.slice(0, 2);
        } else {
            foundTemplates = fuzzyResults.slice(0, Math.min(2, fuzzyResults.length));
        }
    }
    
    // Calculate relevance scores based on query match
    foundTemplates.forEach(template => {
        let relevanceBoost = 0;
        
        // Boost score if query terms appear in location or time
        if (q.includes(template.location.toLowerCase())) relevanceBoost += 10;
        
        // Boost for exact keyword matches
        const keywords = q.split(' ');
        keywords.forEach(kw => {
            if (kw.length > 3 && template.content.toLowerCase().includes(kw)) {
                relevanceBoost += 5;
            }
        });
        
        template.match = Math.min(98, template.match + relevanceBoost);
    });
    
    // Sort by match score
    foundTemplates.sort((a, b) => b.match - a.match);
    
    // Select top 2-5 results
    const numResults = Math.min(2 + Math.floor(Math.random() * 4), foundTemplates.length);
    const selectedTemplates = foundTemplates.slice(0, numResults);
    
    // Generate final results with random values
    selectedTemplates.forEach(template => {
        let content = template.content
            .replace('${query}', query)
            .replace('${flow}', (150 + Math.floor(Math.random() * 80)).toString())
            .replace('${capacity}', (75 + Math.floor(Math.random() * 20)).toString())
            .replace('${bins}', (3 + Math.floor(Math.random() * 5)).toString())
            .replace('${util}', (80 + Math.floor(Math.random() * 18)).toString())
            .replace('${demand}', (40 + Math.floor(Math.random() * 50)).toString())
            .replace('${status}', Math.random() > 0.5 ? 'sufficient' : 'needs attention')
            .replace('${coverage}', (75 + Math.floor(Math.random() * 20)).toString())
            .replace('${resources}', (2 + Math.floor(Math.random() * 4)).toString())
            .replace('${load}', (65 + Math.floor(Math.random() * 30)).toString())
            .replace('${chargers}', (10 + Math.floor(Math.random() * 10)).toString())
            .replace('${bikes}', (15 + Math.floor(Math.random() * 15)).toString())
            .replace('${increase}', (30 + Math.floor(Math.random() * 40)).toString())
            .replace('${energy}', (200 + Math.floor(Math.random() * 150)).toString())
            .replace('${dist}', (60 + Math.floor(Math.random() * 30)).toString())
            .replace('${fill}', (55 + Math.floor(Math.random() * 35)).toString())
            .replace('${eff}', (85 + Math.floor(Math.random() * 12)).toString())
            .replace('${priority}', (2 + Math.floor(Math.random() * 4)).toString())
            .replace('${action}', Math.random() > 0.5 ? 'reallocation' : 'monitoring');
        
        results.push({
            location: template.location,
            time: template.time,
            match: template.match,
            content: content
        });
    });
    
    return results;
}

// Helper function: Get current time range based on current timestep
function getCurrentTimeRange() {
    const currentTimestep = state.data?.timesteps?.[state.currentTimestep];
    if (!currentTimestep) return '12:00-14:00';
    
    const date = new Date(currentTimestep.datetime);
    const hour = date.getHours();
    const nextHour = (hour + 2) % 24;
    
    return `${hour.toString().padStart(2, '0')}:00-${nextHour.toString().padStart(2, '0')}:00`;
}

// Helper function: Get recent time ranges (for last N hours)
function getRecentTimeRanges(hours) {
    const ranges = [];
    const currentTimestep = state.data?.timesteps?.[state.currentTimestep];
    
    if (!currentTimestep) {
        // Default ranges if no data
        return ['08:00-10:00', '10:00-12:00', '12:00-14:00', '14:00-16:00'];
    }
    
    const currentDate = new Date(currentTimestep.datetime);
    const currentHour = currentDate.getHours();
    
    // Generate time ranges for the last N hours
    for (let i = 0; i < Math.min(hours / 2, 12); i++) {
        const startHour = (currentHour - i * 2 + 24) % 24;
        const endHour = (startHour + 2) % 24;
        ranges.push(`${startHour.toString().padStart(2, '0')}:00-${endHour.toString().padStart(2, '0')}:00`);
    }
    
    return ranges;
}

// Helper function: Get all time ranges
function getAllTimeRanges() {
    const ranges = [];
    for (let h = 0; h < 24; h += 2) {
        const end = (h + 2) % 24;
        ranges.push(`${h.toString().padStart(2, '0')}:00-${end.toString().padStart(2, '0')}:00`);
    }
    return ranges;
}

// Helper function: Check if two time ranges overlap
function timeRangesOverlap(range1, range2) {
    const [start1, end1] = range1.split('-').map(t => parseInt(t.split(':')[0]));
    const [start2, end2] = range2.split('-').map(t => parseInt(t.split(':')[0]));
    
    // Handle wrap-around (e.g., 22:00-02:00)
    const normalize = (s, e) => e < s ? [s, e + 24] : [s, e];
    const [s1, e1] = normalize(start1, end1);
    const [s2, e2] = normalize(start2, end2);
    
    return (s1 < e2 && e1 > s2);
}

// Display Retrieval Results
function displayRetrievalResults(results) {
    const container = document.getElementById('retrievalResults');
    container.innerHTML = '';
    
    if (results.length === 0) {
        container.innerHTML = `
            <div style="text-align: center; padding: 40px 20px; color: #94a3b8;">
                <i class="fas fa-inbox" style="font-size: 3em; margin-bottom: 15px; opacity: 0.3;"></i>
                <p style="margin: 0;">No documents found matching your query</p>
            </div>
        `;
        return;
    }
    
    results.forEach((result, idx) => {
        const matchColor = result.match >= 90 ? '#34d399' : 
                          result.match >= 80 ? '#fbbf24' : '#f97316';
        
        const resultDiv = document.createElement('div');
        resultDiv.style.cssText = 'padding: 10px; background: #f1f5f9; border-radius: 5px; margin-bottom: 10px; font-size: 0.85em; animation: fadeIn 0.4s ease-in;';
        resultDiv.style.animationDelay = `${idx * 0.1}s`;
        resultDiv.style.opacity = '0';
        
        resultDiv.innerHTML = `
            <div style="display: flex; justify-content: space-between; margin-bottom: 5px;">
                <strong style="color: #667eea;">📍 ${result.location} | ⏰ ${result.time}</strong>
                <span style="background: ${matchColor}; color: white; padding: 2px 8px; border-radius: 3px; font-size: 0.8em;">${result.match}% Match</span>
            </div>
            <p style="margin: 5px 0; line-height: 1.5;">
                ${result.content}
            </p>
        `;
        
        container.appendChild(resultDiv);
        
        // Trigger animation
        setTimeout(() => {
            resultDiv.style.opacity = '1';
        }, 10);
    });
}

// Update Retrieval Statistics
function updateRetrievalStats(numResults) {
    document.getElementById('statDocs').textContent = (45 + Math.floor(Math.random() * 10)).toString();
    document.getElementById('statTime').textContent = (20 + Math.floor(Math.random() * 8)).toString();
    document.getElementById('statLocs').textContent = (10 + Math.floor(Math.random() * 5)).toString();
}

// Add CSS animation for fade in
const style = document.createElement('style');
style.textContent = `
    @keyframes fadeIn {
        from {
            opacity: 0;
            transform: translateY(10px);
        }
        to {
            opacity: 1;
            transform: translateY(0);
        }
    }
`;
document.head.appendChild(style);

console.log('CTIS Resource Scheduling Demo Initialized');

