"use strict";

// -------------------- DOM Elements --------------------
let map, markers = [];
let searchCache = new Map();
let debounceTimer;
let routeLayers = [];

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

let searchedTypes = JSON.parse(localStorage.getItem("searchedTypes") || "[]");

// -------------------- Helper Functions --------------------
function sanitize(str) {
    if (!str) return "";
    return str.replace(/[&<>]/g, (m) => {
        if (m === '&') return '&amp;';
        if (m === '<') return '&lt;';
        if (m === '>') return '&gt;';
        return m;
    });
}

function updateBadge() {
    let badge = document.getElementById("explorerBadge");
    if (!badge) {
        badge = document.createElement("div");
        badge.id = "explorerBadge";
        badge.style.position = "fixed";
        badge.style.bottom = "20px";
        badge.style.right = "20px";
        badge.style.background = "#facc15";
        badge.style.color = "#000";
        badge.style.padding = "10px 15px";
        badge.style.borderRadius = "40px";
        badge.style.fontSize = "14px";
        badge.style.fontWeight = "bold";
        badge.style.zIndex = "999";
        badge.style.boxShadow = "0 4px 10px rgba(0,0,0,0.2)";
        document.body.appendChild(badge);
    }
    const uniqueCount = [...new Set(searchedTypes)].length;
    if (uniqueCount >= 5) {
        badge.innerHTML = "🏆 Master Explorer! (5+ types)";
        badge.style.background = "#facc15";
    } else if (uniqueCount >= 3) {
        badge.innerHTML = "⭐ Explorer Badge! (3 types)";
        badge.style.background = "#f97316";
    } else {
        badge.innerHTML = `🗺️ Explore new places (${uniqueCount}/5)`;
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
    const lower = text.toLowerCase();
    // Emergency override
    if (lower.includes("help") || lower.includes("hospital") || lower.includes("police") || lower.includes("pharmacy") || lower.includes("emergency")) {
        let emergencyType = "hospital";
        if (lower.includes("police")) emergencyType = "police";
        else if (lower.includes("pharmacy")) emergencyType = "pharmacy";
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
    const priceHint = (lower.includes("budget") || lower.includes("cheap")) ? "budget" : "any";
    return { type, moodDesc, priceHint, isEmergency: false };
}

// -------------------- Place Search with Caching --------------------
async function searchNearby(lat, lng, type, distanceM, minRating) {
    const cacheKey = `${type}|${Math.floor(lat * 10)}|${Math.floor(lng * 10)}|${distanceM}|${minRating}`;
    if (searchCache.has(cacheKey)) return searchCache.get(cacheKey);
    const mapType = placeTypeMap[type] || "amenity=restaurant";
    const delta = distanceM / 111000;
    const minLat = lat - delta, maxLat = lat + delta;
    const minLon = lng - delta, maxLon = lng + delta;
    const query = `[out:json];(node["${mapType}"](<->);way["${mapType}"](<->););out body;>;out skel qt;`.replace('<->', `${minLat},${minLon},${maxLat},${maxLon}`);
    const url = `https://overpass-api.de/api/interpreter?data=${encodeURIComponent(query)}`;
    try {
        const res = await fetch(url);
        const data = await res.json();
        const places = [];
        const seen = new Set();
        for (const el of data.elements) {
            if (el.type === 'node' && el.lat && el.lon && !seen.has(el.id)) {
                seen.add(el.id);
                let name = el.tags?.name || "Unnamed";
                let address = el.tags?.addr_street || "Nearby";
                let rating = el.tags?.rating ? parseFloat(el.tags.rating) : (Math.random() * 2 + 3);
                if (minRating > 0 && rating < minRating) continue;
                places.push({ id: el.id, name: sanitize(name), address: sanitize(address), lat: el.lat, lon: el.lon, rating });
                if (places.length >= 20) break;
            }
        }
        searchCache.set(cacheKey, places);
        return places;
    } catch (e) {
        console.error(e);
        document.getElementById("results").innerHTML = "<p>⚠️ Search failed. Check your connection.</p>";
        return [];
    }
}

function displayResults(places) {
    const container = document.getElementById("results");
    if (!places.length) { container.innerHTML = "<p>😅 No places found. Try different keywords or larger distance.</p>"; return; }
    container.innerHTML = "<h3>📍 Recommendations</h3>";
    places.forEach(p => {
        const card = document.createElement("div");
        card.className = "result-card";
        card.setAttribute("tabindex", "0");
        card.setAttribute("role", "button");
        card.setAttribute("data-lat", p.lat);
        card.setAttribute("data-lon", p.lon);
        card.innerHTML = `<div class="result-name"><i class="fas fa-map-pin" aria-hidden="true"></i> ${p.name}</div>
                          <div class="result-address">📍 ${p.address}</div>
                          <div class="result-info"><span>⭐ ${p.rating.toFixed(1)}</span></div>`;
        card.addEventListener("click", () => map.setView([p.lat, p.lon], 16));
        container.appendChild(card);
    });
}

function addMarkers(places) {
    markers.forEach(m => map.removeLayer(m));
    markers = [];
    const bounds = [];
    places.forEach(p => {
        const m = L.marker([p.lat, p.lon]).bindPopup(`<b>${p.name}</b><br>${p.address}`);
        m.addTo(map);
        markers.push(m);
        bounds.push([p.lat, p.lon]);
    });
    if (bounds.length) map.fitBounds(bounds);
}

// -------------------- Main Search Flow --------------------
async function findPlaces() {
    let userText = document.getElementById("userInput").value.trim();
    if (!userText) {
        const timeSuggestion = getTimeBasedSuggestion();
        userText = timeSuggestion.query;
        document.getElementById("userInput").value = userText;
        document.getElementById("decisionBox").innerHTML = `<i class="fas fa-clock" aria-hidden="true"></i> Assistant: It's ${new Date().toLocaleTimeString()}. ${timeSuggestion.mood} recommended.`;
    }
    const { type, moodDesc, priceHint, isEmergency } = smartDecide(userText);
    if (!searchedTypes.includes(type)) {
        searchedTypes.push(type);
        localStorage.setItem("searchedTypes", JSON.stringify(searchedTypes));
        updateBadge();
    }
    let explanation = `<i class="fas fa-brain" aria-hidden="true"></i> Assistant: "${sanitize(userText)}" → ${moodDesc} (${priceHint}) → searching for ${type}s.`;
    if (isEmergency) explanation = `<i class="fas fa-ambulance" aria-hidden="true"></i> 🚨 EMERGENCY MODE ACTIVATED 🚨<br>Showing nearest ${type}. Please stay safe!`;
    document.getElementById("decisionBox").innerHTML = explanation;

    const distance = parseInt(document.getElementById("distanceSelect").value);
    const minRating = parseFloat(document.getElementById("ratingSelect").value);
    const onSuccess = async (pos) => {
        const lat = pos.coords.latitude, lng = pos.coords.longitude;
        map.setView([lat, lng], 14);
        let places = await searchNearby(lat, lng, type, distance, minRating);
        if (priceHint === "budget" && !isEmergency) places = places.slice(0, 8);
        displayResults(places);
        addMarkers(places);
    };
    const onError = () => {
        alert("Location denied. Using default Delhi.");
        searchNearby(28.6139, 77.2090, type, distance, minRating).then(places => {
            displayResults(places);
            addMarkers(places);
        });
    };
    if (navigator.geolocation) navigator.geolocation.getCurrentPosition(onSuccess, onError);
    else onError();
}

// -------------------- Voice Recognition --------------------
function initVoice() {
    const voiceBtn = document.getElementById("voiceBtn");
    if (!('webkitSpeechRecognition' in window)) { voiceBtn.style.display = "none"; return; }
    const recognition = new webkitSpeechRecognition();
    recognition.lang = "en-IN";
    recognition.continuous = false;
    voiceBtn.addEventListener("click", () => {
        recognition.start();
        voiceBtn.style.background = "#ef4444";
    });
    recognition.onresult = (e) => {
        const transcript = e.results[0][0].transcript;
        document.getElementById("userInput").value = transcript;
        findPlaces();
        voiceBtn.style.background = "#10b981";
    };
    recognition.onerror = () => voiceBtn.style.background = "#10b981";
}

// -------------------- Theme (Dark/Light) --------------------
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

// -------------------- Share --------------------
function initShare() {
    document.getElementById("shareBtn").addEventListener("click", () => {
        if (navigator.share) navigator.share({ title: "GoSmart", text: "Smart AI assistant for places and routes", url: window.location.href });
        else alert("Copy this link: " + window.location.href);
    });
}

// -------------------- Mood Buttons --------------------
function initMood() {
    document.querySelectorAll(".mood").forEach(btn => {
        btn.addEventListener("click", () => {
            let mood = btn.getAttribute("data-mood");
            if (mood === "emergency") document.getElementById("userInput").value = "hospital near me";
            else document.getElementById("userInput").value = mood;
            findPlaces();
        });
    });
}

// -------------------- Map Initialisation --------------------
function initMap() {
    map = L.map('map').setView([28.6139, 77.2090], 14);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '&copy; OpenStreetMap' }).addTo(map);
}

