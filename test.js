(function runTests() {
    console.log("🧪 Running GoSmart Manual Tests...");
    let passed = 0, total = 0;
    const assert = (condition, name) => {
        total++;
        if (condition) { passed++; console.log(`✅ ${name}`); }
        else console.log(`❌ ${name}`);
    };
    assert(typeof smartDecide === "function", "smartDecide exists");
    assert(typeof findPlaces === "function", "findPlaces exists");
    assert(typeof handleRouteQuery === "function", "handleRouteQuery exists");
    const emergency = smartDecide("help hospital");
    assert(emergency.isEmergency === true, "Emergency mode triggered");
    const normal = smartDecide("cafe");
    assert(normal.type === "cafe", "Normal place detection works");
    assert(document.getElementById("map") !== null, "Map container exists");
    assert(document.querySelector(".voice-btn") !== null, "Voice button exists");
    console.log(`🎯 Result: ${passed}/${total} tests passed.`);
})();