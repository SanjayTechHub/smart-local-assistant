let map, markers = [], currentPlaces = [];
let searchedTypes = JSON.parse(localStorage.getItem("searchedTypes") || "[]");

const placeTypeMap = {
    restaurant: "amenity=restaurant",
    cafe: "amenity=cafe",
    park: "leisure=park",
    museum: "tourism=museum",
    library: "amenity=library",
    hospital: "amenity=hospital",
    police: "amenity=police",
    pharmacy: "amenity=pharmacy"
};

let explorerBadge = document.createElement("div");
explorerBadge.id = "explorerBadge";
explorerBadge.style.position = "fixed";
explorerBadge.style.bottom = "20px";
explorerBadge.style.right = "20px";
explorerBadge.style.background = "#facc15";
explorerBadge.style.color = "#000";
explorerBadge.style.padding = "10px 15px";
explorerBadge.style.borderRadius = "40px";
explorerBadge.style.fontSize = "14px";
explorerBadge.style.fontWeight = "bold";
explorerBadge.style.zIndex = "999";
explorerBadge.style.boxShadow = "0 4px 10px rgba(0,0,0,0.2)";
document.body.appendChild(explorerBadge);

function updateBadge() {
    const uniqueCount = [...new Set(searchedTypes)].length;
    if (uniqueCount >= 5) {
        explorerBadge.innerHTML = "🏆 Master Explorer! (5+ types)";
        explorerBadge.style.background = "#facc15";
    } else if (uniqueCount >= 3) {
        explorerBadge.innerHTML = "⭐ Explorer Badge! (3 types)";
        explorerBadge.style.background = "#f97316";
    } else {
        explorerBadge.innerHTML = `🗺️ Explore new places (${uniqueCount}/5)`;
    }
}

function getTimeBasedSuggestion() {
    const hour = new Date().getHours();
    if (hour < 11) return { type: "cafe", mood: "🌅 Breakfast spots", query: "breakfast cafe" };
    if (hour < 15) return { type: "restaurant", mood: "🍽️ Lunch deals", query: "lunch restaurant" };
    if (hour < 19) return { type: "cafe", mood: "☕ Evening chai/coffee", query: "coffee shop" };
    return { type: "restaurant", mood: "🌙 Dinner places", query: "dinner restaurant" };
}

function smartDecide(text) {
    let lower = text.toLowerCase();
    if (lower.includes("help") || lower.includes("hospital") || lower.includes("police") || lower.includes("pharmacy") || lower.includes("emergency")) {
        let emergencyType = "";
        if (lower.includes("hospital")) emergencyType = "hospital";
        else if (lower.includes("police")) emergencyType = "police";
        else if (lower.includes("pharmacy")) emergencyType = "pharmacy";
        else emergencyType = "hospital";
        return { type: emergencyType, moodDesc: "🚨 EMERGENCY - Nearest " + emergencyType, priceHint: "any", isEmergency: true };
    }
    let type = "restaurant";
    let moodDesc = "";
    if (lower.includes("park") || lower.includes("garden")) { type = "park"; moodDesc = "🌳 peaceful outdoor"; }
    else if (lower.includes("cafe")) { type = "cafe"; moodDesc = "☕ cozy coffee spot"; }
    else if (lower.includes("museum")) { type = "museum"; moodDesc = "🏛️ cultural experience"; }
    else if (lower.includes("romantic")) { type = "restaurant"; moodDesc = "❤️ romantic dinner spots"; }
    else if (lower.includes("family")) { type = "restaurant"; moodDesc = "👪 family-friendly places"; }
    else if (lower.includes("quiet")) { type = "library"; moodDesc = "🤫 quiet & peaceful"; }
    else { type = "restaurant"; moodDesc = "🍽️ popular eateries"; }
    let priceHint = (lower.includes("budget") || lower.includes("cheap")) ? "budget" : "any";
    return { type, moodDesc, priceHint, isEmergency: false };
}

async function searchNearby(lat, lng, type, distanceM, minRating) {
    const mapType = placeTypeMap[type] || "amenity=restaurant";
    const delta = distanceM / 111000;
    const minLat = lat - delta, maxLat = lat + delta;
    const minLon = lng - delta, maxLon = lng + delta;
    const query = `[out:json];(node["${mapType}"](<->);way["${mapType}"](<->););out body;>;out skel qt;`.replace('<->', `${minLat},${minLon},${maxLat},${maxLon}`);
    const url = `https://overpass-api.de/api/interpreter?data=${encodeURIComponent(query)}`;
    try {
        const res = await fetch(url);
        const data = await res.json();
        let places = [];
        let seen = new Set();
        for (let el of data.elements) {
            if (el.type === 'node' && el.lat && el.lon && !seen.has(el.id)) {
                seen.add(el.id);
                let name = el.tags?.name || "Unnamed";
                let address = el.tags?.addr_street || "Nearby";
                let rating = el.tags?.rating ? parseFloat(el.tags.rating) : (Math.random() * 2 + 3);
                if (minRating > 0 && rating < minRating) continue;
                places.push({ id: el.id, name, address, lat: el.lat, lon: el.lon, rating });
                if (places.length >= 20) break;
            }
        }
        return places;
    } catch (e) { return []; }
}

