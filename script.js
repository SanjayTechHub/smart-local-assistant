"use strict";

let map, placesService, directionsService, directionsRenderer, markers = [];
let searchCache = new Map();

// ---------- LIVE STATUS SIMULATION (crowd / wait times) ----------
let statusInterval;
function startStatusSimulation() {
    // Simulate real‑time crowd data for exit, restroom, food
    function updateStatus() {
        // Random but realistic values
        const exitCrowd = Math.floor(Math.random() * 100);
        const restroomCrowd = Math.floor(Math.random() * 80);
        const foodCrowd = Math.floor(Math.random() * 90);

        // Wait times based on crowd level (minutes)
        const exitWait = Math.floor(exitCrowd / 15);
        const restroomWait = Math.floor(restroomCrowd / 20);
        const foodWait = Math.floor(foodCrowd / 12);

        // Update DOM
        document.getElementById("exitTime").innerText = exitWait + " min";
        document.getElementById("restroomTime").innerText = restroomWait + " min";
        document.getElementById("foodTime").innerText = foodWait + " min";

        // Crowd level texts and colors
        const getCrowdInfo = (crowd) => {
            if (crowd > 70) return { text: "🔴 High", class: "high-crowd" };
            if (crowd > 40) return { text: "🟡 Medium", class: "medium-crowd" };
            return { text: "🟢 Low", class: "low-crowd" };
        };
        const exitInfo = getCrowdInfo(exitCrowd);
        const restroomInfo = getCrowdInfo(restroomCrowd);
        const foodInfo = getCrowdInfo(foodCrowd);

        const exitSpan = document.getElementById("exitCrowd");
        const restroomSpan = document.getElementById("restroomCrowd");
        const foodSpan = document.getElementById("foodCrowd");

        exitSpan.innerHTML = exitInfo.text;
        restroomSpan.innerHTML = restroomInfo.text;
        foodSpan.innerHTML = foodInfo.text;

        exitSpan.className = "crowd-badge " + exitInfo.class;
        restroomSpan.className = "crowd-badge " + restroomInfo.class;
        foodSpan.className = "crowd-badge " + foodInfo.class;

        document.getElementById("lastUpdate").innerText = "Just now";
    }
    updateStatus();
    if (statusInterval) clearInterval(statusInterval);
    statusInterval = setInterval(updateStatus, 10000); // every 10 seconds
}

// ---------- SANITIZE ----------
function sanitize(str) {
    if (!str) return "";
    return str.replace(/[&<>]/g, (m) => {
        if (m === '&') return '&amp;';
        if (m === '<') return '&lt;';
        if (m === '>') return '&gt;';
        return m;
    });
}

// ---------- MAP & PLACES SEARCH ----------
function initMap() {
    const center = { lat: 28.6139, lng: 77.2090 };
    map = new google.maps.Map(document.getElementById("map"), {
        center: center,
        zoom: 13,
        mapId: "smart_assistant_map"
    });
    placesService = new google.maps.places.PlacesService(map);
    directionsService = new google.maps.DirectionsService();
    directionsRenderer = new google.maps.DirectionsRenderer({ map: map, suppressMarkers: false });
}

function searchNearby(query, location, radius = 1500) {
    const cacheKey = `${query}|${location.lat}|${location.lng}|${radius}`;
    if (searchCache.has(cacheKey)) {
        displayResults(searchCache.get(cacheKey));
        return;
    }
    const request = {
        location: location,
        radius: radius,
        keyword: query,
        type: ['restaurant', 'cafe', 'hospital', 'park', 'museum', 'shopping_mall']
    };
    placesService.nearbySearch(request, (results, status) => {
        if (status === google.maps.places.PlacesServiceStatus.OK && results) {
            const filtered = results.slice(0, 15);
            searchCache.set(cacheKey, filtered);
            displayResults(filtered);
            addMarkers(filtered);
        } else {
            document.getElementById("results").innerHTML = "<p>❌ No places found. Try different keywords.</p>";
        }
    });
}

