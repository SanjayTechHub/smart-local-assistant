let map;
let markers = [];

const placeTypeMapping = {
    restaurant: "amenity=restaurant",
    cafe: "amenity=cafe",
    park: "leisure=park",
    museum: "tourism=museum",
    library: "amenity=library",
    fast_food: "amenity=fast_food"
};

function initMap() {
    map = L.map('map').setView([28.6139, 77.2090], 14);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(map);
}

function makeDecision(userText) {
    const text = userText.toLowerCase();
    let placeType = "restaurant";
    let explanation = "";

    if (text.includes("park") || text.includes("garden")) {
        placeType = "park";
        explanation = "🌳 You want a park or garden";
    }
    else if (text.includes("cafe") || text.includes("coffee")) {
        placeType = "cafe";
        explanation = "☕ You want a cafe";
    }
    else if (text.includes("museum") || text.includes("gallery")) {
        placeType = "museum";
        explanation = "🏛️ You want a museum";
    }
    else if (text.includes("library") || text.includes("book")) {
        placeType = "library";
        explanation = "📚 You want a library";
    }
    else if (text.includes("fast food") || text.includes("burger") || text.includes("pizza")) {
        placeType = "fast_food";
        explanation = "🍔 You want fast food";
    }
    else {
        placeType = "restaurant";
        explanation = "🍽️ You want a restaurant or food place";
    }

    if (text.includes("cheap") || text.includes("budget")) {
        explanation += " → 💰 Looking for budget-friendly places";
    }
    else if (text.includes("fancy") || text.includes("expensive")) {
        explanation += " → ✨ Looking for higher-end places";
    }
    else {
        explanation += " → Showing all price ranges";
    }

    return { placeType, explanation };
}

async function searchNearby(location, type) {
    const mapType = placeTypeMapping[type] || "amenity=restaurant";
    const lat = location.lat;
    const lng = location.lng;
    const delta = 0.0135;

    const minLat = lat - delta;
    const maxLat = lat + delta;
    const minLon = lng - delta;
    const maxLon = lng + delta;

    const query = `[out:json];(node["${mapType}"](<->);way["${mapType}"](<->);relation["${mapType}"](<->););out body;>;out skel qt;`
        .replace('<->', `${minLat},${minLon},${maxLat},${maxLon}`);

    const overpassUrl = `https://overpass-api.de/api/interpreter?data=${encodeURIComponent(query)}`;

    try {
        const response = await fetch(overpassUrl);
        const data = await response.json();

        if (data.elements && data.elements.length > 0) {
            const places = [];
            const seen = new Set();

            for (let element of data.elements) {
                if (element.type === 'node' && element.lat && element.lon && !seen.has(element.id)) {
                    seen.add(element.id);
                    let name = element.tags?.name || "Unnamed place";
                    let address = element.tags?.addr_street || element.tags?.addr_city || "Nearby";

                    places.push({
                        id: element.id,
                        name: name,
                        address: address,
                        lat: element.lat,
                        lon: element.lon,
                        type: type
                    });

                    if (places.length >= 15) break;
                }
            }

            if (places.length === 0) {
                document.getElementById("results").innerHTML = "<p>😅 No places found. Try different keywords!</p>";
            } else {
                displayResults(places);
                addMarkers(places);
            }
        } else {
            document.getElementById("results").innerHTML = "<p>😅 No places found. Try different keywords!</p>";
        }
    } catch (error) {
        document.getElementById("results").innerHTML = "<p>❌ Error searching. Please try again.</p>";
    }
}

function displayResults(places) {
    const resultsDiv = document.getElementById("results");
    resultsDiv.innerHTML = "<h3>📍 Recommended Places</h3>";

    places.forEach(place => {
        resultsDiv.innerHTML += `
            <div class="result-card" data-lat="${place.lat}" data-lon="${place.lon}">
                <div class="result-name">${place.name}</div>
                <div class="result-address">📍 ${place.address}</div>
                <div class="result-info"><span>⭐ OpenStreetMap</span></div>
            </div>
        `;
    });

    document.querySelectorAll('.result-card').forEach(card => {
        card.addEventListener('click', () => {
            const lat = parseFloat(card.dataset.lat);
            const lon = parseFloat(card.dataset.lon);
            map.setView([lat, lon], 16);
        });
    });
}

function addMarkers(places) {
    markers.forEach(marker => map.removeLayer(marker));
    markers = [];

    places.forEach(place => {
        const marker = L.marker([place.lat, place.lon])
            .bindPopup(`<b>${place.name}</b><br>${place.address}`)
            .addTo(map);
        markers.push(marker);
    });

    if (markers.length > 0) {
        const group = L.featureGroup(markers);
        map.fitBounds(group.getBounds());
    }
}

async function findPlaces() {
    const userInput = document.getElementById("userInput").value;

    if (!userInput.trim()) {
        alert("Please type something!");
        return;
    }

    const { placeType, explanation } = makeDecision(userInput);

    document.getElementById("decisionBox").innerHTML = `
        🧠 <strong>Assistant's Decision:</strong><br>
        You said: "${userInput}"<br>
        → ${explanation}<br>
        → Searching for: ${placeType}s
    `;

    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(
            async (position) => {
                const userLocation = {
                    lat: position.coords.latitude,
                    lng: position.coords.longitude
                };
                map.setView([userLocation.lat, userLocation.lng], 14);
                await searchNearby(userLocation, placeType);
            },
            async () => {
                alert("Could not get location. Showing Delhi results.");
                await searchNearby({ lat: 28.6139, lng: 77.2090 }, placeType);
            }
        );
    } else {
        alert("Geolocation not supported.");
        await searchNearby({ lat: 28.6139, lng: 77.2090 }, placeType);
    }
}

function setupExampleButtons() {
    const buttons = document.querySelectorAll(".example");
    buttons.forEach(button => {
        button.addEventListener("click", () => {
            document.getElementById("userInput").value = button.textContent;
            findPlaces();
        });
    });
}

window.onload = () => {
    initMap();
    document.getElementById("searchBtn").addEventListener("click", findPlaces);
    setupExampleButtons();
};