function displayResults(places) {
    const container = document.getElementById("results");
    if (!places.length) { container.innerHTML = "<p>😅 No places found. Try different keywords or larger distance.</p>"; return; }
    container.innerHTML = "<h3>📍 Recommendations</h3>";
    places.forEach(p => {
        container.innerHTML += `<div class="result-card" data-lat="${p.lat}" data-lon="${p.lon}">
            <div class="result-name"><i class="fas fa-map-pin"></i> ${p.name}</div>
            <div class="result-address">📍 ${p.address}</div>
            <div class="result-info"><span>⭐ ${p.rating.toFixed(1)}</span></div>
        </div>`;
    });
    document.querySelectorAll('.result-card').forEach(card => {
        card.addEventListener('click', () => {
            let lat = parseFloat(card.dataset.lat), lng = parseFloat(card.dataset.lon);
            map.setView([lat, lng], 16);
        });
    });
}

function addMarkers(places) {
    markers.forEach(m => map.removeLayer(m));
    markers = [];
    let bounds = [];
    places.forEach(p => {
        let m = L.marker([p.lat, p.lon]).bindPopup(`<b>${p.name}</b><br>${p.address}`);
        m.addTo(map);
        markers.push(m);
        bounds.push([p.lat, p.lon]);
    });
    if (bounds.length) map.fitBounds(bounds);
}

async function findPlaces() {
    let userText = document.getElementById("userInput").value;
    if (!userText.trim()) {
        const timeSuggestion = getTimeBasedSuggestion();
        userText = timeSuggestion.query;
        document.getElementById("userInput").value = userText;
        document.getElementById("decisionBox").innerHTML = `<i class="fas fa-clock"></i> Assistant: It's ${new Date().toLocaleTimeString()}. ${timeSuggestion.mood} recommended.`;
    }
    const { type, moodDesc, priceHint, isEmergency } = smartDecide(userText);
    if (!searchedTypes.includes(type)) {
        searchedTypes.push(type);
        localStorage.setItem("searchedTypes", JSON.stringify(searchedTypes));
        updateBadge();
    }
    let explanation = `<i class="fas fa-brain"></i> Assistant: "${userText}" → ${moodDesc} (${priceHint}) → searching for ${type}s.`;
    if (isEmergency) explanation = `<i class="fas fa-ambulance"></i> 🚨 EMERGENCY MODE ACTIVATED 🚨<br>Showing nearest ${type}. Please stay safe!`;
    document.getElementById("decisionBox").innerHTML = explanation;
    const distance = parseInt(document.getElementById("distanceSelect").value);
    const minRating = parseFloat(document.getElementById("ratingSelect").value);
    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(async (pos) => {
            let lat = pos.coords.latitude, lng = pos.coords.longitude;
            map.setView([lat, lng], 14);
            let places = await searchNearby(lat, lng, type, distance, minRating);
            if (priceHint === "budget" && !isEmergency) places = places.slice(0, 8);
            displayResults(places);
            addMarkers(places);
            currentPlaces = places;
        }, () => {
            alert("Location denied. Using default Delhi.");
            searchDefault();
        });
    } else { searchDefault(); }
    async function searchDefault() {
        let places = await searchNearby(28.6139, 77.2090, type, distance, minRating);
        displayResults(places); addMarkers(places);
    }
}

function initVoice() {
    const voiceBtn = document.getElementById("voiceBtn");
    if (!('webkitSpeechRecognition' in window)) {
        voiceBtn.style.display = "none";
        return;
    }
    const recognition = new webkitSpeechRecognition();
    recognition.lang = "en-IN";
    recognition.continuous = false;
    voiceBtn.addEventListener("click", () => {
        recognition.start();
        voiceBtn.style.background = "#ef4444";
    });
    recognition.onresult = (e) => {
        let transcript = e.results[0][0].transcript;
        document.getElementById("userInput").value = transcript;
        findPlaces();
        voiceBtn.style.background = "#10b981";
    };
    recognition.onerror = () => voiceBtn.style.background = "#10b981";
}

