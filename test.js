(function runTests() {
    console.log("🧪 GoSmart Assistant Tests");
    let passed = 0, total = 0;
    const assert = (cond, name) => {
        total++;
        if (cond) { passed++; console.log(`✅ ${name}`); }
        else console.log(`❌ ${name}`);
    };
    assert(typeof initMap === "function", "initMap exists");
    assert(typeof searchNearby === "function", "searchNearby exists");
    assert(typeof handleRouteQuery === "function", "route query exists");
    assert(document.getElementById("map") !== null, "Map container exists");
    assert(document.getElementById("voiceBtn") !== null, "Voice button exists");
    assert(document.getElementById("loginModal") !== null, "Login modal exists");
    assert(document.getElementById("exitTime") !== null, "Status panel exists");
    console.log(`🎯 Result: ${passed}/${total} tests passed.`);
})();