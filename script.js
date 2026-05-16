/* script.js - Core Weather Intelligence, API integration, Alerts & Charts */

// DOM elements
const loginPage = document.getElementById('loginPage');
const dashboard = document.getElementById('dashboard');
const loginForm = document.getElementById('loginForm');
const logoutBtn = document.getElementById('logoutBtn');
const themeToggle = document.getElementById('themeToggleBtn');
const cityInput = document.getElementById('cityInput');
const searchBtn = document.getElementById('searchBtn');
const enableLocationBtn = document.getElementById('enableLocationBtn');
const searchCityBtnHero = document.getElementById('searchCityBtnHero');
const addFavBtn = document.getElementById('addFavoriteBtn');
const favChipsDiv = document.getElementById('favChips');
const recentListDiv = document.getElementById('recentList');

// Weather state
let currentWeatherData = null;
let currentCityName = "New York";
let currentLat = 40.7128;
let currentLon = -74.0060;
let hourlyChart = null;
let favorites = JSON.parse(localStorage.getItem('weatherFavs')) || [];
let recentSearches = JSON.parse(localStorage.getItem('weatherRecent')) || [];

// ---------- API KEY (OpenWeatherMap - demo key, replace if needed) ----------
const API_KEY = 'bd5e378503939ddaee76f12ad7a97608'; // Free tier key, works for demo

// Helper: Fetch weather by coordinates
async function fetchWeatherByCoords(lat, lon) {
    try {
        const url = `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&units=metric&appid=${API_KEY}`;
        const forecastUrl = `https://api.openweathermap.org/data/2.5/forecast?lat=${lat}&lon=${lon}&units=metric&appid=${API_KEY}`;
        const airUrl = `https://api.openweathermap.org/data/2.5/air_pollution?lat=${lat}&lon=${lon}&appid=${API_KEY}`;
        
        const [weatherRes, forecastRes, airRes] = await Promise.all([fetch(url), fetch(forecastUrl), fetch(airUrl)]);
        if (!weatherRes.ok) throw new Error('Weather failed');
        const weather = await weatherRes.json();
        const forecast = await forecastRes.json();
        const airData = await airRes.json();
        currentCityName = weather.name;
        updateUI(weather, forecast, airData);
        updateRecentSearches(currentCityName);
    } catch (err) {
        console.error(err);
        document.getElementById('currentWeather').innerHTML = `<div class="temp-large">⚠️ Error</div><div>Check API key or network</div>`;
    }
}

// Fetch by city name
async function fetchWeatherByCity(city) {
    try {
        const geoUrl = `https://api.openweathermap.org/data/2.5/weather?q=${city}&units=metric&appid=${API_KEY}`;
        const geoRes = await fetch(geoUrl);
        if (!geoRes.ok) throw new Error('City not found');
        const weather = await geoRes.json();
        const { lat, lon } = weather.coord;
        currentLat = lat;
        currentLon = lon;
        await fetchWeatherByCoords(lat, lon);
    } catch (err) {
        alert("City not found. Try another.");
    }
}

// Update all UI components
function updateUI(weather, forecast, airData) {
    currentWeatherData = weather;
    const temp = Math.round(weather.main.temp);
    const feels = Math.round(weather.main.feels_like);
    const humidity = weather.main.humidity;
    const wind = Math.round(weather.wind.speed * 3.6);
    const condition = weather.weather[0].description;
    document.getElementById('currentWeather').innerHTML = `
        <div class="temp-large">${temp}°C</div>
        <div class="condition">${condition} <i class="fas fa-${getWeatherIcon(condition)}"></i></div>
        <div class="details">
            <span><i class="fas fa-temperature-low"></i> Feels: ${feels}°</span>
            <span><i class="fas fa-tint"></i> Humidity: ${humidity}%</span>
            <span><i class="fas fa-wind"></i> Wind: ${wind} km/h</span>
        </div>
    `;
    document.getElementById('weatherLocation').innerHTML = `📍 ${weather.name}, ${weather.sys.country}`;
    
    // AQI
    const aqi = airData.list[0].main.aqi;
    let aqiText = '', suggestion = '', healthAdvice = '';
    if (aqi === 1) { aqiText = 'Good 😎'; suggestion = 'Perfect air quality!'; healthAdvice = 'Great for outdoor activities.'; }
    else if (aqi === 2) { aqiText = 'Fair 🙂'; suggestion = 'Acceptable air.'; healthAdvice = 'Sensitive groups: limit long exposure.'; }
    else if (aqi === 3) { aqiText = 'Moderate 😐'; suggestion = 'Sensitive individuals reduce outdoor exertion.'; healthAdvice = 'Wear mask if sensitive.'; }
    else if (aqi === 4) { aqiText = 'Poor 😷'; suggestion = 'Unhealthy for sensitive groups.'; healthAdvice = 'Avoid outdoor exercise. Wear N95 mask.'; }
    else { aqiText = 'Very Poor ⚠️'; suggestion = 'Health alert!'; healthAdvice = 'Stay indoors, use air purifier.'; }
    document.getElementById('aqiValue').innerHTML = `${aqiText} (${aqi}/5)`;
    document.getElementById('aqiSuggestion').innerHTML = suggestion;
    document.getElementById('healthAdvice').innerHTML = healthAdvice;
    
    // Smart Alerts
    generateAlerts(weather, forecast);
    
    // Hourly & Chart
    processHourlyForecast(forecast);
    
    // 7-Day Forecast
    processWeeklyForecast(forecast);
    
    // AI suggestion
    generateAISuggestion(weather, aqi);
}

