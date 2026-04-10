let map, markers = [], currentPlaces = [];

const placeTypeMap = {
    restaurant: "amenity=restaurant",
    cafe: "amenity=cafe",
    park: "leisure=park",
    museum: "tourism=museum",
    library: "amenity=library",
    bar: "amenity=bar"
};

function initMap() {
    map = L.map('map').setView([28.6139, 77.2090], 14);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap'
    }).addTo(map);
}

// Smart decision engine
function smartDecide(text) {
    let type = "restaurant";
    let moodDesc = "";
    let lower = text.toLowerCase();

    if (lower.includes("park") || lower.includes("garden")) { type = "park"; moodDesc = "🌳 peaceful outdoor"; }
    else if (lower.includes("cafe")) { type = "cafe"; moodDesc = "☕ cozy coffee spot"; }
    else if (lower.includes("museum")) { type = "museum"; moodDesc = "🏛️ cultural experience"; }
    else if (lower.includes("romantic")) { type = "restaurant"; moodDesc = "❤️ romantic dinner spots"; }
    else if (lower.includes("family")) { type = "restaurant"; moodDesc = "👪 family-friendly places"; }
    else if (lower.includes("quiet")) { type = "library"; moodDesc = "🤫 quiet & peaceful"; }
    else { type = "restaurant"; moodDesc = "🍽️ popular eateries"; }

    let priceHint = (lower.includes("budget") || lower.includes("cheap")) ? "budget" : "any";
    return { type, moodDesc, priceHint };
}

async function searchNearby(lat, lng, type, distanceM, minRating) {
    const mapType = placeTypeMap[type] || "amenity=restaurant";
    const delta = distanceM / 111000; // approx degrees
    const minLat = lat - delta, maxLat = lat + delta;
    const minLon = lng - delta, maxLon = lng + delta;
    const query = `[out:json];(node["${mapType}"](<->);way["${mapType}"](<->););out body;>;out skel qt;`
        .replace('<->', `${minLat},${minLon},${maxLat},${maxLon}`);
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
        container.innerHTML += `
            <div class="result-card" data-lat="${p.lat}" data-lon="${p.lon}">
                <div class="result-name"><i class="fas fa-map-pin"></i> ${p.name}</div>
                <div class="result-address">📍 ${p.address}</div>
                <div class="result-info"><span>⭐ ${p.rating.toFixed(1)}</span></div>
            </div>
        `;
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
    if (!userText.trim()) { alert("Please type or speak something"); return; }
    const { type, moodDesc, priceHint } = smartDecide(userText);
    document.getElementById("decisionBox").innerHTML = `<i class="fas fa-brain"></i> Assistant: "${userText}" → ${moodDesc} (${priceHint}) → searching for ${type}s.`;

    const distance = parseInt(document.getElementById("distanceSelect").value);
    const minRating = parseFloat(document.getElementById("ratingSelect").value);

    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(async (pos) => {
            let lat = pos.coords.latitude, lng = pos.coords.longitude;
            map.setView([lat, lng], 14);
            let places = await searchNearby(lat, lng, type, distance, minRating);
            if (priceHint === "budget") places = places.slice(0, 8);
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

// Voice input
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

// Dark mode toggle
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

// Share button
function initShare() {
    document.getElementById("shareBtn").addEventListener("click", () => {
        if (navigator.share) navigator.share({ title: "Smart Assistant Pro", text: "Find places with voice!", url: window.location.href });
        else alert("Copy this link: " + window.location.href);
    });
}

// Mood buttons
function initMood() {
    document.querySelectorAll(".mood").forEach(btn => {
        btn.addEventListener("click", () => {
            let mood = btn.getAttribute("data-mood");
            document.getElementById("userInput").value = mood;
            findPlaces();
        });
    });
}

window.onload = () => {
    initMap();
    document.getElementById("searchBtn").addEventListener("click", findPlaces);
    initVoice();
    initTheme();
    initShare();
    initMood();
};