function displayResults(places) {
    const container = document.getElementById("results");
    if (!places.length) { container.innerHTML = "<p>😅 No results</p>"; return; }
    container.innerHTML = "<h3>📍 Nearby Places</h3>";
    places.forEach(place => {
        const price = place.price_level ? "$".repeat(place.price_level) : "N/A";
        const rating = place.rating ? place.rating + " ⭐" : "No rating";
        const card = document.createElement("div");
        card.className = "result-card";
        card.innerHTML = `<b>${place.name}</b><br>${place.vicinity || "Address not available"}<br>💰 ${price} | ⭐ ${rating}`;
        card.addEventListener("click", () => {
            map.setCenter(place.geometry.location);
            map.setZoom(16);
        });
        container.appendChild(card);
    });
}

function addMarkers(places) {
    markers.forEach(m => m.setMap(null));
    markers = [];
    const bounds = new google.maps.LatLngBounds();
    places.forEach(place => {
        const marker = new google.maps.Marker({
            position: place.geometry.location,
            map: map,
            title: place.name,
            animation: google.maps.Animation.DROP
        });
        markers.push(marker);
        bounds.extend(place.geometry.location);
    });
    map.fitBounds(bounds);
}

// ---------- ROUTING ----------
async function geocode(placeName) {
    const geocoder = new google.maps.Geocoder();
    return new Promise((resolve, reject) => {
        geocoder.geocode({ address: placeName }, (results, status) => {
            if (status === "OK" && results[0]) {
                resolve(results[0].geometry.location);
            } else {
                reject("Location not found");
            }
        });
    });
}

async function getRoute(origin, destination, travelMode = "WALKING") {
    const request = {
        origin: origin,
        destination: destination,
        travelMode: google.maps.TravelMode[travelMode]
    };
    return new Promise((resolve, reject) => {
        directionsService.route(request, (result, status) => {
            if (status === "OK") resolve(result);
            else reject("Route error");
        });
    });
}

async function handleRouteQuery(queryText) {
    const match = queryText.match(/from\s+(.+?)\s+to\s+(.+)/i);
    if (!match) {
        document.getElementById("voiceResult").innerHTML = "❌ Please say: from [place A] to [place B]";
        return;
    }
    const originName = match[1].trim();
    const destName = match[2].trim();
    document.getElementById("voiceResult").innerHTML = "🔄 Fetching route...";
    try {
        const origin = await geocode(originName);
        const dest = await geocode(destName);
        const route = await getRoute(origin, dest, "WALKING");
        directionsRenderer.setDirections(route);
        const distance = route.routes[0].legs[0].distance.text;
        const duration = route.routes[0].legs[0].duration.text;
        document.getElementById("voiceResult").innerHTML = `🚶 ${originName} → ${destName}<br>📏 ${distance} · ⏱️ ${duration}`;
    } catch (err) {
        document.getElementById("voiceResult").innerHTML = "❌ " + err;
    }
}

// ---------- VOICE COMMANDS ----------
function processVoiceCommand(transcript) {
    const lower = transcript.toLowerCase();
    if (lower.includes("find") || lower.includes("near me")) {
        const query = transcript.replace(/find|near me|please/gi, "").trim();
        document.getElementById("placeInput").value = query;
        document.getElementById("searchBtn").click();
    } else if (lower.includes("from") && lower.includes("to")) {
        handleRouteQuery(transcript);
    } else if (lower.includes("emergency") || lower.includes("hospital")) {
        document.getElementById("placeInput").value = "hospital";
        document.getElementById("searchBtn").click();
    } else {
        document.getElementById("voiceResult").innerHTML = "❌ Say: 'find cafe near me' or 'from A to B'";
    }
}

// ---------- BUTTON HANDLERS ----------
function initSearch() {
    document.getElementById("searchBtn").addEventListener("click", () => {
        const query = document.getElementById("placeInput").value.trim();
        if (!query) return;
        if (navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(pos => {
                const loc = { lat: pos.coords.latitude, lng: pos.coords.longitude };
                searchNearby(query, loc);
            }, () => {
                searchNearby(query, { lat: 28.6139, lng: 77.2090 });
            });
        } else {
            searchNearby(query, { lat: 28.6139, lng: 77.2090 });
        }
    });
}