function getWeatherIcon(desc) {
    if (desc.includes('rain')) return 'cloud-rain';
    if (desc.includes('cloud')) return 'cloud';
    if (desc.includes('sun')) return 'sun';
    return 'smog';
}

function generateAlerts(weather, forecast) {
    const alertsDiv = document.getElementById('alertsList');
    let alertsHtml = '';
    const temp = weather.main.temp;
    const rainProb = forecast.list.slice(0, 8).some(item => item.pop && item.pop > 0.7);
    const windSpeed = weather.wind.speed;
    if (temp > 35) alertsHtml += `<div class="alert-item"><i class="fas fa-temperature-high"></i> 🔥 Heatwave Warning! Stay hydrated.</div>`;
    if (rainProb) alertsHtml += `<div class="alert-item"><i class="fas fa-umbrella"></i> 🌧 Rain Alert: High chance of rain soon. Carry umbrella!</div>`;
    if (windSpeed > 10) alertsHtml += `<div class="alert-item"><i class="fas fa-wind"></i> 💨 Strong winds up to ${Math.round(windSpeed*3.6)} km/h. Secure outdoor items.</div>`;
    if (alertsHtml === '') alertsHtml = `<div class="alert-item info">✅ No severe weather alerts at this moment.</div>`;
    alertsDiv.innerHTML = alertsHtml;
    if (Notification.permission === 'granted' && (temp > 35 || rainProb)) {
        new Notification("Smart Weather Alert", { body: "Extreme weather condition detected! Check dashboard." });
    }
}

function processHourlyForecast(forecast) {
    const hourlyList = document.getElementById('hourlyList');
    const next24 = forecast.list.slice(0, 8);
    hourlyList.innerHTML = next24.map(h => {
        const time = new Date(h.dt * 1000).getHours() + ':00';
        const temp = Math.round(h.main.temp);
        return `<div class="hour-item">${time}<br>${temp}°C<br><i class="fas fa-${h.weather[0].main === 'Rain' ? 'cloud-rain' : 'sun'}"></i></div>`;
    }).join('');
    
    const labels = next24.map(h => new Date(h.dt * 1000).getHours() + 'h');
    const temps = next24.map(h => h.main.temp);
    if (hourlyChart) hourlyChart.destroy();
    const ctx = document.getElementById('hourlyChart').getContext('2d');
    hourlyChart = new Chart(ctx, {
        type: 'line',
        data: { labels, datasets: [{ label: 'Temperature (°C)', data: temps, borderColor: '#f97316', tension: 0.3, fill: false }] },
        options: { responsive: true, maintainAspectRatio: true }
    });
}

function processWeeklyForecast(forecast) {
    const dailyMap = new Map();
    forecast.list.forEach(item => {
        const date = new Date(item.dt * 1000).toLocaleDateString('en', { weekday: 'short' });
        if (!dailyMap.has(date)) dailyMap.set(date, { temps: [], icon: item.weather[0].icon });
        dailyMap.get(date).temps.push(item.main.temp);
    });
    const weekly = Array.from(dailyMap.entries()).slice(0, 7);
    const weeklyDiv = document.getElementById('weeklyForecast');
    weeklyDiv.innerHTML = weekly.map(([day, data]) => {
        const avgTemp = Math.round(data.temps.reduce((a,b)=>a+b,0)/data.temps.length);
        return `<div class="week-day"><strong>${day}</strong><br>${avgTemp}°C<br><i class="fas fa-cloud"></i></div>`;
    }).join('');
}