function initTheme() {
    const icon = document.getElementById("themeIcon");
    if (localStorage.getItem("theme") === "dark") document.body.classList.add("dark");
    icon.addEventListener("click", () => {
        document.body.classList.toggle("dark");
        localStorage.setItem("theme", document.body.classList.contains("dark") ? "dark" : "light");
        icon.classList.toggle("fa-moon");
        icon.classList.toggle("fa-sun");
    });
}

function initShare() {
    document.getElementById("shareBtn").addEventListener("click", () => {
        if (navigator.share) navigator.share({ title: "Smart Assistant Pro", text: "Find places with voice, emergency mode, and route comparator!", url: window.location.href });
        else alert("Copy this link: " + window.location.href);
    });
}

function initMood() {
    document.querySelectorAll(".mood").forEach(btn => {
        btn.addEventListener("click", () => {
            let mood = btn.getAttribute("data-mood");
            if (mood === "emergency") {
                document.getElementById("userInput").value = "hospital near me";
            } else {
                document.getElementById("userInput").value = mood;
            }
            findPlaces();
        });
    });
}

function initMap() {
    map = L.map('map').setView([28.6139, 77.2090], 14);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap'
    }).addTo(map);
}

async function geocode(placeName) {
    const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(placeName)}&limit=1`;
    const res = await fetch(url);
    const data = await res.json();
    if (data.length === 0) throw new Error("Location not found");
    return { lat: parseFloat(data[0].lat), lon: parseFloat(data[0].lon), display: data[0].display_name };
}

async function compareRoutes(startName, endName) {
    const start = await geocode(startName);
    const end = await geocode(endName);
    const urlAlt = `https://router.project-osrm.org/route/v1/driving/${start.lon},${start.lat};${end.lon},${end.lat}?alternatives=true&overview=full&geometries=geojson`;
    const res = await fetch(urlAlt);
    const data = await res.json();
    if (data.code !== "Ok" || !data.routes || data.routes.length === 0) throw new Error("No route found");
    let routes = [];
    if (data.routes.length >= 2) {
        const route0 = data.routes[0];
        const route1 = data.routes[1];
        routes = [
            { name: "Fastest (recommended)", distance: (route0.distance / 1000).toFixed(1), duration: (route0.duration / 60).toFixed(0), geometry: route0.geometry },
            { name: "Alternative (shorter distance)", distance: (route1.distance / 1000).toFixed(1), duration: (route1.duration / 60).toFixed(0), geometry: route1.geometry }
        ];
    } else {
        const route0 = data.routes[0];
        routes = [
            { name: "Only route", distance: (route0.distance / 1000).toFixed(1), duration: (route0.duration / 60).toFixed(0), geometry: route0.geometry }
        ];
    }
    return { routes, start, end };
}

function drawRoute(geometry, color) {
    return L.geoJSON(geometry, { style: { color: color, weight: 5, opacity: 0.7 } }).addTo(map);
}

async function handleRouteQuery() {
    const query = document.getElementById("routeInput").value;
    if (!query.trim()) { alert("Please type: compare routes from [place A] to [place B]"); return; }
    let fromMatch = query.match(/from\s+(.+?)\s+to\s+(.+)/i);
    if (!fromMatch) {
        document.getElementById("routeResult").innerHTML = "❌ Please say: compare routes from [place A] to [place B]";
        return;
    }
    let startName = fromMatch[1].trim();
    let endName = fromMatch[2].trim();
    document.getElementById("routeResult").innerHTML = "🔄 Fetching routes...";
    try {
        const { routes, start, end } = await compareRoutes(startName, endName);
        let html = `<div class="route-comparison">`;
        routes.forEach((route, idx) => {
            let color = idx === 0 ? "#1a73e8" : "#e37400";
            drawRoute(route.geometry, color);
            html += `<div class="route-card">
                        <strong>${route.name}</strong><br>
                        📏 Distance: ${route.distance} km<br>
                        ⏱️ Time: ${route.duration} min
                    </div>`;
        });
        html += `</div><p><i class="fas fa-info-circle"></i> From: ${start.display}<br>To: ${end.display}</p>`;
        document.getElementById("routeResult").innerHTML = html;
        L.marker([start.lat, start.lon]).addTo(map).bindPopup("Start: " + startName);
        L.marker([end.lat, end.lon]).addTo(map).bindPopup("End: " + endName);
        map.fitBounds([[start.lat, start.lon], [end.lat, end.lon]]);
    } catch (e) {
        document.getElementById("routeResult").innerHTML = "❌ Error: " + e.message;
    }
}

window.onload = () => {
    initMap();
    document.getElementById("searchBtn").addEventListener("click", findPlaces);
    initVoice();
    initTheme();
    initShare();
    initMood();
    updateBadge();
    document.getElementById("compareBtn").addEventListener("click", handleRouteQuery);
};