function initRoute() {
    document.getElementById("routeBtn").addEventListener("click", () => {
        const input = document.getElementById("routeInput").value.trim();
        if (input) handleRouteQuery(input);
    });
}

function initEmergency() {
    document.getElementById("emergencyBtn").addEventListener("click", () => {
        if (navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(pos => {
                const loc = { lat: pos.coords.latitude, lng: pos.coords.longitude };
                searchNearby("hospital", loc);
            }, () => {
                searchNearby("hospital", { lat: 28.6139, lng: 77.2090 });
            });
        } else {
            searchNearby("hospital", { lat: 28.6139, lng: 77.2090 });
        }
        document.getElementById("voiceResult").innerHTML = "🚨 Emergency: Showing nearest hospitals.";
    });
}

function initFindNearby() {
    document.getElementById("findNearbyBtn").addEventListener("click", () => {
        const query = document.getElementById("placeInput").value.trim();
        if (!query) { alert("Enter a place type first"); return; }
        if (navigator.geolocation) {
            navigator.geolocation.getCurrentPosition(pos => {
                const loc = { lat: pos.coords.latitude, lng: pos.coords.longitude };
                searchNearby(query, loc);
            }, () => {
                searchNearby(query, { lat: 28.6139, lng: 77.2090 });
            });
        } else {
            searchNearby(query, { lat: 28.6139, lng: 77.2090 });
        }
    });
}

function initCompareRoutes() {
    document.getElementById("compareRoutesBtn").addEventListener("click", () => {
        const input = document.getElementById("routeInput").value.trim();
        if (!input) { alert("Enter route like 'from A to B'"); return; }
        handleRouteQuery(input);
    });
}

// ---------- VOICE RECOGNITION ----------
function initVoice() {
    const btn = document.getElementById("voiceBtn");
    if (!('webkitSpeechRecognition' in window)) { btn.style.display = "none"; return; }
    const recognition = new webkitSpeechRecognition();
    recognition.lang = "en-IN";
    btn.addEventListener("click", () => {
        recognition.start();
        btn.style.background = "#ef4444";
    });
    recognition.onresult = (e) => {
        const transcript = e.results[0][0].transcript;
        processVoiceCommand(transcript);
        btn.style.background = "#3b82f6";
    };
    recognition.onerror = () => btn.style.background = "#3b82f6";
}

// ---------- DARK MODE ----------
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

// ---------- LOGIN ----------
function initLogin() {
    const modal = document.getElementById("loginModal");
    const app = document.getElementById("app");
    if (localStorage.getItem("loggedIn") === "true") {
        modal.style.display = "none";
        app.style.display = "block";
        return;
    }
    document.getElementById("loginBtn").addEventListener("click", () => {
        const user = document.getElementById("loginUsername").value.trim();
        const pass = document.getElementById("loginPassword").value;
        if (user && pass) {
            localStorage.setItem("loggedIn", "true");
            localStorage.setItem("username", sanitize(user));
            modal.style.display = "none";
            app.style.display = "block";
        } else alert("Enter any username & password");
    });
    document.getElementById("guestBtn").addEventListener("click", () => {
        localStorage.setItem("loggedIn", "true");
        localStorage.setItem("username", "Guest");
        modal.style.display = "none";
        app.style.display = "block";
    });
}

// ---------- NOTIFICATIONS ----------
function startNotifications() {
    setInterval(() => {
        const msgs = ["💡 Tip: Say 'find cafe near me'", "🗺️ You can compare routes: 'from A to B'", "🚨 Emergency button shows nearest hospitals"];
        const msg = msgs[Math.floor(Math.random() * msgs.length)];
        const notif = document.getElementById("notification");
        notif.innerText = msg;
        notif.style.display = "block";
        setTimeout(() => notif.style.display = "none", 4000);
    }, 45000);
}

// ---------- INITIALISE ALL ----------
window.onload = () => {
    initLogin();
    initMap();
    initSearch();
    initRoute();
    initEmergency();
    initFindNearby();
    initCompareRoutes();
    initVoice();
    initTheme();
    startNotifications();
    startStatusSimulation();  // start live status panel
};