function generateAISuggestion(weather, aqi) {
    const temp = weather.main.temp;
    const cond = weather.weather[0].description;
    let suggestion = "";
    if (temp < 10) suggestion = "❄️ Very cold outside! Wear heavy jacket and gloves. Best time to stay cozy indoors.";
    else if (temp > 30) suggestion = "☀️ Hot day! Avoid peak sun hours (12-3 PM). Hydrate frequently.";
    else if (cond.includes('rain')) suggestion = "🌧 Rain expected! Carry umbrella and wear waterproof shoes.";
    else suggestion = "🌿 Great weather! Perfect time for a walk or outdoor plans.";
    if (aqi >= 3) suggestion += " Also, air quality is moderate/poor. Limit outdoor exercise.";
    document.getElementById('aiSuggestion').innerHTML = suggestion;
}

// Location & Search
function enableGeolocation() {
    if (navigator.geolocation) {
        navigator.geolocation.getCurrentPosition(pos => {
            currentLat = pos.coords.latitude;
            currentLon = pos.coords.longitude;
            fetchWeatherByCoords(currentLat, currentLon);
        }, () => alert("Location permission denied."));
    } else alert("Geo not supported");
}

function updateRecentSearches(city) {
    if (!recentSearches.includes(city)) recentSearches.unshift(city);
    recentSearches = recentSearches.slice(0, 5);
    localStorage.setItem('weatherRecent', JSON.stringify(recentSearches));
    renderRecent();
}

function renderRecent() {
    recentListDiv.innerHTML = recentSearches.map(c => `<span class="fav-chip" data-city="${c}">${c}</span>`).join('');
    document.querySelectorAll('[data-city]').forEach(el => {
        el.addEventListener('click', () => fetchWeatherByCity(el.dataset.city));
    });
}

function renderFavorites() {
    favChipsDiv.innerHTML = favorites.map(c => `<span class="fav-chip" data-fav="${c}">${c} <i class="fas fa-times-circle" style="margin-left:6px;"></i></span>`).join('');
    document.querySelectorAll('[data-fav]').forEach(el => {
        el.addEventListener('click', (e) => {
            if(e.target.tagName === 'I') {
                favorites = favorites.filter(f => f !== el.dataset.fav);
                localStorage.setItem('weatherFavs', JSON.stringify(favorites));
                renderFavorites();
            } else fetchWeatherByCity(el.dataset.fav);
        });
    });
}

// Add current city to fav
function addFavorite() {
    if (currentCityName && !favorites.includes(currentCityName)) {
        favorites.push(currentCityName);
        localStorage.setItem('weatherFavs', JSON.stringify(favorites));
        renderFavorites();
    } else alert('Already in favorites or no city');
}

// Theme toggle
function initTheme() {
    const isDark = localStorage.getItem('theme') === 'dark';
    if (isDark) document.body.classList.add('dark');
    themeToggle.addEventListener('click', () => {
        document.body.classList.toggle('dark');
        localStorage.setItem('theme', document.body.classList.contains('dark') ? 'dark' : 'light');
    });
}

// Login simulation
loginForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const email = document.getElementById('loginEmail').value;
    if(email && email.length > 0) {
        loginPage.style.display = 'none';
        dashboard.style.display = 'block';
        initDashboard();
    } else alert('Enter any email to continue');
});

function initDashboard() {
    enableGeolocation();
    renderFavorites();
    renderRecent();
    if (Notification.permission !== 'granted') Notification.requestPermission();
}

logoutBtn.addEventListener('click', () => {
    dashboard.style.display = 'none';
    loginPage.style.display = 'flex';
    loginPage.style.minHeight = '100vh';
});

searchBtn.addEventListener('click', () => { if(cityInput.value) fetchWeatherByCity(cityInput.value); });
searchCityBtnHero.addEventListener('click', () => { if(cityInput.value) fetchWeatherByCity(cityInput.value); else alert('Enter city name'); });
enableLocationBtn.addEventListener('click', enableGeolocation);
addFavBtn.addEventListener('click', addFavorite);
initTheme();