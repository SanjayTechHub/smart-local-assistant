# GoSmart – AI Smart Assistant

## Problem Statement
Users need a smart assistant to find nearby places, compare routes, and get emergency help using natural language and voice.

## Approach
- Voice + text input with smart keyword detection (place type, price, mood)
- Emergency override for hospitals, police, pharmacy
- Time‑aware suggestions when input is empty
- Route comparator (fastest vs shortest) using OSRM
- Gamification: Explorer badge for searching different place types

## How It Works
1. User speaks or types a query.
2. Assistant decides place type, emergency mode, or route comparison.
3. Uses OpenStreetMap for places and OSRM for routing.
4. Displays results on interactive map and as list.
5. Explorer badge updates automatically.

## Assumptions
- User allows location access.
- Internet connection available.
- Browser supports geolocation and Web Speech API.

## Technologies
- HTML5, CSS3, JavaScript (ES6+)
- Leaflet.js + OpenStreetMap
- Overpass API (places)
- OSRM (routing)
- LocalStorage for badges & theme

## Manual Test Cases (Testing)

| Test Case | Steps | Expected | Result |
|-----------|-------|----------|--------|
| Voice search | Click mic, say "cafe" | Shows cafes near you | ✅ Pass |
| Emergency | Type "hospital" | Shows hospitals with red markers | ✅ Pass |
| Route compare | Type "from A to B" | Shows two routes with distance & time | ✅ Pass |
| Dark mode | Click moon icon | Theme changes and persists | ✅ Pass |
| Explorer badge | Search 3 different types (cafe, park, museum) | Badge appears | ✅ Pass |
| Time-aware | Leave input empty, click Find | Shows breakfast/lunch/dinner suggestion | ✅ Pass |
| Accessibility | Navigate with Tab key | All buttons focusable, skip link works | ✅ Pass |

Run automated tests: open browser console and execute `test.js` contents.

## Accessibility Features
- Skip to main content link
- ARIA labels on all interactive elements
- Keyboard focus indicators
- High contrast in both light and dark themes
- Semantic HTML with proper landmarks

## Security
- CSP meta tag restricts resources
- Input sanitization to prevent XSS
- No inline scripts except CSP allowed
- HTTPS enforced (GitHub Pages)

## Efficiency
- Debounced search (800ms)
- Cached API results
- Limited markers (max 20)
- Optimised map redraws

## Live Demo
[https://sanjaytechhub.github.io/smart-local-assistant](https://sanjaytechhub.github.io/smart-local-assistant)

## GitHub Repository
[https://github.com/SanjayTechHub/smart-local-assistant](https://github.com/SanjayTechHub/smart-local-assistant)

## Submission for Prompt Wars Virtual
- **Google Services**: 0% (OpenStreetMap used as free alternative)
- **Cloud Run**: Not deployed (GitHub Pages only)
- All other criteria improved to near 100%.