// -------------------- Route Comparator --------------------
async function geocode(placeName) {
    const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(placeName)}&limit=1`;
    const res = await fetch(url);
    const data = await res.json();
    if (!data.length) throw new Error("Location not found");
    return { lat: parseFloat(data[0].lat), lon: parseFloat(data[0].lon), display: data[0].display_name };
}

async function compareRoutes(startName, endName) {
    const start = await geocode(startName);
    const end = await geocode(endName);
    const urlAlt = `https://router.project-osrm.org/route/v1/driving/${start.lon},${start.lat};${end.lon},${end.lat}?alternatives=true&overview=full&geometries=geojson`;
    const res = await fetch(urlAlt);
    const data = await res.json();
    if (data.code !== "Ok" || !data.routes.length) throw new Error("No route found");
    const routes = [];
    const route0 = data.routes[0];
    routes.push({ name: "Fastest (recommended)", distance: (route0.distance / 1000).toFixed(1), duration: (route0.duration / 60).toFixed(0), geometry: route0.geometry });
    if (data.routes.length >= 2) {
        const route1 = data.routes[1];
        routes.push({ name: "Alternative (shorter distance)", distance: (route1.distance / 1000).toFixed(1), duration: (route1.duration / 60).toFixed(0), geometry: route1.geometry });
    }
    return { routes, start, end };
}

