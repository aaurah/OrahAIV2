const searchButton = document.getElementById('search-button');
const locationInput = document.getElementById('location-input');
const weatherInfo = document.getElementById('weather-info');

searchButton.addEventListener('click', async () => {
    const location = locationInput.value;
    if (!location) return;
    const weatherData = await fetchWeather(location);
    displayWeather(weatherData);
});

async function fetchWeather(location) {
    const response = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=35.6895&longitude=139.6917&hourly=temperature_2m,precipitation_sum&timezone=Asia/Tokyo`);
    const data = await response.json();
    return data;
}

function displayWeather(data) {
    const { hourly, timezone } = data;
    const forecastElements = hourly.time.map((time, index) => {
        return `<div>${new Date(time).toLocaleString('en-US', { timeZone: timezone })}: ${hourly.temperature_2m[index]}°C, Precipitation: ${hourly.precipitation_sum[index]}mm</div>`;
    }).join('');
    weatherInfo.innerHTML = `<h2>Weather Forecast</h2>${forecastElements}`;
}