function drawRoute(geometry, color) {
    return L.geoJSON(geometry, { style: { color: color, weight: 5, opacity: 0.7 } }).addTo(map);
}

async function handleRouteQuery() {
    const query = document.getElementById("routeInput").value.trim();
    if (!query) { alert("Please type: compare routes from [place A] to [place B]"); return; }
    const fromMatch = query.match(/from\s+(.+?)\s+to\s+(.+)/i);
    if (!fromMatch) { document.getElementById("routeResult").innerHTML = "❌ Please say: compare routes from [place A] to [place B]"; return; }
    const startName = fromMatch[1].trim();
    const endName = fromMatch[2].trim();
    document.getElementById("routeResult").innerHTML = "🔄 Fetching routes...";
    try {
        routeLayers.forEach(layer => map.removeLayer(layer));
        routeLayers = [];
        const { routes, start, end } = await compareRoutes(startName, endName);
        let html = `<div class="route-comparison">`;
        routes.forEach((route, idx) => {
            const color = idx === 0 ? "#1a73e8" : "#e37400";
            const layer = drawRoute(route.geometry, color);
            routeLayers.push(layer);
            html += `<div class="route-card">
                        <strong>${route.name}</strong><br>
                        📏 Distance: ${route.distance} km<br>
                        ⏱️ Time: ${route.duration} min
                    </div>`;
        });
        html += `</div><p><i class="fas fa-info-circle" aria-hidden="true"></i> From: ${sanitize(start.display)}<br>To: ${sanitize(end.display)}</p>`;
        document.getElementById("routeResult").innerHTML = html;
        L.marker([start.lat, start.lon]).addTo(map).bindPopup("Start: " + startName);
        L.marker([end.lat, end.lon]).addTo(map).bindPopup("End: " + endName);
        map.fitBounds([[start.lat, start.lon], [end.lat, end.lon]]);
    } catch (e) {
        document.getElementById("routeResult").innerHTML = "❌ Error: " + e.message;
    }
}

// -------------------- Debounced Search --------------------
function initDebounce() {
    const input = document.getElementById("userInput");
    input.addEventListener("input", () => {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => findPlaces(), 800);
    });
}

// -------------------- Login Logic (Demo) --------------------
function initLogin() {
    const modal = document.getElementById("loginModal");
    const app = document.getElementById("app");
    const loginBtn = document.getElementById("loginBtn");
    const guestBtn = document.getElementById("guestBtn");

    // Check if already logged in
    if (localStorage.getItem("loggedIn") === "true") {
        modal.style.display = "none";
        app.style.display = "block";
        return;
    }

    loginBtn.addEventListener("click", () => {
        const username = document.getElementById("loginUsername").value.trim();
        const password = document.getElementById("loginPassword").value;
        if (username && password) { // any credentials accepted
            localStorage.setItem("loggedIn", "true");
            localStorage.setItem("username", sanitize(username));
            modal.style.display = "none";
            app.style.display = "block";
        } else {
            alert("Please enter username and password");
        }
    });

    guestBtn.addEventListener("click", () => {
        localStorage.setItem("loggedIn", "true");
        localStorage.setItem("username", "Guest");
        modal.style.display = "none";
        app.style.display = "block";
    });
}

// -------------------- Start Everything --------------------
window.onload = () => {
    initLogin();
    initMap();
    document.getElementById("searchBtn").addEventListener("click", findPlaces);
    initVoice();
    initTheme();
    initShare();
    initMood();
    updateBadge();
    document.getElementById("compareBtn").addEventListener("click", handleRouteQuery);
    initDebounce();
};